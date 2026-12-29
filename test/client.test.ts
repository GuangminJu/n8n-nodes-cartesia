import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

import { parseCartesiaConfig } from '../src/domain/AuthConfig';
import { formatErrorSummary, toRedactedErrorPayload } from '../src/domain/CartesiaError';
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
  buildWhoamiRequest,
} from '../src/protocol/VoiceRequest';
import { CartesiaClient } from '../src/transport/CartesiaClient';
import { MockCartesiaServer } from './mockCartesiaServer';

const TEST_API_KEY = 'sk_car_mock_integration_secret_42';

describe('CartesiaClient HTTP transport against local mock server', () => {
  const server = new MockCartesiaServer({ expectedApiKey: TEST_API_KEY });

  before(async () => {
    await server.start();
  });

  after(async () => {
    await server.stop();
  });

  beforeEach(() => {
    server.clearRequests();
  });

  function createClient(overrides?: { authHeaderMode?: 'authorization' | 'x-api-key'; timeoutMs?: number }) {
    const parsed = parseCartesiaConfig({
      apiKey: TEST_API_KEY,
      baseUrl: server.baseUrl,
      apiVersion: '2026-08-14',
      authHeaderMode: overrides?.authHeaderMode ?? 'authorization',
      timeoutMs: overrides?.timeoutMs ?? 5000,
    });
    assert.equal(parsed.ok, true);
    if (!parsed.ok) throw new Error('Expected valid config');
    return { config: parsed.value, client: new CartesiaClient(parsed.value) };
  }

  it('supports both Authorization: Bearer and X-API-Key headers with Cartesia-Version', async () => {
    const { client: bearerClient } = createClient({ authHeaderMode: 'authorization' });
    const res1 = await bearerClient.executeJson(buildWhoamiRequest());
    assert.equal(res1.ok, true);
    if (res1.ok) assert.equal(res1.value.org_id, 'org_cartesia_mock');
    assert.equal(server.requests[0]?.headers.authorization, `Bearer ${TEST_API_KEY}`);
    assert.equal(server.requests[0]?.headers['cartesia-version'], '2026-08-14');

    const { client: xKeyClient } = createClient({ authHeaderMode: 'x-api-key' });
    const res2 = await xKeyClient.executeJson(buildWhoamiRequest());
    assert.equal(res2.ok, true);
    assert.equal(server.requests[1]?.headers['x-api-key'], TEST_API_KEY);
    assert.equal(server.requests[1]?.headers.authorization, undefined);
  });

  it('generates binary audio from POST /tts/bytes for WAV and MP3 with Cartesia-File-ID', async () => {
    const { client } = createClient();
    const specRes = buildTtsBytesRequest({
      modelId: 'sonic-3.6',
      voiceId: 'voice-en-001',
      transcript: 'Hello world',
      outputFormat: { container: 'mp3', sampleRate: 44100, bitRate: 128000 },
      save: true,
    });
    assert.equal(specRes.ok, true);
    if (!specRes.ok) return;

    const audio = await client.executeBinary(specRes.value.spec);
    assert.equal(audio.ok, true);
    if (!audio.ok) return;
    assert.equal(audio.value.contentType, 'audio/mpeg');
    assert.equal(audio.value.cartesiaFileId, 'file_saved_98765');
    assert.deepEqual(Array.from(audio.value.data.slice(0, 3)), [0x49, 0x44, 0x33]);
  });

  it('uploads binary audio via multipart/form-data to POST /stt and returns transcription + word timestamps', async () => {
    const { client } = createClient();
    const audioBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0x20, 0x30, 0x40]);
    const specRes = buildSttTranscribeRequest({
      fileBytes: audioBytes,
      fileName: 'clip.wav',
      mimeType: 'audio/wav',
      model: 'ink-whisper',
      language: 'en',
      wordTimestamps: true,
      encoding: 'pcm_s16le',
      sampleRate: 16000,
    });
    assert.equal(specRes.ok, true);
    if (!specRes.ok) return;

    const transcript = await client.executeJson(specRes.value);
    assert.equal(transcript.ok, true);
    if (!transcript.ok) return;

    assert.equal(transcript.value.type, 'transcript');
    assert.equal(transcript.value.text, 'Transcribed 8 bytes from clip.wav');
    assert.equal(Array.isArray(transcript.value.words), true);

    const recorded = server.requests[0];
    assert.equal(recorded?.searchParams.get('encoding'), 'pcm_s16le');
    assert.equal(recorded?.searchParams.get('sample_rate'), '16000');
    const filePart = recorded?.multipartParts?.find((p) => p.name === 'file');
    assert.deepEqual(Array.from(filePart?.data ?? []), Array.from(audioBytes));
  });

  it('sends multipart left/right clips to POST /infill/bytes and receives binary audio', async () => {
    const { client } = createClient();
    const specRes = buildInfillBytesRequest({
      leftAudio: { bytes: new Uint8Array([1, 2, 3]), fileName: 'left.wav', mimeType: 'audio/wav' },
      rightAudio: { bytes: new Uint8Array([4, 5, 6, 7]), fileName: 'right.wav', mimeType: 'audio/wav' },
      voiceId: 'voice-en-001',
      transcript: 'seamless middle words',
      language: 'en',
      outputFormat: { container: 'wav', sampleRate: 44100, encoding: 'pcm_s16le' },
    });
    assert.equal(specRes.ok, true);
    if (!specRes.ok) return;

    const infill = await client.executeBinary(specRes.value.spec);
    assert.equal(infill.ok, true);
    if (!infill.ok) return;
    assert.equal(infill.value.contentType, 'audio/wav');
    assert.equal(Buffer.from(infill.value.data).toString('utf8'), 'INFILL:3:4');
  });

  it('executes full Voices lifecycle: list, get, clone, localize, update, delete', async () => {
    const { client } = createClient();

    const listSpec = buildListVoicesRequest({ limit: 5, language: 'en', includePreviewUrl: true });
    assert.equal(listSpec.ok, true);
    if (!listSpec.ok) return;
    const listRes = await client.executeJson(listSpec.value);
    assert.equal(listRes.ok, true);
    if (listRes.ok) {
      const voices = listRes.value.data as Array<Record<string, unknown>>;
      assert.equal(voices[0]?.id, 'voice-en-001');
      assert.equal(typeof voices[0]?.preview_file_url, 'string');
    }

    const getSpec = buildGetVoiceRequest({ voiceId: 'voice-en-001', includePreviewUrl: true });
    assert.equal(getSpec.ok, true);
    if (!getSpec.ok) return;
    const getRes = await client.executeJson(getSpec.value);
    assert.equal(getRes.ok, true);
    if (getRes.ok) assert.equal(getRes.value.id, 'voice-en-001');

    const cloneSpec = buildCloneVoiceRequest({
      clipBytes: new Uint8Array([9, 8, 7, 6, 5]),
      fileName: 'speaker.wav',
      mimeType: 'audio/wav',
      name: 'Cloned Host',
      language: 'en',
      tagline: 'Warm host',
      access: 'private',
    });
    assert.equal(cloneSpec.ok, true);
    if (!cloneSpec.ok) return;
    const cloneRes = await client.executeJson(cloneSpec.value);
    assert.equal(cloneRes.ok, true);
    if (cloneRes.ok) {
      assert.equal(cloneRes.value.id, 'voice-cloned-123');
      assert.equal(cloneRes.value.clip_bytes, 5);
    }

    const locSpec = buildLocalizeVoiceRequest({
      voiceId: 'voice-cloned-123',
      name: 'Cloned Host FR',
      accent: 'parisian',
    });
    assert.equal(locSpec.ok, true);
    if (!locSpec.ok) return;
    const locRes = await client.executeJson(locSpec.value);
    assert.equal(locRes.ok, true);
    if (locRes.ok) assert.equal(locRes.value.accent, 'parisian');

    const updSpec = buildUpdateVoiceRequest({
      voiceId: 'voice-cloned-123',
      name: 'Renamed Host',
      gender: 'clear',
    });
    assert.equal(updSpec.ok, true);
    if (!updSpec.ok) return;
    const updRes = await client.executeJson(updSpec.value);
    assert.equal(updRes.ok, true);
    if (updRes.ok) {
      assert.equal(updRes.value.name, 'Renamed Host');
      assert.equal(updRes.value.gender, null);
    }

    const delSpec = buildDeleteVoiceRequest({ voiceId: 'voice-cloned-123' });
    assert.equal(delSpec.ok, true);
    if (!delSpec.ok) return;
    const delRes = await client.executeEmpty(delSpec.value);
    assert.equal(delRes.ok, true);
    if (delRes.ok) assert.equal(delRes.value.status, 204);
  });

  it('handles structured 429 errors, legacy plain-text errors, timeouts, and redacts upstream secret echoes', async () => {
    const { config, client } = createClient({ timeoutMs: 150 });

    const rateSpec = buildTtsBytesRequest({ voiceId: 'trigger-429', transcript: 'hi' });
    assert.equal(rateSpec.ok, true);
    if (!rateSpec.ok) return;
    const rateRes = await client.executeBinary(rateSpec.value.spec);
    assert.equal(rateRes.ok, false);
    if (!rateRes.ok) {
      assert.equal(rateRes.error.kind, 'http');
      if (rateRes.error.kind === 'http') {
        assert.equal(rateRes.error.details.status, 429);
        assert.equal(rateRes.error.details.errorCode, 'concurrency_limited');
        assert.equal(rateRes.error.details.requestId, 'req-429-001');
      }
    }

    // Negative secret-leak test: upstream intentionally echoes raw API key
    const leakSpec = buildTtsBytesRequest({ voiceId: 'trigger-echo-secret', transcript: 'hi' });
    assert.equal(leakSpec.ok, true);
    if (!leakSpec.ok) return;
    const leakRes = await client.executeBinary(leakSpec.value.spec);
    assert.equal(leakRes.ok, false);
    if (!leakRes.ok) {
      const summary = formatErrorSummary(leakRes.error, config.apiKey);
      const payload = JSON.stringify(toRedactedErrorPayload(leakRes.error, config.apiKey));
      assert.equal(summary.includes(TEST_API_KEY), false);
      assert.equal(payload.includes(TEST_API_KEY), false);
      assert.equal(summary.includes('[REDACTED]'), true);
    }

    const legacySpec = buildTtsBytesRequest({ voiceId: 'trigger-legacy-error', transcript: 'hi' });
    assert.equal(legacySpec.ok, true);
    if (!legacySpec.ok) return;
    const legacyRes = await client.executeBinary(legacySpec.value.spec);
    assert.equal(legacyRes.ok, false);
    if (!legacyRes.ok && legacyRes.error.kind === 'http') {
      assert.equal(legacyRes.error.details.title, 'Bad Request');
      assert.equal(legacyRes.error.details.message, 'Legacy plain-text error response');
    }

    const timeoutSpec = buildTtsBytesRequest({ voiceId: 'trigger-timeout', transcript: 'slow' });
    assert.equal(timeoutSpec.ok, true);
    if (!timeoutSpec.ok) return;
    const timeoutRes = await client.executeBinary(timeoutSpec.value.spec);
    assert.equal(timeoutRes.ok, false);
    if (!timeoutRes.ok) {
      assert.equal(timeoutRes.error.kind, 'timeout');
    }
  });
});
