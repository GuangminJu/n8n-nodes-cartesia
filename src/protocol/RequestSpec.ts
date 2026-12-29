import { type AudioClip } from '../domain/AudioFormat';

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export type MultipartField =
  | {
      readonly kind: 'text';
      readonly name: string;
      readonly value: string;
    }
  | {
      readonly kind: 'file';
      readonly name: string;
      readonly clip: AudioClip;
    };

export type RequestBody =
  | { readonly kind: 'none' }
  | { readonly kind: 'json'; readonly payload: Readonly<Record<string, unknown>> }
  | { readonly kind: 'multipart'; readonly fields: ReadonlyArray<MultipartField> };

export type ResponseKind = 'json' | 'binary' | 'empty';

export interface RequestSpec {
  readonly method: HttpMethod;
  readonly path: string;
  readonly query?: ReadonlyArray<readonly [string, string]>;
  readonly accept: string;
  readonly body: RequestBody;
  readonly responseKind: ResponseKind;
}

export interface BinaryResponsePayload {
  readonly data: Uint8Array;
  readonly contentType: string;
  readonly cartesiaFileId: string | null;
}
