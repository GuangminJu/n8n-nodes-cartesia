import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildInfillBytesRequest } from '../src/protocol/InfillRequest';
import { buildSttTranscribeRequest } from '../src/protocol/SttRequest';
import { buildTtsBytesRequest } from '../src/protocol/TtsRequest';
import {
  buildCloneVoiceRequest,
  buildDeleteVoiceRequest,
  buildGetVoiceRequest,
  buildListVoicesRequest,
  buildLocalizeVoiceRequest,
  buildUpdateVoiceRequest,
  MAX_VOICE_CLONE_BYTES,
} from '../src/protocol/VoiceRequest';

describe('Protocol functional core request builders', () => {
  it('buildTtsBytesRequest builds POST /tts/bytes payload and rejects language+locale together', () => {
    const valid = buildTtsBytesRequest({
      modelId: 'sonic-3.6',
      voiceId: 'voice-123',
      transcript: 'Hello Cartesia',
      outputFormat: { container: 'mp3', sampleRate: 44100, bitRate: 128000 },
      locale: 'en-GB',
      speed: 1.1,
      volume: 1.2,
      emotion: 'excited',
      save: true,
    });
    assert.equal(valid.ok, true);
    if (!valid.ok) return;

    assert.equal(valid.value.spec.method, 'POST');
    assert.equal(valid.value.spec.path, '/tts/bytes');
    assert.equal(valid.value.spec.accept, 'audio/mpeg');
    assert.equal(valid.value.spec.body.kind, 'json');
    if (valid.value.spec.body.kind === 'json') {
      assert.deepEqual(valid.value.spec.body.payload, {
        model_id: 'sonic-3.6',
        transcript: 'Hello Cartesia',
        voice: 'voice-123',
        output_format: { container: 'mp3', sample_rate: 44100, bit_rate: 128000 },
        locale: 'en-GB',
        save: true,
        generation_config: { volume: 1.2, speed: 1.1, emotion: 'excited' },
      });
    }

    const bothLangLocale = buildTtsBytesRequest({
      voiceId: 'voice-123',
      transcript: 'Conflict test',
      language: 'en',
      locale: 'en-US',
    });
    assert.equal(bothLangLocale.ok, false);
    if (!bothLangLocale.ok) assert.equal(bothLangLocale.error.kind, 'validation');

    const badSpeed = buildTtsBytesRequest({
      voiceId: 'voice-123',
      transcript: 'Too fast',
      speed: 2.5,
    });
    assert.equal(badSpeed.ok, false);

    const badVolume = buildTtsBytesRequest({
      voiceId: 'voice-123',
      transcript: 'Too quiet',
      volume: 0.2,
    });
    assert.equal(badVolume.ok, false);
  });

  it('buildSttTranscribeRequest builds POST /stt multipart fields and validates PCM query params', () => {
    const valid = buildSttTranscribeRequest({
      fileBytes: new Uint8Array([1, 2, 3, 4]),
      fileName: 'sample.wav',
      mimeType: 'audio/wav',
      model: 'ink-whisper',
      language: 'en',
      wordTimestamps: true,
      encoding: 'pcm_s16le',
      sampleRate: 16000,
    });
    assert.equal(valid.ok, true);
    if (!valid.ok) return;

    assert.equal(valid.value.path, '/stt');
    assert.deepEqual(valid.value.query, [
      ['encoding', 'pcm_s16le'],
      ['sample_rate', '16000'],
    ]);
    assert.equal(valid.value.body.kind, 'multipart');
    if (valid.value.body.kind === 'multipart') {
      const names = valid.value.body.fields.map((f) => f.name);
      assert.deepEqual(names, ['file', 'model', 'language', 'timestamp_granularities[]']);
    }

    const badSampleRate = buildSttTranscribeRequest({
      fileBytes: new Uint8Array([1, 2]),
      sampleRate: 96000,
    });
    assert.equal(badSampleRate.ok, false);
  });

  it('buildInfillBytesRequest requires at least one audio clip and encodes output_format bracket fields', () => {
    const missingClips = buildInfillBytesRequest({
      voiceId: 'voice-1',
      transcript: 'bridge text',
    });
    assert.equal(missingClips.ok, false);

    const valid = buildInfillBytesRequest({
      leftAudio: { bytes: new Uint8Array([10, 20]), fileName: 'left.wav', mimeType: 'audio/wav' },
      voiceId: 'voice-1',
      transcript: 'bridge text',
      language: 'en',
      outputFormat: { container: 'mp3', sampleRate: 44100, bitRate: 192000 },
    });
    assert.equal(valid.ok, true);
    if (!valid.ok) return;
    assert.equal(valid.value.spec.path, '/infill/bytes');
    assert.equal(valid.value.spec.body.kind, 'multipart');
    if (valid.value.spec.body.kind === 'multipart') {
      const map = new Map(
        valid.value.spec.body.fields
          .filter((f) => f.kind === 'text')
          .map((f) => [f.name, f.value]),
      );
      assert.equal(map.get('output_format[container]'), 'mp3');
      assert.equal(map.get('output_format[sample_rate]'), '44100');
      assert.equal(map.get('output_format[bit_rate]'), '192000');
      assert.equal(map.has('output_format[encoding]'), false);
    }
  });

  it('Voice request builders enforce limits, tagline length, URL encoding, and non-empty PATCH', () => {
    const badLimit = buildListVoicesRequest({ limit: 101 });
    assert.equal(badLimit.ok, false);

    const getRes = buildGetVoiceRequest({ voiceId: 'voice/with space', includePreviewUrl: true });
    assert.equal(getRes.ok, true);
    if (getRes.ok) {
      assert.equal(getRes.value.path, '/voices/voice%2Fwith%20space');
      assert.deepEqual(getRes.value.query, [['expand[]', 'preview_file_url']]);
    }

    const longTagline = buildCloneVoiceRequest({
      clipBytes: new Uint8Array([1, 2, 3]),
      name: 'My Voice',
      language: 'en',
      tagline: 'x'.repeat(33),
    });
    assert.equal(longTagline.ok, false);

    const hugeClip = buildCloneVoiceRequest({
      clipBytes: new Uint8Array(MAX_VOICE_CLONE_BYTES + 1),
      name: 'Huge Voice',
      language: 'en',
    });
    assert.equal(hugeClip.ok, false);

    const localize = buildLocalizeVoiceRequest({
      voiceId: 'voice-1',
      name: 'French Voice',
      accent: 'parisian',
    });
    assert.equal(localize.ok, true);

    const emptyUpdate = buildUpdateVoiceRequest({ voiceId: 'voice-1' });
    assert.equal(emptyUpdate.ok, false);

    const clearGender = buildUpdateVoiceRequest({ voiceId: 'voice-1', gender: 'clear' });
    assert.equal(clearGender.ok, true);
    if (clearGender.ok && clearGender.value.body.kind === 'json') {
      assert.equal(clearGender.value.body.payload.gender, null);
    }

    const del = buildDeleteVoiceRequest({ voiceId: 'voice-1' });
    assert.equal(del.ok, true);
    if (del.ok) assert.equal(del.value.responseKind, 'empty');
  });
});
