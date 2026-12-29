import { err, ok, type Result } from './Result';

export const DEFAULT_CARTESIA_BASE_URL = 'https://api.cartesia.ai';

export type BaseUrlError =
  | 'invalid_base_url'
  | 'unsupported_protocol'
  | 'embedded_credentials_not_allowed'
  | 'query_or_fragment_not_allowed';

export class BaseUrl {
  readonly #normalized: string;

  private constructor(normalized: string) {
    this.#normalized = normalized;
  }

  static parse(raw: unknown): Result<BaseUrl, BaseUrlError> {
    const candidate =
      raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')
        ? DEFAULT_CARTESIA_BASE_URL
        : raw;

    if (typeof candidate !== 'string') {
      return err('invalid_base_url');
    }

    let parsed: URL;
    try {
      parsed = new URL(candidate.trim());
    } catch {
      return err('invalid_base_url');
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return err('unsupported_protocol');
    }
    if (parsed.username !== '' || parsed.password !== '') {
      return err('embedded_credentials_not_allowed');
    }
    if (parsed.search !== '' || parsed.hash !== '') {
      return err('query_or_fragment_not_allowed');
    }

    const strippedPath = parsed.pathname.replace(/\/+$/, '');
    const normalized = `${parsed.origin}${strippedPath}`;
    return ok(new BaseUrl(normalized));
  }

  resolve(path: string, query?: ReadonlyArray<readonly [string, string]>): string {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = new URL(`${this.#normalized}${cleanPath}`);
    if (query) {
      for (const [key, value] of query) {
        url.searchParams.append(key, value);
      }
    }
    return url.toString();
  }

  toString(): string {
    return this.#normalized;
  }
}
