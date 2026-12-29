import { type ApiKey, redactKnownSecretPatterns } from './ApiKey';

export interface CartesiaHttpErrorDetails {
  readonly status: number;
  readonly errorCode: string | null;
  readonly title: string;
  readonly message: string;
  readonly requestId: string | null;
  readonly docUrl: string | null;
}

export type CartesiaErrorOutcome =
  | {
      readonly kind: 'validation';
      readonly message: string;
      readonly field?: string;
    }
  | {
      readonly kind: 'http';
      readonly details: CartesiaHttpErrorDetails;
    }
  | {
      readonly kind: 'network';
      readonly message: string;
    }
  | {
      readonly kind: 'timeout';
      readonly timeoutMs: number;
      readonly message: string;
    }
  | {
      readonly kind: 'response_parse';
      readonly status: number;
      readonly message: string;
    };

export function redactText(text: string, apiKey?: ApiKey): string {
  return apiKey ? apiKey.redact(text) : redactKnownSecretPatterns(text);
}

export function parseHttpErrorBody(
  status: number,
  rawBody: string,
  apiKey?: ApiKey,
): CartesiaHttpErrorDetails {
  const scrubbedBody = redactText(rawBody.trim(), apiKey);

  if (scrubbedBody.length > 0) {
    try {
      const parsed = JSON.parse(scrubbedBody) as unknown;
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        const title = asOptionalString(record.title) ?? `HTTP ${status}`;
        const message =
          asOptionalString(record.message) ??
          asOptionalString(record.detail) ??
          asOptionalString(record.error) ??
          scrubbedBody;
        const errorCode = asOptionalString(record.error_code) ?? asOptionalString(record.code);
        const requestId = asOptionalString(record.request_id);
        const docUrl = asOptionalString(record.doc_url);

        return {
          status,
          errorCode: errorCode ? redactText(errorCode, apiKey) : null,
          title: redactText(title, apiKey),
          message: redactText(message, apiKey),
          requestId: requestId ? redactText(requestId, apiKey) : null,
          docUrl: docUrl ? redactText(docUrl, apiKey) : null,
        };
      }
    } catch {
      // Older Cartesia API versions return plain text such as "Title: Message".
    }

    const colonIndex = scrubbedBody.indexOf(':');
    if (colonIndex > 0 && colonIndex < 80) {
      const title = scrubbedBody.slice(0, colonIndex).trim();
      const message = scrubbedBody.slice(colonIndex + 1).trim();
      if (title.length > 0 && message.length > 0) {
        return {
          status,
          errorCode: null,
          title,
          message,
          requestId: null,
          docUrl: null,
        };
      }
    }

    return {
      status,
      errorCode: null,
      title: `HTTP ${status}`,
      message: scrubbedBody,
      requestId: null,
      docUrl: null,
    };
  }

  return {
    status,
    errorCode: null,
    title: `HTTP ${status}`,
    message: `Cartesia API request failed with HTTP ${status} (empty response body).`,
    requestId: null,
    docUrl: null,
  };
}

export function formatErrorSummary(outcome: CartesiaErrorOutcome, apiKey?: ApiKey): string {
  switch (outcome.kind) {
    case 'validation':
      return redactText(outcome.message, apiKey);
    case 'timeout':
      return redactText(outcome.message, apiKey);
    case 'network':
      return redactText(outcome.message, apiKey);
    case 'response_parse':
      return redactText(outcome.message, apiKey);
    case 'http': {
      const { status, errorCode, title, message, requestId } = outcome.details;
      const parts = [`Cartesia API error (${status})`];
      if (errorCode) {
        parts.push(`[${errorCode}]`);
      }
      parts.push(`${title}: ${message}`);
      if (requestId) {
        parts.push(`(request_id: ${requestId})`);
      }
      return redactText(parts.join(' '), apiKey);
    }
  }
}

export function toRedactedErrorPayload(
  outcome: CartesiaErrorOutcome,
  apiKey?: ApiKey,
): Record<string, string | number | null> {
  switch (outcome.kind) {
    case 'validation':
      return {
        errorKind: 'validation',
        field: outcome.field ?? null,
        message: redactText(outcome.message, apiKey),
      };
    case 'timeout':
      return {
        errorKind: 'timeout',
        timeoutMs: outcome.timeoutMs,
        message: redactText(outcome.message, apiKey),
      };
    case 'network':
      return {
        errorKind: 'network',
        message: redactText(outcome.message, apiKey),
      };
    case 'response_parse':
      return {
        errorKind: 'response_parse',
        status: outcome.status,
        message: redactText(outcome.message, apiKey),
      };
    case 'http':
      return {
        errorKind: 'http',
        status: outcome.details.status,
        errorCode: outcome.details.errorCode ? redactText(outcome.details.errorCode, apiKey) : null,
        title: redactText(outcome.details.title, apiKey),
        message: redactText(outcome.details.message, apiKey),
        requestId: outcome.details.requestId ? redactText(outcome.details.requestId, apiKey) : null,
        docUrl: outcome.details.docUrl ? redactText(outcome.details.docUrl, apiKey) : null,
      };
  }
}

function asOptionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}
