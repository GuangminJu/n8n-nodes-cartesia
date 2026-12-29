import { assertNever, err, ok, type Result } from './Result';

export const VALID_SAMPLE_RATES = [8000, 16000, 22050, 24000, 44100, 48000] as const;
export type SampleRate = (typeof VALID_SAMPLE_RATES)[number];

export const VALID_RAW_ENCODINGS = ['pcm_s16le', 'pcm_f32le', 'pcm_mulaw', 'pcm_alaw'] as const;
export type RawEncoding = (typeof VALID_RAW_ENCODINGS)[number];

export const VALID_MP3_BIT_RATES = [32000, 64000, 96000, 128000, 192000] as const;
export type Mp3BitRate = (typeof VALID_MP3_BIT_RATES)[number];

export const VALID_STT_ENCODINGS = [
  'pcm_s16le',
  'pcm_s32le',
  'pcm_f16le',
  'pcm_f32le',
  'pcm_mulaw',
  'pcm_alaw',
] as const;
export type SttEncoding = (typeof VALID_STT_ENCODINGS)[number];

export interface WavOutputFormat {
  readonly container: 'wav';
  readonly encoding: RawEncoding;
  readonly sample_rate: SampleRate;
}

export interface Mp3OutputFormat {
  readonly container: 'mp3';
  readonly sample_rate: SampleRate;
  readonly bit_rate: Mp3BitRate;
}

export interface RawOutputFormat {
  readonly container: 'raw';
  readonly encoding: RawEncoding;
  readonly sample_rate: SampleRate;
}

export type OutputFormat = WavOutputFormat | Mp3OutputFormat | RawOutputFormat;

export interface RawOutputFormatInput {
  readonly container?: unknown;
  readonly sampleRate?: unknown;
  readonly encoding?: unknown;
  readonly bitRate?: unknown;
}

export function isSampleRate(value: unknown): value is SampleRate {
  return typeof value === 'number' && (VALID_SAMPLE_RATES as readonly number[]).includes(value);
}

export function isRawEncoding(value: unknown): value is RawEncoding {
  return typeof value === 'string' && (VALID_RAW_ENCODINGS as readonly string[]).includes(value);
}

export function isMp3BitRate(value: unknown): value is Mp3BitRate {
  return typeof value === 'number' && (VALID_MP3_BIT_RATES as readonly number[]).includes(value);
}

export function isSttEncoding(value: unknown): value is SttEncoding {
  return typeof value === 'string' && (VALID_STT_ENCODINGS as readonly string[]).includes(value);
}

export function parseOutputFormat(input: RawOutputFormatInput): Result<OutputFormat, string> {
  const container = input.container ?? 'wav';
  const sampleRate = input.sampleRate ?? 44100;

  if (!isSampleRate(sampleRate)) {
    return err(`Invalid sample rate "${String(sampleRate)}". Must be one of: ${VALID_SAMPLE_RATES.join(', ')}.`);
  }

  if (container === 'wav') {
    const encoding = input.encoding ?? 'pcm_s16le';
    if (!isRawEncoding(encoding)) {
      return err(`Invalid WAV encoding "${String(encoding)}". Must be one of: ${VALID_RAW_ENCODINGS.join(', ')}.`);
    }
    return ok({ container: 'wav', encoding, sample_rate: sampleRate });
  }

  if (container === 'raw') {
    const encoding = input.encoding ?? 'pcm_s16le';
    if (!isRawEncoding(encoding)) {
      return err(`Invalid raw encoding "${String(encoding)}". Must be one of: ${VALID_RAW_ENCODINGS.join(', ')}.`);
    }
    return ok({ container: 'raw', encoding, sample_rate: sampleRate });
  }

  if (container === 'mp3') {
    const bitRate = input.bitRate ?? 128000;
    if (!isMp3BitRate(bitRate)) {
      return err(`Invalid MP3 bit rate "${String(bitRate)}". Must be one of: ${VALID_MP3_BIT_RATES.join(', ')}.`);
    }
    return ok({ container: 'mp3', sample_rate: sampleRate, bit_rate: bitRate });
  }

  return err(`Invalid output container "${String(container)}". Must be "wav", "mp3", or "raw".`);
}

export function mimeTypeForOutputFormat(format: OutputFormat): string {
  switch (format.container) {
    case 'wav':
      return 'audio/wav';
    case 'mp3':
      return 'audio/mpeg';
    case 'raw':
      return 'application/octet-stream';
    default:
      return assertNever(format);
  }
}

export function acceptHeaderForOutputFormat(format: OutputFormat): string {
  switch (format.container) {
    case 'wav':
      return 'audio/wav';
    case 'mp3':
      return 'audio/mpeg';
    case 'raw':
      return 'audio/*, application/octet-stream';
    default:
      return assertNever(format);
  }
}

export function fileExtensionForOutputFormat(format: OutputFormat): string {
  switch (format.container) {
    case 'wav':
      return 'wav';
    case 'mp3':
      return 'mp3';
    case 'raw':
      return 'pcm';
    default:
      return assertNever(format);
  }
}

export interface AudioClip {
  readonly bytes: Uint8Array;
  readonly fileName: string;
  readonly mimeType: string;
}

export interface RawAudioClipInput {
  readonly bytes: unknown;
  readonly fileName?: unknown;
  readonly mimeType?: unknown;
  readonly maxBytes?: number;
  readonly fieldLabel: string;
}

export function parseAudioClip(input: RawAudioClipInput): Result<AudioClip, string> {
  if (!(input.bytes instanceof Uint8Array)) {
    return err(`${input.fieldLabel} must be a binary audio buffer.`);
  }
  if (input.bytes.byteLength === 0) {
    return err(`${input.fieldLabel} must not be empty.`);
  }
  if (input.maxBytes !== undefined && input.bytes.byteLength > input.maxBytes) {
    return err(
      `${input.fieldLabel} exceeds maximum size of ${input.maxBytes} bytes (received ${input.bytes.byteLength} bytes).`,
    );
  }

  const fileName =
    typeof input.fileName === 'string' && input.fileName.trim().length > 0
      ? input.fileName.trim()
      : 'audio.wav';
  const mimeType =
    typeof input.mimeType === 'string' && input.mimeType.trim().length > 0
      ? input.mimeType.trim()
      : 'audio/wav';

  return ok({ bytes: input.bytes, fileName, mimeType });
}
