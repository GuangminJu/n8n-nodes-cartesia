import { parseAudioClip } from '../domain/AudioFormat';
import { type CartesiaErrorOutcome } from '../domain/CartesiaError';
import { err, ok, type Result } from '../domain/Result';
import { type MultipartField, type RequestSpec } from './RequestSpec';

export const MAX_VOICE_CLONE_BYTES = 16 * 1024 * 1024;
export const MAX_VOICE_TAGLINE_LENGTH = 32;

const VALID_GENDERS = ['masculine', 'feminine', 'gender_neutral'] as const;
type GenderPresentation = (typeof VALID_GENDERS)[number];

const VALID_ACCESS = ['private', 'public'] as const;
type VoiceAccess = (typeof VALID_ACCESS)[number];

function optionalTrimmedString(raw: unknown): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function isGenderPresentation(raw: unknown): raw is GenderPresentation {
  return typeof raw === 'string' && (VALID_GENDERS as readonly string[]).includes(raw);
}

function isVoiceAccess(raw: unknown): raw is VoiceAccess {
  return typeof raw === 'string' && (VALID_ACCESS as readonly string[]).includes(raw);
}

export interface RawListVoicesInput {
  readonly limit?: unknown;
  readonly startingAfter?: unknown;
  readonly endingBefore?: unknown;
  readonly q?: unknown;
  readonly isOwner?: unknown;
  readonly gender?: unknown;
  readonly language?: unknown;
  readonly includeArchived?: unknown;
  readonly includePreviewUrl?: unknown;
}

export function buildListVoicesRequest(
  input: RawListVoicesInput,
): Result<RequestSpec, CartesiaErrorOutcome> {
  const query: Array<readonly [string, string]> = [];

  if (input.limit !== undefined && input.limit !== null && input.limit !== '') {
    if (typeof input.limit !== 'number' || !Number.isInteger(input.limit) || input.limit < 1 || input.limit > 100) {
      return err({
        kind: 'validation',
        field: 'limit',
        message: 'Limit must be an integer between 1 and 100.',
      });
    }
    query.push(['limit', String(input.limit)]);
  }

  const startingAfter = optionalTrimmedString(input.startingAfter);
  if (startingAfter) {
    query.push(['starting_after', startingAfter]);
  }

  const endingBefore = optionalTrimmedString(input.endingBefore);
  if (endingBefore) {
    query.push(['ending_before', endingBefore]);
  }

  const q = optionalTrimmedString(input.q);
  if (q) {
    query.push(['q', q]);
  }

  if (typeof input.isOwner === 'boolean') {
    query.push(['is_owner', String(input.isOwner)]);
  }

  const gender = optionalTrimmedString(input.gender);
  if (gender !== undefined) {
    if (!isGenderPresentation(gender)) {
      return err({
        kind: 'validation',
        field: 'gender',
        message: `Gender must be one of: ${VALID_GENDERS.join(', ')}.`,
      });
    }
    query.push(['gender', gender]);
  }

  const language = optionalTrimmedString(input.language);
  if (language) {
    query.push(['language', language]);
  }

  if (typeof input.includeArchived === 'boolean') {
    query.push(['include_archived', String(input.includeArchived)]);
  }

  if (input.includePreviewUrl === true) {
    query.push(['expand[]', 'preview_file_url']);
  }

  return ok({
    method: 'GET',
    path: '/voices',
    query: query.length > 0 ? query : undefined,
    accept: 'application/json',
    body: { kind: 'none' },
    responseKind: 'json',
  });
}

export interface RawGetVoiceInput {
  readonly voiceId?: unknown;
  readonly includePreviewUrl?: unknown;
}

export function buildGetVoiceRequest(
  input: RawGetVoiceInput,
): Result<RequestSpec, CartesiaErrorOutcome> {
  const voiceId = optionalTrimmedString(input.voiceId);
  if (!voiceId) {
    return err({
      kind: 'validation',
      field: 'voiceId',
      message: 'Voice ID is required.',
    });
  }

  const query: Array<readonly [string, string]> = [];
  if (input.includePreviewUrl === true) {
    query.push(['expand[]', 'preview_file_url']);
  }

  return ok({
    method: 'GET',
    path: `/voices/${encodeURIComponent(voiceId)}`,
    query: query.length > 0 ? query : undefined,
    accept: 'application/json',
    body: { kind: 'none' },
    responseKind: 'json',
  });
}

export interface RawCloneVoiceInput {
  readonly clipBytes: unknown;
  readonly fileName?: unknown;
  readonly mimeType?: unknown;
  readonly name?: unknown;
  readonly language?: unknown;
  readonly description?: unknown;
  readonly tagline?: unknown;
  readonly accent?: unknown;
  readonly access?: unknown;
}

export function buildCloneVoiceRequest(
  input: RawCloneVoiceInput,
): Result<RequestSpec, CartesiaErrorOutcome> {
  const clipResult = parseAudioClip({
    bytes: input.clipBytes,
    fileName: input.fileName,
    mimeType: input.mimeType,
    maxBytes: MAX_VOICE_CLONE_BYTES,
    fieldLabel: 'Voice clone audio clip',
  });
  if (!clipResult.ok) {
    return err({
      kind: 'validation',
      field: 'clip',
      message: clipResult.error,
    });
  }

  const name = optionalTrimmedString(input.name);
  if (!name) {
    return err({
      kind: 'validation',
      field: 'name',
      message: 'Voice name is required.',
    });
  }

  const language = optionalTrimmedString(input.language);
  if (!language) {
    return err({
      kind: 'validation',
      field: 'language',
      message: 'Voice language is required (for example "en").',
    });
  }

  const tagline = optionalTrimmedString(input.tagline);
  if (tagline && tagline.length > MAX_VOICE_TAGLINE_LENGTH) {
    return err({
      kind: 'validation',
      field: 'tagline',
      message: `Tagline must be at most ${MAX_VOICE_TAGLINE_LENGTH} characters (received ${tagline.length}).`,
    });
  }

  const access = optionalTrimmedString(input.access);
  if (access !== undefined && !isVoiceAccess(access)) {
    return err({
      kind: 'validation',
      field: 'access',
      message: `Access must be one of: ${VALID_ACCESS.join(', ')}.`,
    });
  }

  const fields: MultipartField[] = [
    { kind: 'file', name: 'clip', clip: clipResult.value },
    { kind: 'text', name: 'name', value: name },
    { kind: 'text', name: 'language', value: language },
  ];

  const description = optionalTrimmedString(input.description);
  if (description) {
    fields.push({ kind: 'text', name: 'description', value: description });
  }
  if (tagline) {
    fields.push({ kind: 'text', name: 'tagline', value: tagline });
  }
  const accent = optionalTrimmedString(input.accent);
  if (accent) {
    fields.push({ kind: 'text', name: 'accent', value: accent });
  }
  if (access) {
    fields.push({ kind: 'text', name: 'access', value: access });
  }

  return ok({
    method: 'POST',
    path: '/voices/clone',
    accept: 'application/json',
    body: { kind: 'multipart', fields },
    responseKind: 'json',
  });
}

export interface RawLocalizeVoiceInput {
  readonly voiceId?: unknown;
  readonly name?: unknown;
  readonly accent?: unknown;
  readonly description?: unknown;
  readonly tagline?: unknown;
  readonly access?: unknown;
}

export function buildLocalizeVoiceRequest(
  input: RawLocalizeVoiceInput,
): Result<RequestSpec, CartesiaErrorOutcome> {
  const voiceId = optionalTrimmedString(input.voiceId);
  if (!voiceId) {
    return err({
      kind: 'validation',
      field: 'voiceId',
      message: 'Source Voice ID is required.',
    });
  }

  const name = optionalTrimmedString(input.name);
  if (!name) {
    return err({
      kind: 'validation',
      field: 'name',
      message: 'Localized voice name is required.',
    });
  }

  const accent = optionalTrimmedString(input.accent);
  if (!accent) {
    return err({
      kind: 'validation',
      field: 'accent',
      message: 'Target accent ID is required (for example "parisian" or "british").',
    });
  }

  const tagline = optionalTrimmedString(input.tagline);
  if (tagline && tagline.length > MAX_VOICE_TAGLINE_LENGTH) {
    return err({
      kind: 'validation',
      field: 'tagline',
      message: `Tagline must be at most ${MAX_VOICE_TAGLINE_LENGTH} characters (received ${tagline.length}).`,
    });
  }

  const access = optionalTrimmedString(input.access);
  if (access !== undefined && !isVoiceAccess(access)) {
    return err({
      kind: 'validation',
      field: 'access',
      message: `Access must be one of: ${VALID_ACCESS.join(', ')}.`,
    });
  }

  const payload: Record<string, unknown> = {
    voice_id: voiceId,
    name,
    accent,
  };

  const description = optionalTrimmedString(input.description);
  if (description) {
    payload.description = description;
  }
  if (tagline) {
    payload.tagline = tagline;
  }
  if (access) {
    payload.access = access;
  }

  return ok({
    method: 'POST',
    path: '/voices/localize',
    accept: 'application/json',
    body: { kind: 'json', payload },
    responseKind: 'json',
  });
}

export interface RawUpdateVoiceInput {
  readonly voiceId?: unknown;
  readonly name?: unknown;
  readonly description?: unknown;
  readonly gender?: unknown;
  readonly accent?: unknown;
  readonly access?: unknown;
}

export function buildUpdateVoiceRequest(
  input: RawUpdateVoiceInput,
): Result<RequestSpec, CartesiaErrorOutcome> {
  const voiceId = optionalTrimmedString(input.voiceId);
  if (!voiceId) {
    return err({
      kind: 'validation',
      field: 'voiceId',
      message: 'Voice ID is required.',
    });
  }

  const payload: Record<string, unknown> = {};

  const name = optionalTrimmedString(input.name);
  if (name) {
    payload.name = name;
  }

  if (typeof input.description === 'string' && input.description.trim().length > 0) {
    payload.description = input.description.trim();
  }

  if (input.gender === null || input.gender === 'clear') {
    payload.gender = null;
  } else {
    const gender = optionalTrimmedString(input.gender);
    if (gender !== undefined) {
      if (!isGenderPresentation(gender)) {
        return err({
          kind: 'validation',
          field: 'gender',
          message: `Gender must be one of: ${VALID_GENDERS.join(', ')}, or null to clear.`,
        });
      }
      payload.gender = gender;
    }
  }

  const accent = optionalTrimmedString(input.accent);
  if (accent) {
    payload.accent = accent;
  }

  const access = optionalTrimmedString(input.access);
  if (access !== undefined) {
    if (!isVoiceAccess(access)) {
      return err({
        kind: 'validation',
        field: 'access',
        message: `Access must be one of: ${VALID_ACCESS.join(', ')}.`,
      });
    }
    payload.access = access;
  }

  if (Object.keys(payload).length === 0) {
    return err({
      kind: 'validation',
      field: 'name',
      message: 'Provide at least one field to update (name, description, gender, accent, or access).',
    });
  }

  return ok({
    method: 'PATCH',
    path: `/voices/${encodeURIComponent(voiceId)}`,
    accept: 'application/json',
    body: { kind: 'json', payload },
    responseKind: 'json',
  });
}

export interface RawDeleteVoiceInput {
  readonly voiceId?: unknown;
}

export function buildDeleteVoiceRequest(
  input: RawDeleteVoiceInput,
): Result<RequestSpec, CartesiaErrorOutcome> {
  const voiceId = optionalTrimmedString(input.voiceId);
  if (!voiceId) {
    return err({
      kind: 'validation',
      field: 'voiceId',
      message: 'Voice ID is required.',
    });
  }

  return ok({
    method: 'DELETE',
    path: `/voices/${encodeURIComponent(voiceId)}`,
    accept: '*/*',
    body: { kind: 'none' },
    responseKind: 'empty',
  });
}

export function buildWhoamiRequest(): RequestSpec {
  return {
    method: 'GET',
    path: '/whoami',
    accept: 'application/json',
    body: { kind: 'none' },
    responseKind: 'json',
  };
}
