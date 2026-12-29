import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, beforeEach, describe, it } from 'node:test';

import type {
  IBinaryData,
  IDataObject,
  IExecuteFunctions,
  INode,
  INodeExecutionData,
} from 'n8n-workflow';

import { CartesiaApi } from '../credentials/CartesiaApi.credentials';
import { Cartesia } from '../nodes/Cartesia/Cartesia.node';
import { MockCartesiaServer } from './mockCartesiaServer';

const NODE_TEST_SECRET = 'sk_car_node_execution_secret_999';

interface MockExecuteOptions {
  readonly items: INodeExecutionData[];
  readonly params: Record<string, unknown>;
  readonly credentials: Record<string, unknown>;
  readonly continueOnFail?: boolean;
}

function createMockExecuteContext(options: MockExecuteOptions): IExecuteFunctions {
  const node: INode = {
    id: 'cartesia-node-1',
    name: 'Cartesia',
    type: 'n8n-nodes-cartesia.cartesia',
    typeVersion: 1,
    position: [0, 0],
    parameters: {},
  };

  const context = {
    getNode: () => node,
    getInputData: () => options.items,
    getCredentials: async (name: string) => {
      assert.equal(name, 'cartesiaApi');
      return options.credentials;
    },
    getNodeParameter: (name: string, _itemIndex: number, fallback?: unknown) => {
      if (name in options.params) {
        return options.params[name];
      }
      return fallback;
    },
    continueOnFail: () => options.continueOnFail ?? false,
    helpers: {
      assertBinaryData: (itemIndex: number, propertyName: string): IBinaryData => {
        const entry = options.items[itemIndex]?.binary?.[propertyName];
        if (!entry) {
          throw new Error(`No binary data property "${propertyName}" exists on item ${itemIndex}.`);
        }
        return entry;
      },
      getBinaryDataBuffer: async (itemIndex: number, propertyName: string): Promise<Buffer> => {
        const entry = options.items[itemIndex]?.binary?.[propertyName];
        if (!entry) {
          throw new Error(`No binary data property "${propertyName}" exists on item ${itemIndex}.`);
        }
        return Buffer.from(entry.data, 'base64');
      },
      prepareBinaryData: async (
        binaryData: Buffer,
        fileName?: string,
        mimeType?: string,
      ): Promise<IBinaryData> => ({
        data: binaryData.toString('base64'),
        mimeType: mimeType ?? 'application/octet-stream',
        fileName: fileName ?? 'file.bin',
      }),
    },
  };

  return context as unknown as IExecuteFunctions;
}

describe('Cartesia n8n node, credential, and example workflow', () => {
  const server = new MockCartesiaServer({ expectedApiKey: NODE_TEST_SECRET });
  const nodeInstance = new Cartesia();
  const credentialInstance = new CartesiaApi();

  before(async () => {
    await server.start();
  });

  after(async () => {
    await server.stop();
  });

  beforeEach(() => {
    server.clearRequests();
  });

  function defaultCreds() {
    return {
      apiKey: NODE_TEST_SECRET,
      authHeaderMode: 'authorization',
      apiVersion: '2026-08-14',
      baseUrl: server.baseUrl,
    };
  }

  it('exposes valid n8n metadata with usableAsTool: true and GET /whoami credential test', () => {
    assert.equal(nodeInstance.description.name, 'cartesia');
    assert.equal(nodeInstance.description.usableAsTool, true);
    assert.equal(nodeInstance.description.icon, 'file:cartesia.svg');
    assert.deepEqual(nodeInstance.description.credentials, [{ name: 'cartesiaApi', required: true }]);

    assert.equal(credentialInstance.name, 'cartesiaApi');
    assert.equal(credentialInstance.test.request.url, '/whoami');
    assert.equal(credentialInstance.test.request.method, 'GET');
  });

  it('executes Sonic TTS -> binary output -> Ink STT transcription roundtrip', async () => {
    const ttsCtx = createMockExecuteContext({
      items: [{ json: {} }],
      credentials: defaultCreds(),
      params: {
        resource: 'tts',
        operation: 'generate',
        modelId: 'sonic-3.6',
        voiceId: 'voice-en-001',
        transcript: 'Roundtrip audio test',
        container: 'wav',
        sampleRate: 44100,
        encoding: 'pcm_s16le',
        binaryPropertyName: 'speech',
        additionalOptions: {
          language: 'en',
          speed: 1.0,
          volume: 1.0,
          emotion: 'neutral',
          fileName: 'roundtrip.wav',
          save: true,
        },
      },
    });

    const ttsOut = await nodeInstance.execute.call(ttsCtx);
    const ttsItem = ttsOut[0]?.[0];
    assert.ok(ttsItem);
    assert.equal(ttsItem.json.cartesiaFileId, 'file_saved_98765');
    assert.equal(ttsItem.json.fileName, 'roundtrip.wav');
    assert.equal(ttsItem.binary?.speech?.mimeType, 'audio/wav');

    // Feed generated binary audio directly into Ink STT
    const sttCtx = createMockExecuteContext({
      items: [ttsItem],
      credentials: defaultCreds(),
      params: {
        resource: 'stt',
        operation: 'transcribe',
        binaryPropertyName: 'speech',
        model: 'ink-whisper',
        additionalOptions: {
          language: 'en',
          wordTimestamps: true,
        },
      },
    });

    const sttOut = await nodeInstance.execute.call(sttCtx);
    const sttItem = sttOut[0]?.[0];
    assert.ok(sttItem);
    assert.equal(sttItem.json.type, 'transcript');
    assert.match(String(sttItem.json.text), /roundtrip\.wav/);
    assert.equal(Array.isArray(sttItem.json.words), true);
  });

  it('executes Audio Infill with binary clips and returns binary audio', async () => {
    const sampleClip: IBinaryData = {
      data: Buffer.from('AUDIO_SEGMENT_BYTES').toString('base64'),
      mimeType: 'audio/wav',
      fileName: 'segment.wav',
    };
    const ctx = createMockExecuteContext({
      items: [{ json: {}, binary: { left_audio: sampleClip, right_audio: sampleClip } }],
      credentials: defaultCreds(),
      params: {
        resource: 'infill',
        operation: 'generate',
        modelId: 'sonic-3',
        voiceId: 'voice-en-001',
        transcript: 'middle bridge',
        language: 'en',
        leftBinaryPropertyName: 'left_audio',
        rightBinaryPropertyName: 'right_audio',
        container: 'wav',
        sampleRate: 44100,
        encoding: 'pcm_s16le',
        outputBinaryPropertyName: 'infill_out',
      },
    });

    const out = await nodeInstance.execute.call(ctx);
    const item = out[0]?.[0];
    assert.ok(item);
    assert.equal(item.binary?.infill_out?.mimeType, 'audio/wav');
    assert.equal(
      Buffer.from(item.binary?.infill_out?.data ?? '', 'base64').toString('utf8'),
      'INFILL:19:19',
    );
  });

  it('executes Voice list, get, clone (binary), localize, update, and delete via Cartesia.execute()', async () => {
    const listOut = await nodeInstance.execute.call(
      createMockExecuteContext({
        items: [{ json: {} }],
        credentials: { ...defaultCreds(), authHeaderMode: 'x-api-key' },
        params: {
          resource: 'voice',
          operation: 'list',
          filters: { language: 'en', limit: 10, includePreviewUrl: true },
        },
      }),
    );
    const listed = listOut[0]?.[0]?.json.data as Array<Record<string, unknown>>;
    assert.equal(listed[0]?.id, 'voice-en-001');
    assert.equal(server.requests[0]?.headers['x-api-key'], NODE_TEST_SECRET);

    const getOut = await nodeInstance.execute.call(
      createMockExecuteContext({
        items: [{ json: {} }],
        credentials: defaultCreds(),
        params: {
          resource: 'voice',
          operation: 'get',
          voiceId: 'voice-en-001',
          includePreviewUrl: true,
        },
      }),
    );
    assert.equal(getOut[0]?.[0]?.json.id, 'voice-en-001');
    assert.equal(typeof getOut[0]?.[0]?.json.preview_file_url, 'string');

    const clipData: IBinaryData = {
      data: Buffer.from('CLONE_SAMPLE_AUDIO').toString('base64'),
      mimeType: 'audio/wav',
      fileName: 'host.wav',
    };

    const cloneOut = await nodeInstance.execute.call(
      createMockExecuteContext({
        items: [{ json: {}, binary: { data: clipData } }],
        credentials: defaultCreds(),
        params: {
          resource: 'voice',
          operation: 'clone',
          binaryPropertyName: 'data',
          name: 'Studio Host',
          language: 'en',
          additionalOptions: { tagline: 'Studio clone', access: 'private' },
        },
      }),
    );
    assert.equal(cloneOut[0]?.[0]?.json.id, 'voice-cloned-123');

    const localizeOut = await nodeInstance.execute.call(
      createMockExecuteContext({
        items: [{ json: {} }],
        credentials: defaultCreds(),
        params: {
          resource: 'voice',
          operation: 'localize',
          voiceId: 'voice-cloned-123',
          name: 'Studio Host FR',
          accent: 'parisian',
          additionalOptions: { tagline: 'French host', access: 'private' },
        },
      }),
    );
    assert.equal(localizeOut[0]?.[0]?.json.id, 'voice-localized-456');
    assert.equal(localizeOut[0]?.[0]?.json.accent, 'parisian');

    const updateOut = await nodeInstance.execute.call(
      createMockExecuteContext({
        items: [{ json: {} }],
        credentials: defaultCreds(),
        params: {
          resource: 'voice',
          operation: 'update',
          voiceId: 'voice-cloned-123',
          updateFields: { name: 'Studio Host v2', gender: 'clear' },
        },
      }),
    );
    assert.equal(updateOut[0]?.[0]?.json.name, 'Studio Host v2');
    assert.equal(updateOut[0]?.[0]?.json.gender, null);

    const delOut = await nodeInstance.execute.call(
      createMockExecuteContext({
        items: [{ json: {} }],
        credentials: defaultCreds(),
        params: {
          resource: 'voice',
          operation: 'delete',
          voiceId: 'voice-cloned-123',
        },
      }),
    );
    assert.deepEqual(delOut[0]?.[0]?.json, {
      deleted: true,
      voiceId: 'voice-cloned-123',
      status: 204,
    });
  });

  it('rejects invalid credentials at the execution boundary before making network calls', async () => {
    const badCredCtx = createMockExecuteContext({
      items: [{ json: {} }],
      credentials: {
        apiKey: '',
        baseUrl: server.baseUrl,
        apiVersion: '2026-08-14',
      },
      params: {
        resource: 'voice',
        operation: 'list',
        filters: {},
      },
    });

    await assert.rejects(() => nodeInstance.execute.call(badCredCtx), /API key is required/i);
    assert.equal(server.requests.length, 0);
  });

  it('never leaks API key in continueOnFail output or thrown NodeOperationError', async () => {
    const continueCtx = createMockExecuteContext({
      items: [{ json: {} }],
      credentials: defaultCreds(),
      continueOnFail: true,
      params: {
        resource: 'tts',
        operation: 'generate',
        modelId: 'sonic-3.6',
        voiceId: 'trigger-echo-secret',
        transcript: 'Leak test',
        container: 'wav',
        sampleRate: 44100,
        encoding: 'pcm_s16le',
        binaryPropertyName: 'data',
        additionalOptions: {},
      },
    });

    const out = await nodeInstance.execute.call(continueCtx);
    const serialized = JSON.stringify(out);
    assert.equal(serialized.includes(NODE_TEST_SECRET), false);
    assert.equal(serialized.includes('[REDACTED]'), true);

    const throwCtx = createMockExecuteContext({
      items: [{ json: {} }],
      credentials: defaultCreds(),
      continueOnFail: false,
      params: {
        resource: 'tts',
        operation: 'generate',
        modelId: 'sonic-3.6',
        voiceId: 'trigger-echo-secret',
        transcript: 'Leak throw test',
        container: 'wav',
        sampleRate: 44100,
        encoding: 'pcm_s16le',
        binaryPropertyName: 'data',
        additionalOptions: {},
      },
    });

    await assert.rejects(
      () => nodeInstance.execute.call(throwCtx),
      (err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        assert.equal(message.includes(NODE_TEST_SECRET), false);
        assert.equal(message.includes('[REDACTED]'), true);
        return true;
      },
    );
  });

  it('validates examples/cartesia-voice-ai-workflow.json structure and parameter alignment', () => {
    const workflowPath = resolve(__dirname, '..', '..', 'examples', 'cartesia-voice-ai-workflow.json');
    const raw = readFileSync(workflowPath, 'utf8');
    const workflow = JSON.parse(raw) as {
      name: string;
      nodes: Array<{
        id: string;
        name: string;
        type: string;
        typeVersion: number;
        parameters: IDataObject;
        credentials?: Record<string, unknown>;
      }>;
      connections: Record<string, { main: Array<Array<{ node: string; type: string; index: number }>> }>;
    };

    assert.equal(typeof workflow.name, 'string');
    assert.ok(workflow.nodes.length >= 5);

    const nodeNames = new Set(workflow.nodes.map((n) => n.name));
    const validPropertyNames = new Set(nodeInstance.description.properties.map((p) => p.name));

    const cartesiaNodes = workflow.nodes.filter((n) => n.type === 'n8n-nodes-cartesia.cartesia');
    assert.ok(cartesiaNodes.length >= 4);

    for (const cNode of cartesiaNodes) {
      assert.equal(cNode.typeVersion, 1);
      assert.ok(cNode.credentials?.cartesiaApi, `Node ${cNode.name} must reference cartesiaApi credential`);
      for (const paramKey of Object.keys(cNode.parameters)) {
        assert.ok(
          validPropertyNames.has(paramKey),
          `Workflow node "${cNode.name}" uses unknown parameter "${paramKey}"`,
        );
      }
    }

    for (const [sourceName, outputs] of Object.entries(workflow.connections)) {
      assert.ok(nodeNames.has(sourceName), `Connection source "${sourceName}" does not exist`);
      for (const branch of outputs.main) {
        for (const edge of branch) {
          assert.ok(nodeNames.has(edge.node), `Connection target "${edge.node}" does not exist`);
        }
      }
    }

    // Ensure no secret literals appear in example workflow
    assert.equal(raw.includes('sk_car_'), false);
  });
});
