import { type CartesiaConfig } from '../domain/AuthConfig';
import {
  type CartesiaErrorOutcome,
  parseHttpErrorBody,
  redactText,
} from '../domain/CartesiaError';
import { assertNever, err, ok, type Result } from '../domain/Result';
import {
  type BinaryResponsePayload,
  type RequestBody,
  type RequestSpec,
} from '../protocol/RequestSpec';

export type FetchLike = typeof fetch;

export interface EmptyResponsePayload {
  readonly status: number;
}

export class CartesiaClient {
  readonly #config: CartesiaConfig;
  readonly #fetchFn: FetchLike;

  constructor(config: CartesiaConfig, fetchFn: FetchLike = globalThis.fetch) {
    this.#config = config;
    this.#fetchFn = fetchFn;
  }

  async executeJson<T = Record<string, unknown>>(
    spec: RequestSpec,
  ): Promise<Result<T, CartesiaErrorOutcome>> {
    const responseResult = await this.#send(spec);
    if (!responseResult.ok) {
      return responseResult;
    }

    const response = responseResult.value;
    const rawText = await response.text().catch(() => '');
    if (rawText.trim().length === 0) {
      return err({
        kind: 'response_parse',
        status: response.status,
        message: `Cartesia API returned an empty JSON body (HTTP ${response.status}).`,
      });
    }

    try {
      const parsed = JSON.parse(rawText) as T;
      return ok(parsed);
    } catch {
      return err({
        kind: 'response_parse',
        status: response.status,
        message: redactText(
          `Cartesia API returned invalid JSON (HTTP ${response.status}): ${rawText.slice(0, 200)}`,
          this.#config.apiKey,
        ),
      });
    }
  }

  async executeBinary(
    spec: RequestSpec,
  ): Promise<Result<BinaryResponsePayload, CartesiaErrorOutcome>> {
    const responseResult = await this.#send(spec);
    if (!responseResult.ok) {
      return responseResult;
    }

    const response = responseResult.value;
    try {
      const buffer = await response.arrayBuffer();
      const data = new Uint8Array(buffer);
      const contentType = response.headers.get('content-type') ?? 'application/octet-stream';
      const cartesiaFileId = response.headers.get('cartesia-file-id');
      return ok({ data, contentType, cartesiaFileId });
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : String(cause);
      return err({
        kind: 'response_parse',
        status: response.status,
        message: redactText(
          `Failed to read binary audio response from Cartesia API: ${detail}`,
          this.#config.apiKey,
        ),
      });
    }
  }

  async executeEmpty(
    spec: RequestSpec,
  ): Promise<Result<EmptyResponsePayload, CartesiaErrorOutcome>> {
    const responseResult = await this.#send(spec);
    if (!responseResult.ok) {
      return responseResult;
    }
    return ok({ status: responseResult.value.status });
  }

  async #send(spec: RequestSpec): Promise<Result<Response, CartesiaErrorOutcome>> {
    const url = this.#config.baseUrl.resolve(spec.path, spec.query);
    const headers = new Headers();
    headers.set('Cartesia-Version', this.#config.apiVersion.toString());
    headers.set('Accept', spec.accept);
    this.#config.apiKey.applyAuthHeader(headers, this.#config.authHeaderMode);

    const encodedBody = encodeRequestBody(spec.body, headers);
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.#config.timeoutMs);

    try {
      const response = await this.#fetchFn.call(undefined, url, {
        method: spec.method,
        headers,
        body: encodedBody,
        signal: controller.signal,
      });

      if (!response.ok) {
        const rawBody = await response.text().catch(() => '');
        const details = parseHttpErrorBody(response.status, rawBody, this.#config.apiKey);
        return err({ kind: 'http', details });
      }

      return ok(response);
    } catch (cause) {
      if (timedOut) {
        return err({
          kind: 'timeout',
          timeoutMs: this.#config.timeoutMs,
          message: `Cartesia API request timed out after ${this.#config.timeoutMs} ms.`,
        });
      }
      const rawMessage = cause instanceof Error ? cause.message : String(cause);
      return err({
        kind: 'network',
        message: redactText(`Cartesia API network error: ${rawMessage}`, this.#config.apiKey),
      });
    } finally {
      clearTimeout(timer);
    }
  }
}

function encodeRequestBody(body: RequestBody, headers: Headers): BodyInit | undefined {
  switch (body.kind) {
    case 'none':
      return undefined;
    case 'json':
      headers.set('Content-Type', 'application/json');
      return JSON.stringify(body.payload);
    case 'multipart': {
      const form = new FormData();
      for (const field of body.fields) {
        if (field.kind === 'text') {
          form.append(field.name, field.value);
        } else {
          const copy = new Uint8Array(field.clip.bytes.byteLength);
          copy.set(field.clip.bytes);
          const blob = new Blob([copy.buffer], { type: field.clip.mimeType });
          form.append(field.name, blob, field.clip.fileName);
        }
      }
      return form;
    }
    default:
      return assertNever(body);
  }
}
