import { err, ok, type Result } from './Result';

export const DEFAULT_CARTESIA_API_VERSION = '2026-08-14';

export type ApiVersionError = 'invalid_api_version';

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export class ApiVersion {
  readonly #value: string;

  private constructor(value: string) {
    this.#value = value;
  }

  static parse(raw: unknown): Result<ApiVersion, ApiVersionError> {
    const candidate =
      raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')
        ? DEFAULT_CARTESIA_API_VERSION
        : raw;

    if (typeof candidate !== 'string') {
      return err('invalid_api_version');
    }
    const trimmed = candidate.trim();
    const match = DATE_PATTERN.exec(trimmed);
    if (!match) {
      return err('invalid_api_version');
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const check = new Date(Date.UTC(year, month - 1, day));
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day
    ) {
      return err('invalid_api_version');
    }

    return ok(new ApiVersion(trimmed));
  }

  toString(): string {
    return this.#value;
  }
}
