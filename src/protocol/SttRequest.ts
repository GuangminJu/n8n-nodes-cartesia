import {
  isSttEncoding,
  parseAudioClip,
  VALID_STT_ENCODINGS,
} from '../domain/AudioFormat';
import { type CartesiaErrorOutcome } from '../domain/CartesiaError';
import { err, ok, type Result } from '../domain/Result';
import { type MultipartField, type RequestSpec } from './RequestSpec';

export const DEFAULT_STT_MODEL = 'ink-whisper';

const MIN_STT_SAMPLE_RATE = 8000;
const MAX_STT_SAMPLE_RATE = 48000;

export interface RawSttTranscribeInput {
  readonly fileBytes: unknown;
  readonly fileName?: unknown;
  readonly mimeType?: unknown;
  readonly model?: unknown;
  readonly language?: unknown;
  readonly wordTimestamps?: unknown;
  readonly encoding?: unknown;
  readonly sampleRate?: unknown;
}

function optionalTrimmedString(raw: unknown): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function buildSttTranscribeRequest(
  input: RawSttTranscribeInput,
): Result<RequestSpec, CartesiaErrorOutcome> {
  const clipResult = parseAudioClip({
    bytes: input.fileBytes,
    fileName: input.fileName,
    mimeType: input.mimeType,
    fieldLabel: 'Audio file',
  });
  if (!clipResult.ok) {
    return err({
      kind: 'validation',
      field: 'file',
      message: clipResult.error,
    });
  }

  const model = optionalTrimmedString(input.model) ?? DEFAULT_STT_MODEL;
  const language = optionalTrimmedString(input.language);

  const query: Array<readonly [string, string]> = [];

  const encoding = optionalTrimmedString(input.encoding);
  if (encoding !== undefined) {
    if (!isSttEncoding(encoding)) {
      return err({
        kind: 'validation',
        field: 'encoding',
        message: `Invalid STT encoding "${encoding}". Must be one of: ${VALID_STT_ENCODINGS.join(', ')}.`,
      });
    }
    query.push(['encoding', encoding]);
  }

  if (input.sampleRate !== undefined && input.sampleRate !== null && input.sampleRate !== '') {
    if (
      typeof input.sampleRate !== 'number' ||
      !Number.isInteger(input.sampleRate) ||
      input.sampleRate < MIN_STT_SAMPLE_RATE ||
      input.sampleRate > MAX_STT_SAMPLE_RATE
    ) {
      return err({
        kind: 'validation',
        field: 'sampleRate',
        message: `STT sample rate must be an integer between ${MIN_STT_SAMPLE_RATE} and ${MAX_STT_SAMPLE_RATE} Hz.`,
      });
    }
    query.push(['sample_rate', String(input.sampleRate)]);
  }

  const fields: MultipartField[] = [
    { kind: 'file', name: 'file', clip: clipResult.value },
    { kind: 'text', name: 'model', value: model },
  ];

  if (language) {
    fields.push({ kind: 'text', name: 'language', value: language });
  }

  if (input.wordTimestamps === true) {
    fields.push({ kind: 'text', name: 'timestamp_granularities[]', value: 'word' });
  }

  return ok({
    method: 'POST',
    path: '/stt',
    query: query.length > 0 ? query : undefined,
    accept: 'application/json',
    body: { kind: 'multipart', fields },
    responseKind: 'json',
  });
}
