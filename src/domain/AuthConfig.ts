import { ApiKey, type ApiKeyError, type AuthHeaderMode } from './ApiKey';
import { ApiVersion, type ApiVersionError } from './ApiVersion';
import { BaseUrl, type BaseUrlError } from './BaseUrl';
import { err, ok, type Result } from './Result';

export const DEFAULT_TIMEOUT_MS = 60_000;
const MIN_TIMEOUT_MS = 100;
const MAX_TIMEOUT_MS = 600_000;

export interface RawCartesiaConfig {
  readonly apiKey?: unknown;
  readonly baseUrl?: unknown;
  readonly apiVersion?: unknown;
  readonly authHeaderMode?: unknown;
  readonly timeoutMs?: unknown;
}

export interface CartesiaConfig {
  readonly apiKey: ApiKey;
  readonly baseUrl: BaseUrl;
  readonly apiVersion: ApiVersion;
  readonly authHeaderMode: AuthHeaderMode;
  readonly timeoutMs: number;
}

export type ConfigParseError =
  | { readonly field: 'apiKey'; readonly code: ApiKeyError; readonly message: string }
  | { readonly field: 'baseUrl'; readonly code: BaseUrlError; readonly message: string }
  | { readonly field: 'apiVersion'; readonly code: ApiVersionError; readonly message: string }
  | { readonly field: 'authHeaderMode'; readonly code: 'invalid_auth_header_mode'; readonly message: string }
  | { readonly field: 'timeoutMs'; readonly code: 'invalid_timeout'; readonly message: string };

function parseAuthHeaderMode(raw: unknown): Result<AuthHeaderMode, 'invalid_auth_header_mode'> {
  if (raw === undefined || raw === null || raw === '') {
    return ok('authorization');
  }
  if (raw === 'authorization' || raw === 'x-api-key') {
    return ok(raw);
  }
  return err('invalid_auth_header_mode');
}

function parseTimeoutMs(raw: unknown): Result<number, 'invalid_timeout'> {
  if (raw === undefined || raw === null || raw === '') {
    return ok(DEFAULT_TIMEOUT_MS);
  }
  if (typeof raw !== 'number' || !Number.isFinite(raw) || !Number.isInteger(raw)) {
    return err('invalid_timeout');
  }
  if (raw < MIN_TIMEOUT_MS || raw > MAX_TIMEOUT_MS) {
    return err('invalid_timeout');
  }
  return ok(raw);
}

export function parseCartesiaConfig(raw: RawCartesiaConfig): Result<CartesiaConfig, ConfigParseError> {
  const apiKeyResult = ApiKey.parse(raw.apiKey);
  if (!apiKeyResult.ok) {
    return err({
      field: 'apiKey',
      code: apiKeyResult.error,
      message:
        apiKeyResult.error === 'missing_api_key'
          ? 'Cartesia API key is required.'
          : 'Cartesia API key contains forbidden control characters.',
    });
  }

  const baseUrlResult = BaseUrl.parse(raw.baseUrl);
  if (!baseUrlResult.ok) {
    return err({
      field: 'baseUrl',
      code: baseUrlResult.error,
      message: describeBaseUrlError(baseUrlResult.error),
    });
  }

  const apiVersionResult = ApiVersion.parse(raw.apiVersion);
  if (!apiVersionResult.ok) {
    return err({
      field: 'apiVersion',
      code: apiVersionResult.error,
      message: 'Cartesia API version must be a valid YYYY-MM-DD date (for example 2026-08-14).',
    });
  }

  const authModeResult = parseAuthHeaderMode(raw.authHeaderMode);
  if (!authModeResult.ok) {
    return err({
      field: 'authHeaderMode',
      code: authModeResult.error,
      message: 'Authentication header mode must be "authorization" or "x-api-key".',
    });
  }

  const timeoutResult = parseTimeoutMs(raw.timeoutMs);
  if (!timeoutResult.ok) {
    return err({
      field: 'timeoutMs',
      code: timeoutResult.error,
      message: `Timeout must be an integer between ${MIN_TIMEOUT_MS} and ${MAX_TIMEOUT_MS} ms.`,
    });
  }

  return ok({
    apiKey: apiKeyResult.value,
    baseUrl: baseUrlResult.value,
    apiVersion: apiVersionResult.value,
    authHeaderMode: authModeResult.value,
    timeoutMs: timeoutResult.value,
  });
}

function describeBaseUrlError(code: BaseUrlError): string {
  switch (code) {
    case 'invalid_base_url':
      return 'Cartesia Base URL must be a valid HTTP or HTTPS URL.';
    case 'unsupported_protocol':
      return 'Cartesia Base URL must use the http: or https: protocol.';
    case 'embedded_credentials_not_allowed':
      return 'Cartesia Base URL must not contain embedded username or password credentials.';
    case 'query_or_fragment_not_allowed':
      return 'Cartesia Base URL must not include a query string or URL fragment.';
  }
}
