import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { type AddressInfo } from 'node:net';

export interface MultipartPart {
  readonly name: string;
  readonly filename?: string;
  readonly contentType?: string;
  readonly data: Buffer;
  readonly text: string;
}

export interface RecordedRequest {
  readonly method: string;
  readonly url: string;
  readonly pathname: string;
  readonly searchParams: URLSearchParams;
  readonly headers: IncomingMessage['headers'];
  readonly rawBody: Buffer;
  readonly jsonBody?: Record<string, unknown>;
  readonly multipartParts?: MultipartPart[];
}

export interface MockCartesiaServerOptions {
  readonly expectedApiKey: string;
  readonly expectedApiVersion?: string;
}

export class MockCartesiaServer {
  readonly #server: Server;
  readonly #expectedApiKey: string;
  readonly #expectedApiVersion: string;
  readonly #requests: RecordedRequest[] = [];
  #baseUrl = '';

  constructor(options: MockCartesiaServerOptions) {
    this.#expectedApiKey = options.expectedApiKey;
    this.#expectedApiVersion = options.expectedApiVersion ?? '2026-08-14';
    this.#server = createServer((req, res) => {
      void this.#handle(req, res);
    });
  }

  get baseUrl(): string {
    return this.#baseUrl;
  }

  get requests(): ReadonlyArray<RecordedRequest> {
    return this.#requests;
  }

  clearRequests(): void {
    this.#requests.length = 0;
  }

  async start(): Promise<string> {
    await new Promise<void>((resolve, reject) => {
      this.#server.once('error', reject);
      this.#server.listen(0, '127.0.0.1', () => {
        this.#server.off('error', reject);
        resolve();
      });
    });
    const addr = this.#server.address() as AddressInfo;
    this.#baseUrl = `http://127.0.0.1:${addr.port}`;
    return this.#baseUrl;
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.#server.close((err) => {
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      });
    });
  }

  async #handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const rawBody = await readBody(req);
    const parsedUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    const contentType = String(req.headers['content-type'] ?? '');

    let jsonBody: Record<string, unknown> | undefined;
    let multipartParts: MultipartPart[] | undefined;

    if (contentType.includes('application/json') && rawBody.length > 0) {
      try {
        jsonBody = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
      } catch {
        jsonBody = undefined;
      }
    } else if (contentType.includes('multipart/form-data')) {
      multipartParts = parseMultipart(rawBody, contentType);
    }

    const record: RecordedRequest = {
      method: req.method ?? 'GET',
      url: req.url ?? '/',
      pathname: parsedUrl.pathname,
      searchParams: parsedUrl.searchParams,
      headers: req.headers,
      rawBody,
      jsonBody,
      multipartParts,
    };
    this.#requests.push(record);

    const versionHeader = req.headers['cartesia-version'];
    if (versionHeader !== this.#expectedApiVersion) {
      return sendJson(res, 400, {
        error_code: 'invalid_version',
        title: 'Invalid API version',
        message: `Expected Cartesia-Version ${this.#expectedApiVersion}.`,
        request_id: 'req-version-400',
      });
    }

    const authHeader = req.headers.authorization;
    const xApiKeyHeader = req.headers['x-api-key'];
    const presentedKey =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length)
        : typeof xApiKeyHeader === 'string'
          ? xApiKeyHeader
          : '';

    if (presentedKey !== this.#expectedApiKey) {
      return sendJson(res, 401, {
        error_code: 'unauthorized',
        title: 'Unauthorized',
        message: 'Invalid Cartesia API key.',
        request_id: 'req-auth-401',
      });
    }

    // Route dispatch
    if (record.method === 'GET' && record.pathname === '/whoami') {
      return sendJson(res, 200, {
        key_id: 'key_001',
        key_description: 'Mock key',
        key_type: 'standard',
        org_id: 'org_cartesia_mock',
        org_name: 'Cartesia Mock Org',
      });
    }

    if (record.method === 'POST' && record.pathname === '/tts/bytes') {
      const voice = String(jsonBody?.voice ?? '');
      if (voice === 'trigger-429') {
        return sendJson(res, 429, {
          error_code: 'concurrency_limited',
          title: 'Too many concurrent requests',
          message: 'You have exceeded your plan concurrency limit.',
          request_id: 'req-429-001',
          doc_url: 'https://docs.cartesia.ai/use-the-api/api-errors',
        });
      }
      if (voice === 'trigger-echo-secret') {
        return sendJson(res, 500, {
          error_code: 'internal_error',
          title: 'Upstream failure',
          message: `Debug dump leaked key ${presentedKey} and Bearer ${presentedKey}`,
          request_id: 'req-500-echo',
        });
      }
      if (voice === 'trigger-legacy-error') {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad Request: Legacy plain-text error response');
        return;
      }
      if (voice === 'trigger-timeout') {
        await new Promise((resolve) => setTimeout(resolve, 400));
      }

      const outputFormat = (jsonBody?.output_format ?? {}) as Record<string, unknown>;
      const container = String(outputFormat.container ?? 'wav');
      const contentTypeHeader =
        container === 'mp3'
          ? 'audio/mpeg'
          : container === 'wav'
            ? 'audio/wav'
            : 'application/octet-stream';
      const audioPayload =
        container === 'mp3'
          ? Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x01, 0x02, 0x03])
          : container === 'wav'
            ? Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt mock-wav-bytes', 'binary')
            : Buffer.from([0x01, 0x02, 0x03, 0x04, 0x05, 0x06]);

      const headers: Record<string, string> = {
        'Content-Type': contentTypeHeader,
      };
      if (jsonBody?.save === true) {
        headers['Cartesia-File-ID'] = 'file_saved_98765';
      }
      res.writeHead(200, headers);
      res.end(audioPayload);
      return;
    }

    if (record.method === 'POST' && record.pathname === '/stt') {
      const filePart = multipartParts?.find((part) => part.name === 'file');
      const modelPart = multipartParts?.find((part) => part.name === 'model');
      if (!filePart || !modelPart) {
        return sendJson(res, 400, {
          error_code: 'bad_request',
          title: 'Missing fields',
          message: 'Multipart file and model are required.',
          request_id: 'req-stt-400',
        });
      }
      const languagePart = multipartParts?.find((part) => part.name === 'language');
      const wantsWords = multipartParts?.some(
        (part) => part.name === 'timestamp_granularities[]' && part.text === 'word',
      );
      const responseBody: Record<string, unknown> = {
        type: 'transcript',
        request_id: 'req-stt-200',
        text: `Transcribed ${filePart.data.byteLength} bytes from ${filePart.filename ?? 'unknown'}`,
        language: languagePart?.text ?? 'en',
        duration: 2.4,
      };
      if (wantsWords) {
        responseBody.words = [
          { word: 'Transcribed', start: 0.0, end: 0.5 },
          { word: 'audio', start: 0.6, end: 1.1 },
        ];
      }
      return sendJson(res, 200, responseBody);
    }

    if (record.method === 'POST' && record.pathname === '/infill/bytes') {
      const left = multipartParts?.find((part) => part.name === 'left_audio');
      const right = multipartParts?.find((part) => part.name === 'right_audio');
      if (!left && !right) {
        return sendJson(res, 400, {
          error_code: 'bad_request',
          title: 'Missing audio clips',
          message: 'At least one of left_audio or right_audio is required.',
          request_id: 'req-infill-400',
        });
      }
      const container =
        multipartParts?.find((part) => part.name === 'output_format[container]')?.text ?? 'wav';
      const mime =
        container === 'mp3'
          ? 'audio/mpeg'
          : container === 'wav'
            ? 'audio/wav'
            : 'application/octet-stream';
      const bytes = Buffer.from(`INFILL:${left?.data.byteLength ?? 0}:${right?.data.byteLength ?? 0}`, 'utf8');
      res.writeHead(200, { 'Content-Type': mime });
      res.end(bytes);
      return;
    }

    if (record.method === 'GET' && record.pathname === '/voices') {
      const expand = record.searchParams.getAll('expand[]');
      const includePreview = expand.includes('preview_file_url');
      return sendJson(res, 200, {
        data: [
          {
            id: 'voice-en-001',
            name: 'Sonic Narrator',
            description: 'Clear warm studio voice',
            language: 'en',
            status: 'active',
            access: 'public',
            visibility: 'all',
            is_owner: false,
            tagline: 'Warm narrator',
            created_at: '2026-08-14T00:00:00Z',
            ...(includePreview ? { preview_file_url: 'https://api.cartesia.ai/previews/voice-en-001.wav' } : {}),
          },
        ],
        has_more: false,
        next_page: null,
      });
    }

    if (record.method === 'POST' && record.pathname === '/voices/clone') {
      const clip = multipartParts?.find((part) => part.name === 'clip');
      const name = multipartParts?.find((part) => part.name === 'name')?.text ?? '';
      const language = multipartParts?.find((part) => part.name === 'language')?.text ?? '';
      if (!clip || !name || !language) {
        return sendJson(res, 400, {
          error_code: 'bad_request',
          title: 'Invalid clone payload',
          message: 'clip, name, and language are required.',
          request_id: 'req-clone-400',
        });
      }
      return sendJson(res, 200, {
        id: 'voice-cloned-123',
        name,
        language,
        description: multipartParts?.find((part) => part.name === 'description')?.text ?? '',
        tagline: multipartParts?.find((part) => part.name === 'tagline')?.text ?? '',
        access: multipartParts?.find((part) => part.name === 'access')?.text ?? 'private',
        visibility: 'owner',
        user_id: 'user_mock',
        created_at: '2026-08-14T01:00:00Z',
        clip_bytes: clip.data.byteLength,
      });
    }

    if (record.method === 'POST' && record.pathname === '/voices/localize') {
      return sendJson(res, 200, {
        id: 'voice-localized-456',
        name: String(jsonBody?.name ?? ''),
        description: String(jsonBody?.description ?? ''),
        tagline: String(jsonBody?.tagline ?? ''),
        language: 'fr',
        accent: String(jsonBody?.accent ?? ''),
        source_voice_id: String(jsonBody?.voice_id ?? ''),
        access: String(jsonBody?.access ?? 'private'),
        visibility: 'owner',
        created_at: '2026-08-14T02:00:00Z',
      });
    }

    if (record.pathname.startsWith('/voices/')) {
      const voiceId = decodeURIComponent(record.pathname.slice('/voices/'.length));
      if (voiceId === 'missing') {
        return sendJson(res, 404, {
          error_code: 'not_found',
          title: 'Voice not found',
          message: `Voice "${voiceId}" does not exist.`,
          request_id: 'req-voice-404',
        });
      }

      if (record.method === 'GET') {
        const includePreview = record.searchParams.getAll('expand[]').includes('preview_file_url');
        return sendJson(res, 200, {
          id: voiceId,
          name: 'Retrieved Voice',
          description: 'Mock voice details',
          language: 'en',
          status: 'active',
          access: 'private',
          visibility: 'owner',
          is_owner: true,
          tagline: 'Custom voice',
          created_at: '2026-08-14T00:00:00Z',
          ...(includePreview ? { preview_file_url: `https://api.cartesia.ai/previews/${voiceId}.wav` } : {}),
        });
      }

      if (record.method === 'PATCH') {
        return sendJson(res, 200, {
          id: voiceId,
          name: jsonBody?.name ?? 'Updated Voice',
          description: jsonBody?.description ?? 'Updated description',
          gender: jsonBody?.gender === undefined ? 'masculine' : jsonBody.gender,
          accent: jsonBody?.accent ?? null,
          access: jsonBody?.access ?? 'private',
        });
      }

      if (record.method === 'DELETE') {
        res.writeHead(204);
        res.end();
        return;
      }
    }

    return sendJson(res, 404, {
      error_code: 'route_not_found',
      title: 'Not Found',
      message: `No mock route for ${record.method} ${record.pathname}`,
      request_id: 'req-route-404',
    });
  }
}

function sendJson(res: ServerResponse, status: number, body: Record<string, unknown>): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': String(Buffer.byteLength(payload)),
  });
  res.end(payload);
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

function parseMultipart(rawBody: Buffer, contentType: string): MultipartPart[] {
  const match = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType);
  if (!match) {
    return [];
  }
  const boundary = match[1] ?? match[2] ?? '';
  const delimiter = Buffer.from(`--${boundary}`);
  const parts: MultipartPart[] = [];

  let cursor = rawBody.indexOf(delimiter);
  while (cursor !== -1) {
    const start = cursor + delimiter.length;
    if (rawBody.subarray(start, start + 2).equals(Buffer.from('--'))) {
      break;
    }
    const headerStart = rawBody.subarray(start, start + 2).equals(Buffer.from('\r\n'))
      ? start + 2
      : start;
    const nextBoundary = rawBody.indexOf(delimiter, headerStart);
    if (nextBoundary === -1) {
      break;
    }

    const partSlice = rawBody.subarray(headerStart, nextBoundary);
    const headerEnd = partSlice.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd !== -1) {
      const headerText = partSlice.subarray(0, headerEnd).toString('utf8');
      let bodyData = partSlice.subarray(headerEnd + 4);
      if (bodyData.length >= 2 && bodyData.subarray(bodyData.length - 2).equals(Buffer.from('\r\n'))) {
        bodyData = bodyData.subarray(0, bodyData.length - 2);
      }

      const disposition = /content-disposition:[^\r\n]*/i.exec(headerText)?.[0] ?? '';
      const nameMatch = /name="([^"]+)"/i.exec(disposition);
      const filenameMatch = /filename="([^"]+)"/i.exec(disposition);
      const typeMatch = /content-type:\s*([^\r\n]+)/i.exec(headerText);

      if (nameMatch?.[1]) {
        parts.push({
          name: nameMatch[1],
          filename: filenameMatch?.[1],
          contentType: typeMatch?.[1]?.trim(),
          data: Buffer.from(bodyData),
          text: bodyData.toString('utf8'),
        });
      }
    }

    cursor = nextBoundary;
  }

  return parts;
}
