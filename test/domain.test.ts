import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { inspect } from 'node:util';

import { ApiKey } from '../src/domain/ApiKey';
import { ApiVersion, DEFAULT_CARTESIA_API_VERSION } from '../src/domain/ApiVersion';
import {
  fileExtensionForOutputFormat,
  mimeTypeForOutputFormat,
  parseAudioClip,
  parseOutputFormat,
} from '../src/domain/AudioFormat';
import { parseCartesiaConfig } from '../src/domain/AuthConfig';
import { BaseUrl, DEFAULT_CARTESIA_BASE_URL } from '../src/domain/BaseUrl';
import { parseHttpErrorBody } from '../src/domain/CartesiaError';

describe('Domain boundary parsing and secret opacity', () => {
  it('ApiKey keeps the secret opaque across string, JSON, inspect, and reflection', () => {
    const secret = 'sk_car_superSecretTokenValue_987654321';
    const parsed = ApiKey.parse(`  ${secret}  `);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const key = parsed.value;
    assert.equal(String(key), '[REDACTED]');
    assert.equal(`${key}`, '[REDACTED]');
    assert.equal(JSON.stringify({ key }), '{"key":"[REDACTED]"}');
    assert.equal(inspect(key), 'ApiKey([REDACTED])');
    assert.deepEqual(Object.keys(key), []);
    assert.deepEqual(Object.getOwnPropertyNames(key), []);
    assert.equal(key.valueOf(), '[REDACTED]');

    // Confirm no leakage in stringified forms
    assert.equal(String(key).includes(secret), false);
    assert.equal(inspect(key).includes(secret), false);

    // Apply auth headers without exposing raw key getter
    const bearerHeaders = new Headers();
    key.applyAuthHeader(bearerHeaders, 'authorization');
    assert.equal(bearerHeaders.get('authorization'), `Bearer ${secret}`);
    assert.equal(bearerHeaders.get('x-api-key'), null);

    const xKeyHeaders = new Headers();
    key.applyAuthHeader(xKeyHeaders, 'x-api-key');
    assert.equal(xKeyHeaders.get('x-api-key'), secret);
    assert.equal(xKeyHeaders.get('authorization'), null);
  });

  it('ApiKey rejects empty strings and CR/LF header-injection characters', () => {
    const empty = ApiKey.parse('   ');
    assert.equal(empty.ok, false);
    if (!empty.ok) assert.equal(empty.error, 'missing_api_key');

    const injected = ApiKey.parse('sk_car_abc\r\nX-Evil: 1');
    assert.equal(injected.ok, false);
    if (!injected.ok) assert.equal(injected.error, 'invalid_api_key_characters');
  });

  it('ApiKey.redact strips exact secrets, URL-encoded forms, Bearer tokens, and sk_car_* patterns', () => {
    const secret = 'sk_car_alpha+beta/gamma=123';
    const parsed = ApiKey.parse(secret);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;

    const dirty = `Failed with ${secret}, encoded ${encodeURIComponent(secret)}, header Bearer other_secret_tok, and sk_car_admin_leak99`;
    const clean = parsed.value.redact(dirty);
    assert.equal(clean.includes(secret), false);
    assert.equal(clean.includes(encodeURIComponent(secret)), false);
    assert.equal(clean.includes('other_secret_tok'), false);
    assert.equal(clean.includes('sk_car_admin_leak99'), false);
    assert.equal(clean.includes('[REDACTED]'), true);
  });

  it('BaseUrl enforces HTTP/HTTPS and rejects embedded credentials or query strings', () => {
    const fallback = BaseUrl.parse('');
    assert.equal(fallback.ok, true);
    if (fallback.ok) assert.equal(fallback.value.toString(), DEFAULT_CARTESIA_BASE_URL);

    const trailing = BaseUrl.parse('https://api.cartesia.ai///');
    assert.equal(trailing.ok, true);
    if (trailing.ok) {
      assert.equal(trailing.value.toString(), 'https://api.cartesia.ai');
      assert.equal(
        trailing.value.resolve('/voices', [['expand[]', 'preview_file_url']]),
        'https://api.cartesia.ai/voices?expand%5B%5D=preview_file_url',
      );
    }

    const ftp = BaseUrl.parse('ftp://api.cartesia.ai');
    assert.equal(ftp.ok, false);
    if (!ftp.ok) assert.equal(ftp.error, 'unsupported_protocol');

    const creds = BaseUrl.parse('https://user:pass@api.cartesia.ai');
    assert.equal(creds.ok, false);
    if (!creds.ok) assert.equal(creds.error, 'embedded_credentials_not_allowed');

    const query = BaseUrl.parse('https://api.cartesia.ai?foo=bar');
    assert.equal(query.ok, false);
    if (!query.ok) assert.equal(query.error, 'query_or_fragment_not_allowed');
  });

  it('ApiVersion enforces real YYYY-MM-DD dates and defaults to 2026-08-14', () => {
    const def = ApiVersion.parse(undefined);
    assert.equal(def.ok, true);
    if (def.ok) assert.equal(def.value.toString(), DEFAULT_CARTESIA_API_VERSION);

    const impossibleDate = ApiVersion.parse('2026-02-30');
    assert.equal(impossibleDate.ok, false);

    const malformed = ApiVersion.parse('v1');
    assert.equal(malformed.ok, false);
  });

  it('parseCartesiaConfig parses complete config once or returns a named field error', () => {
    const valid = parseCartesiaConfig({
      apiKey: 'sk_car_valid_123',
      authHeaderMode: 'x-api-key',
      apiVersion: '2026-08-14',
      baseUrl: 'https://api.cartesia.ai',
      timeoutMs: 15000,
    });
    assert.equal(valid.ok, true);

    const badMode = parseCartesiaConfig({
      apiKey: 'sk_car_valid_123',
      authHeaderMode: 'cookie',
    });
    assert.equal(badMode.ok, false);
    if (!badMode.ok) assert.equal(badMode.error.field, 'authHeaderMode');

    const badTimeout = parseCartesiaConfig({
      apiKey: 'sk_car_valid_123',
      timeoutMs: 10,
    });
    assert.equal(badTimeout.ok, false);
    if (!badTimeout.ok) assert.equal(badTimeout.error.field, 'timeoutMs');
  });

  it('parseOutputFormat and parseAudioClip validate containers, rates, and byte limits', () => {
    const wav = parseOutputFormat({ container: 'wav', sampleRate: 44100, encoding: 'pcm_f32le' });
    assert.equal(wav.ok, true);
    if (wav.ok) {
      assert.equal(mimeTypeForOutputFormat(wav.value), 'audio/wav');
      assert.equal(fileExtensionForOutputFormat(wav.value), 'wav');
    }

    const mp3 = parseOutputFormat({ container: 'mp3', sampleRate: 24000, bitRate: 128000 });
    assert.equal(mp3.ok, true);
    if (mp3.ok) {
      assert.equal(mimeTypeForOutputFormat(mp3.value), 'audio/mpeg');
      assert.equal(fileExtensionForOutputFormat(mp3.value), 'mp3');
    }

    const badRate = parseOutputFormat({ container: 'wav', sampleRate: 12345 });
    assert.equal(badRate.ok, false);

    const badBitRate = parseOutputFormat({ container: 'mp3', sampleRate: 44100, bitRate: 999 });
    assert.equal(badBitRate.ok, false);

    const tooLarge = parseAudioClip({
      bytes: new Uint8Array(100),
      maxBytes: 64,
      fieldLabel: 'Clip',
    });
    assert.equal(tooLarge.ok, false);
  });

  it('parseHttpErrorBody parses 2026-08-14 JSON envelopes and legacy plain text while redacting secrets', () => {
    const keyRes = ApiKey.parse('sk_car_top_secret_xyz');
    assert.equal(keyRes.ok, true);
    if (!keyRes.ok) return;

    const structured = parseHttpErrorBody(
      429,
      JSON.stringify({
        error_code: 'concurrency_limited',
        title: 'Too many concurrent requests',
        message: 'Key sk_car_top_secret_xyz hit limit',
        request_id: '550e8400-e29b-41d4-a716-446655440000',
      }),
      keyRes.value,
    );
    assert.equal(structured.errorCode, 'concurrency_limited');
    assert.equal(structured.requestId, '550e8400-e29b-41d4-a716-446655440000');
    assert.equal(structured.message.includes('sk_car_top_secret_xyz'), false);
    assert.equal(structured.message.includes('[REDACTED]'), true);

    const legacy = parseHttpErrorBody(400, 'Bad Request: Invalid audio format', keyRes.value);
    assert.equal(legacy.title, 'Bad Request');
    assert.equal(legacy.message, 'Invalid audio format');
  });
});
