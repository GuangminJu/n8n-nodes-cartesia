import {
  acceptHeaderForOutputFormat,
  type OutputFormat,
  parseOutputFormat,
  type RawOutputFormatInput,
} from '../domain/AudioFormat';
import { type CartesiaErrorOutcome } from '../domain/CartesiaError';
import { err, ok, type Result } from '../domain/Result';
import { type RequestSpec } from './RequestSpec';

export const DEFAULT_TTS_MODEL = 'sonic-3.6';

const MIN_VOLUME = 0.5;
const MAX_VOLUME = 2.0;
const MIN_SPEED = 0.6;
const MAX_SPEED = 1.5;

export interface RawTtsBytesInput {
  readonly modelId?: unknown;
  readonly transcript?: unknown;
  readonly voiceId?: unknown;
  readonly outputFormat?: RawOutputFormatInput;
  readonly language?: unknown;
  readonly locale?: unknown;
  readonly accent?: unknown;
  readonly normalization?: unknown;
  readonly pronunciationDictId?: unknown;
  readonly save?: unknown;
  readonly volume?: unknown;
  readonly speed?: unknown;
  readonly emotion?: unknown;
}

export interface ParsedTtsBytesRequest {
  readonly spec: RequestSpec;
  readonly outputFormat: OutputFormat;
}

function optionalTrimmedString(raw: unknown): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseOptionalBoundedNumber(
  raw: unknown,
  field: string,
  min: number,
  max: number,
): Result<number | undefined, CartesiaErrorOutcome> {
  if (raw === undefined || raw === null || raw === '') {
    return ok(undefined);
  }
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return err({
      kind: 'validation',
      field,
      message: `${field} must be a finite number between ${min} and ${max}.`,
    });
  }
  if (raw < min || raw > max) {
    return err({
      kind: 'validation',
      field,
      message: `${field} must be between ${min} and ${max} (received ${raw}).`,
    });
  }
  return ok(raw);
}

export function buildTtsBytesRequest(
  input: RawTtsBytesInput,
): Result<ParsedTtsBytesRequest, CartesiaErrorOutcome> {
  const modelId = optionalTrimmedString(input.modelId) ?? DEFAULT_TTS_MODEL;

  const transcript = optionalTrimmedString(input.transcript);
  if (!transcript) {
    return err({
      kind: 'validation',
      field: 'transcript',
      message: 'Transcript is required and must not be empty.',
    });
  }

  const voiceId = optionalTrimmedString(input.voiceId);
  if (!voiceId) {
    return err({
      kind: 'validation',
      field: 'voiceId',
      message: 'Voice ID is required and must not be empty.',
    });
  }

  const formatResult = parseOutputFormat(input.outputFormat ?? {});
  if (!formatResult.ok) {
    return err({
      kind: 'validation',
      field: 'outputFormat',
      message: formatResult.error,
    });
  }

  const language = optionalTrimmedString(input.language);
  const locale = optionalTrimmedString(input.locale);
  if (language && locale) {
    return err({
      kind: 'validation',
      field: 'locale',
      message: 'Set either language or locale, never both (Cartesia rejects requests with both).',
    });
  }

  const volumeResult = parseOptionalBoundedNumber(input.volume, 'volume', MIN_VOLUME, MAX_VOLUME);
  if (!volumeResult.ok) {
    return volumeResult;
  }

  const speedResult = parseOptionalBoundedNumber(input.speed, 'speed', MIN_SPEED, MAX_SPEED);
  if (!speedResult.ok) {
    return speedResult;
  }

  const emotion = optionalTrimmedString(input.emotion);
  const generationConfig: Record<string, unknown> = {};
  if (volumeResult.value !== undefined) {
    generationConfig.volume = volumeResult.value;
  }
  if (speedResult.value !== undefined) {
    generationConfig.speed = speedResult.value;
  }
  if (emotion !== undefined) {
    generationConfig.emotion = emotion;
  }

  const payload: Record<string, unknown> = {
    model_id: modelId,
    transcript,
    voice: voiceId,
    output_format: formatResult.value,
  };

  if (language) {
    payload.language = language;
  }
  if (locale) {
    payload.locale = locale;
  }

  const accent = optionalTrimmedString(input.accent);
  if (accent) {
    payload.accent = accent;
  }

  const normalization = optionalTrimmedString(input.normalization);
  if (normalization) {
    payload.normalization = normalization;
  }

  const pronunciationDictId = optionalTrimmedString(input.pronunciationDictId);
  if (pronunciationDictId) {
    payload.pronunciation_dict_id = pronunciationDictId;
  }

  if (typeof input.save === 'boolean') {
    payload.save = input.save;
  }

  if (Object.keys(generationConfig).length > 0) {
    payload.generation_config = generationConfig;
  }

  return ok({
    outputFormat: formatResult.value,
    spec: {
      method: 'POST',
      path: '/tts/bytes',
      accept: acceptHeaderForOutputFormat(formatResult.value),
      body: { kind: 'json', payload },
      responseKind: 'binary',
    },
  });
}
