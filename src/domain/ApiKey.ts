import { err, ok, type Result } from './Result';

export type AuthHeaderMode = 'authorization' | 'x-api-key';

export type ApiKeyError = 'missing_api_key' | 'invalid_api_key_characters';

const CARTESIA_KEY_PATTERN = /sk_car(?:_admin)?_[A-Za-z0-9._-]+/gi;
const BEARER_TOKEN_PATTERN = /(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi;
const CONTROL_CHAR_PATTERN = /[\r\n\0\u0001-\u001f\u007f]/;

const SECRET_TOKEN_CONSTRUCTOR = Symbol('ApiKey.constructor');

function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class ApiKey {
  readonly #value: string;

  private constructor(token: symbol, value: string) {
    if (token !== SECRET_TOKEN_CONSTRUCTOR) {
      throw new Error('ApiKey can only be created via ApiKey.parse()');
    }
    this.#value = value;
  }

  static parse(raw: unknown): Result<ApiKey, ApiKeyError> {
    if (typeof raw !== 'string') {
      return err('missing_api_key');
    }
    const trimmed = raw.trim();
    if (trimmed.length === 0) {
      return err('missing_api_key');
    }
    if (CONTROL_CHAR_PATTERN.test(trimmed)) {
      return err('invalid_api_key_characters');
    }
    return ok(new ApiKey(SECRET_TOKEN_CONSTRUCTOR, trimmed));
  }

  applyAuthHeader(headers: Headers, mode: AuthHeaderMode): void {
    switch (mode) {
      case 'authorization':
        headers.set('Authorization', `Bearer ${this.#value}`);
        return;
      case 'x-api-key':
        headers.set('X-API-Key', this.#value);
        return;
    }
  }

  redact(text: string): string {
    let scrubbed = text;
    if (this.#value.length > 0) {
      const exactPattern = new RegExp(escapeRegExp(this.#value), 'g');
      scrubbed = scrubbed.replace(exactPattern, '[REDACTED]');

      const encoded = encodeURIComponent(this.#value);
      if (encoded !== this.#value) {
        const encodedPattern = new RegExp(escapeRegExp(encoded), 'g');
        scrubbed = scrubbed.replace(encodedPattern, '[REDACTED]');
      }
    }
    return redactKnownSecretPatterns(scrubbed);
  }

  toString(): string {
    return '[REDACTED]';
  }

  toJSON(): string {
    return '[REDACTED]';
  }

  valueOf(): string {
    return '[REDACTED]';
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return 'ApiKey([REDACTED])';
  }
}

export function redactKnownSecretPatterns(text: string): string {
  return text
    .replace(CARTESIA_KEY_PATTERN, '[REDACTED]')
    .replace(BEARER_TOKEN_PATTERN, '$1[REDACTED]');
}
