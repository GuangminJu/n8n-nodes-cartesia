import {
  acceptHeaderForOutputFormat,
  type OutputFormat,
  parseAudioClip,
  parseOutputFormat,
  type RawOutputFormatInput,
} from '../domain/AudioFormat';
import { type CartesiaErrorOutcome } from '../domain/CartesiaError';
import { err, ok, type Result } from '../domain/Result';
import { type MultipartField, type RequestSpec } from './RequestSpec';

export const DEFAULT_INFILL_MODEL = 'sonic-3';

export interface RawInfillClipInput {
  readonly bytes: unknown;
  readonly fileName?: unknown;
  readonly mimeType?: unknown;
}

export interface RawInfillBytesInput {
  readonly leftAudio?: RawInfillClipInput;
  readonly rightAudio?: RawInfillClipInput;
  readonly modelId?: unknown;
  readonly language?: unknown;
  readonly transcript?: unknown;
  readonly voiceId?: unknown;
  readonly outputFormat?: RawOutputFormatInput;
}

export interface ParsedInfillBytesRequest {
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

export function buildInfillBytesRequest(
  input: RawInfillBytesInput,
): Result<ParsedInfillBytesRequest, CartesiaErrorOutcome> {
  if (!input.leftAudio && !input.rightAudio) {
    return err({
      kind: 'validation',
      field: 'leftAudio',
      message: 'Audio Infill requires at least one of left_audio or right_audio.',
    });
  }

  const fields: MultipartField[] = [];

  if (input.leftAudio) {
    const leftResult = parseAudioClip({
      bytes: input.leftAudio.bytes,
      fileName: input.leftAudio.fileName,
      mimeType: input.leftAudio.mimeType,
      fieldLabel: 'Left audio clip',
    });
    if (!leftResult.ok) {
      return err({ kind: 'validation', field: 'leftAudio', message: leftResult.error });
    }
    fields.push({ kind: 'file', name: 'left_audio', clip: leftResult.value });
  }

  if (input.rightAudio) {
    const rightResult = parseAudioClip({
      bytes: input.rightAudio.bytes,
      fileName: input.rightAudio.fileName,
      mimeType: input.rightAudio.mimeType,
      fieldLabel: 'Right audio clip',
    });
    if (!rightResult.ok) {
      return err({ kind: 'validation', field: 'rightAudio', message: rightResult.error });
    }
    fields.push({ kind: 'file', name: 'right_audio', clip: rightResult.value });
  }

  const transcript = optionalTrimmedString(input.transcript);
  if (!transcript) {
    return err({
      kind: 'validation',
      field: 'transcript',
      message: 'Infill transcript is required and must not be empty.',
    });
  }

  const voiceId = optionalTrimmedString(input.voiceId);
  if (!voiceId) {
    return err({
      kind: 'validation',
      field: 'voiceId',
      message: 'Voice ID is required for Audio Infill.',
    });
  }

  const modelId = optionalTrimmedString(input.modelId) ?? DEFAULT_INFILL_MODEL;
  const language = optionalTrimmedString(input.language) ?? 'en';

  const formatResult = parseOutputFormat(input.outputFormat ?? {});
  if (!formatResult.ok) {
    return err({
      kind: 'validation',
      field: 'outputFormat',
      message: formatResult.error,
    });
  }

  fields.push(
    { kind: 'text', name: 'model_id', value: modelId },
    { kind: 'text', name: 'language', value: language },
    { kind: 'text', name: 'transcript', value: transcript },
    { kind: 'text', name: 'voice_id', value: voiceId },
    { kind: 'text', name: 'output_format[container]', value: formatResult.value.container },
    { kind: 'text', name: 'output_format[sample_rate]', value: String(formatResult.value.sample_rate) },
  );

  if (formatResult.value.container === 'mp3') {
    fields.push({
      kind: 'text',
      name: 'output_format[bit_rate]',
      value: String(formatResult.value.bit_rate),
    });
  } else {
    fields.push({
      kind: 'text',
      name: 'output_format[encoding]',
      value: formatResult.value.encoding,
    });
  }

  return ok({
    outputFormat: formatResult.value,
    spec: {
      method: 'POST',
      path: '/infill/bytes',
      accept: acceptHeaderForOutputFormat(formatResult.value),
      body: { kind: 'multipart', fields },
      responseKind: 'binary',
    },
  });
}
