import {
  NodeOperationError,
  type IDataObject,
  type IExecuteFunctions,
  type INodeExecutionData,
} from 'n8n-workflow';

import {
  fileExtensionForOutputFormat,
  mimeTypeForOutputFormat,
} from '../../src/domain/AudioFormat';
import {
  type CartesiaConfig,
  parseCartesiaConfig,
  type RawCartesiaConfig,
} from '../../src/domain/AuthConfig';
import {
  type CartesiaErrorOutcome,
  formatErrorSummary,
  redactText,
  toRedactedErrorPayload,
} from '../../src/domain/CartesiaError';
import { err, ok, type Result } from '../../src/domain/Result';
import { buildInfillBytesRequest, type RawInfillClipInput } from '../../src/protocol/InfillRequest';
import { buildSttTranscribeRequest } from '../../src/protocol/SttRequest';
import { buildTtsBytesRequest } from '../../src/protocol/TtsRequest';
import {
  buildCloneVoiceRequest,
  buildDeleteVoiceRequest,
  buildGetVoiceRequest,
  buildListVoicesRequest,
  buildLocalizeVoiceRequest,
  buildUpdateVoiceRequest,
} from '../../src/protocol/VoiceRequest';
import { CartesiaClient, type FetchLike } from '../../src/transport/CartesiaClient';

export interface ExecutorDependencies {
  readonly fetchFn?: FetchLike;
}

export async function executeCartesiaNode(
  context: IExecuteFunctions,
  deps: ExecutorDependencies = {},
): Promise<INodeExecutionData[][]> {
  const rawCredentials = (await context.getCredentials('cartesiaApi')) as RawCartesiaConfig;
  const configResult = parseCartesiaConfig(rawCredentials);
  if (!configResult.ok) {
    throw new NodeOperationError(
      context.getNode(),
      redactText(configResult.error.message),
    );
  }

  const config = configResult.value;
  const client = new CartesiaClient(config, deps.fetchFn);
  const items = context.getInputData();
  const returnData: INodeExecutionData[] = [];

  for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
    try {
      const result = await executeItem(context, client, itemIndex);
      if (result.ok) {
        returnData.push(result.value);
      } else {
        handleItemError(context, config, itemIndex, result.error, returnData);
      }
    } catch (caught) {
      const rawMessage = caught instanceof Error ? caught.message : String(caught);
      const outcome: CartesiaErrorOutcome = {
        kind: 'validation',
        message: redactText(rawMessage, config.apiKey),
      };
      handleItemError(context, config, itemIndex, outcome, returnData);
    }
  }

  return [returnData];
}

function handleItemError(
  context: IExecuteFunctions,
  config: CartesiaConfig,
  itemIndex: number,
  outcome: CartesiaErrorOutcome,
  returnData: INodeExecutionData[],
): void {
  const summary = formatErrorSummary(outcome, config.apiKey);
  if (context.continueOnFail()) {
    returnData.push({
      json: {
        error: summary,
        details: toRedactedErrorPayload(outcome, config.apiKey),
      },
      pairedItem: { item: itemIndex },
    });
    return;
  }

  throw new NodeOperationError(context.getNode(), summary, { itemIndex });
}

async function executeItem(
  context: IExecuteFunctions,
  client: CartesiaClient,
  itemIndex: number,
): Promise<Result<INodeExecutionData, CartesiaErrorOutcome>> {
  const resource = context.getNodeParameter('resource', itemIndex) as string;
  const operation = context.getNodeParameter('operation', itemIndex) as string;

  switch (resource) {
    case 'tts':
      if (operation === 'generate') {
        return executeTtsGenerate(context, client, itemIndex);
      }
      return err({
        kind: 'validation',
        field: 'operation',
        message: `Unsupported TTS operation "${operation}".`,
      });

    case 'stt':
      if (operation === 'transcribe') {
        return executeSttTranscribe(context, client, itemIndex);
      }
      return err({
        kind: 'validation',
        field: 'operation',
        message: `Unsupported STT operation "${operation}".`,
      });

    case 'infill':
      if (operation === 'generate') {
        return executeInfillGenerate(context, client, itemIndex);
      }
      return err({
        kind: 'validation',
        field: 'operation',
        message: `Unsupported Audio Infill operation "${operation}".`,
      });

    case 'voice':
      return executeVoiceOperation(context, client, operation, itemIndex);

    default:
      return err({
        kind: 'validation',
        field: 'resource',
        message: `Unsupported Cartesia resource "${resource}".`,
      });
  }
}

async function executeTtsGenerate(
  context: IExecuteFunctions,
  client: CartesiaClient,
  itemIndex: number,
): Promise<Result<INodeExecutionData, CartesiaErrorOutcome>> {
  const modelId = context.getNodeParameter('modelId', itemIndex) as string;
  const voiceId = context.getNodeParameter('voiceId', itemIndex) as string;
  const transcript = context.getNodeParameter('transcript', itemIndex) as string;
  const container = context.getNodeParameter('container', itemIndex) as string;
  const sampleRate = context.getNodeParameter('sampleRate', itemIndex) as number;
  const encoding =
    container === 'mp3'
      ? undefined
      : (context.getNodeParameter('encoding', itemIndex) as string);
  const bitRate =
    container === 'mp3'
      ? (context.getNodeParameter('bitRate', itemIndex) as number)
      : undefined;
  const binaryPropertyName = (
    context.getNodeParameter('binaryPropertyName', itemIndex) as string
  ).trim();
  const additionalOptions = context.getNodeParameter(
    'additionalOptions',
    itemIndex,
    {},
  ) as IDataObject;

  if (binaryPropertyName.length === 0) {
    return err({
      kind: 'validation',
      field: 'binaryPropertyName',
      message: 'Output binary property name must not be empty.',
    });
  }

  const parsed = buildTtsBytesRequest({
    modelId,
    voiceId,
    transcript,
    outputFormat: { container, sampleRate, encoding, bitRate },
    language: additionalOptions.language,
    locale: additionalOptions.locale,
    accent: additionalOptions.accent,
    normalization: additionalOptions.normalization,
    pronunciationDictId: additionalOptions.pronunciationDictId,
    save: additionalOptions.save,
    volume: additionalOptions.volume,
    speed: additionalOptions.speed,
    emotion: additionalOptions.emotion,
  });

  if (!parsed.ok) {
    return parsed;
  }

  const binaryResult = await client.executeBinary(parsed.value.spec);
  if (!binaryResult.ok) {
    return binaryResult;
  }

  const ext = fileExtensionForOutputFormat(parsed.value.outputFormat);
  const customFileName =
    typeof additionalOptions.fileName === 'string' && additionalOptions.fileName.trim().length > 0
      ? additionalOptions.fileName.trim()
      : `cartesia-tts.${ext}`;
  const fallbackMime = mimeTypeForOutputFormat(parsed.value.outputFormat);
  const mimeType = binaryResult.value.contentType.startsWith('audio/')
    ? binaryResult.value.contentType
    : fallbackMime;

  const binaryData = await context.helpers.prepareBinaryData(
    Buffer.from(binaryResult.value.data),
    customFileName,
    mimeType,
  );

  return ok({
    json: {
      resource: 'tts',
      operation: 'generate',
      modelId,
      voiceId,
      container: parsed.value.outputFormat.container,
      sampleRate: parsed.value.outputFormat.sample_rate,
      mimeType,
      fileName: customFileName,
      byteLength: binaryResult.value.data.byteLength,
      binaryPropertyName,
      cartesiaFileId: binaryResult.value.cartesiaFileId,
    },
    binary: {
      [binaryPropertyName]: binaryData,
    },
    pairedItem: { item: itemIndex },
  });
}

async function executeSttTranscribe(
  context: IExecuteFunctions,
  client: CartesiaClient,
  itemIndex: number,
): Promise<Result<INodeExecutionData, CartesiaErrorOutcome>> {
  const binaryPropertyName = (
    context.getNodeParameter('binaryPropertyName', itemIndex) as string
  ).trim();
  const model = context.getNodeParameter('model', itemIndex) as string;
  const additionalOptions = context.getNodeParameter(
    'additionalOptions',
    itemIndex,
    {},
  ) as IDataObject;

  const binaryMeta = context.helpers.assertBinaryData(itemIndex, binaryPropertyName);
  const buffer = await context.helpers.getBinaryDataBuffer(itemIndex, binaryPropertyName);

  const encoding =
    typeof additionalOptions.encoding === 'string' && additionalOptions.encoding.trim().length > 0
      ? additionalOptions.encoding.trim()
      : undefined;
  const sampleRate =
    encoding !== undefined && typeof additionalOptions.sampleRate === 'number'
      ? additionalOptions.sampleRate
      : undefined;

  const parsed = buildSttTranscribeRequest({
    fileBytes: buffer,
    fileName: binaryMeta.fileName ?? 'audio.wav',
    mimeType: binaryMeta.mimeType ?? 'audio/wav',
    model,
    language: additionalOptions.language,
    wordTimestamps: additionalOptions.wordTimestamps,
    encoding,
    sampleRate,
  });

  if (!parsed.ok) {
    return parsed;
  }

  const responseResult = await client.executeJson<IDataObject>(parsed.value);
  if (!responseResult.ok) {
    return responseResult;
  }

  return ok({
    json: responseResult.value,
    pairedItem: { item: itemIndex },
  });
}

async function executeInfillGenerate(
  context: IExecuteFunctions,
  client: CartesiaClient,
  itemIndex: number,
): Promise<Result<INodeExecutionData, CartesiaErrorOutcome>> {
  const modelId = context.getNodeParameter('modelId', itemIndex) as string;
  const voiceId = context.getNodeParameter('voiceId', itemIndex) as string;
  const transcript = context.getNodeParameter('transcript', itemIndex) as string;
  const language = context.getNodeParameter('language', itemIndex) as string;
  const leftProperty = (
    context.getNodeParameter('leftBinaryPropertyName', itemIndex, '') as string
  ).trim();
  const rightProperty = (
    context.getNodeParameter('rightBinaryPropertyName', itemIndex, '') as string
  ).trim();
  const container = context.getNodeParameter('container', itemIndex) as string;
  const sampleRate = context.getNodeParameter('sampleRate', itemIndex) as number;
  const encoding =
    container === 'mp3'
      ? undefined
      : (context.getNodeParameter('encoding', itemIndex) as string);
  const bitRate =
    container === 'mp3'
      ? (context.getNodeParameter('bitRate', itemIndex) as number)
      : undefined;
  const outputBinaryPropertyName = (
    context.getNodeParameter('outputBinaryPropertyName', itemIndex) as string
  ).trim();

  if (outputBinaryPropertyName.length === 0) {
    return err({
      kind: 'validation',
      field: 'outputBinaryPropertyName',
      message: 'Output binary property name must not be empty.',
    });
  }

  let leftAudio: RawInfillClipInput | undefined;
  if (leftProperty.length > 0) {
    const meta = context.helpers.assertBinaryData(itemIndex, leftProperty);
    const buf = await context.helpers.getBinaryDataBuffer(itemIndex, leftProperty);
    leftAudio = {
      bytes: buf,
      fileName: meta.fileName ?? 'left_audio.wav',
      mimeType: meta.mimeType ?? 'audio/wav',
    };
  }

  let rightAudio: RawInfillClipInput | undefined;
  if (rightProperty.length > 0) {
    const meta = context.helpers.assertBinaryData(itemIndex, rightProperty);
    const buf = await context.helpers.getBinaryDataBuffer(itemIndex, rightProperty);
    rightAudio = {
      bytes: buf,
      fileName: meta.fileName ?? 'right_audio.wav',
      mimeType: meta.mimeType ?? 'audio/wav',
    };
  }

  const parsed = buildInfillBytesRequest({
    leftAudio,
    rightAudio,
    modelId,
    voiceId,
    transcript,
    language,
    outputFormat: { container, sampleRate, encoding, bitRate },
  });
  if (!parsed.ok) {
    return parsed;
  }

  const binaryResult = await client.executeBinary(parsed.value.spec);
  if (!binaryResult.ok) {
    return binaryResult;
  }

  const ext = fileExtensionForOutputFormat(parsed.value.outputFormat);
  const fileName = `cartesia-infill.${ext}`;
  const fallbackMime = mimeTypeForOutputFormat(parsed.value.outputFormat);
  const mimeType = binaryResult.value.contentType.startsWith('audio/')
    ? binaryResult.value.contentType
    : fallbackMime;

  const binaryData = await context.helpers.prepareBinaryData(
    Buffer.from(binaryResult.value.data),
    fileName,
    mimeType,
  );

  return ok({
    json: {
      resource: 'infill',
      operation: 'generate',
      modelId,
      voiceId,
      language,
      container: parsed.value.outputFormat.container,
      sampleRate: parsed.value.outputFormat.sample_rate,
      mimeType,
      fileName,
      byteLength: binaryResult.value.data.byteLength,
      binaryPropertyName: outputBinaryPropertyName,
    },
    binary: {
      [outputBinaryPropertyName]: binaryData,
    },
    pairedItem: { item: itemIndex },
  });
}

async function executeVoiceOperation(
  context: IExecuteFunctions,
  client: CartesiaClient,
  operation: string,
  itemIndex: number,
): Promise<Result<INodeExecutionData, CartesiaErrorOutcome>> {
  switch (operation) {
    case 'list': {
      const filters = context.getNodeParameter('filters', itemIndex, {}) as IDataObject;
      const parsed = buildListVoicesRequest({
        limit: filters.limit,
        startingAfter: filters.startingAfter,
        endingBefore: filters.endingBefore,
        q: filters.q,
        isOwner: filters.isOwner,
        gender: filters.gender,
        language: filters.language,
        includeArchived: filters.includeArchived,
        includePreviewUrl: filters.includePreviewUrl,
      });
      if (!parsed.ok) {
        return parsed;
      }
      const res = await client.executeJson<IDataObject>(parsed.value);
      if (!res.ok) {
        return res;
      }
      return ok({ json: res.value, pairedItem: { item: itemIndex } });
    }

    case 'get': {
      const voiceId = context.getNodeParameter('voiceId', itemIndex) as string;
      const includePreviewUrl = context.getNodeParameter(
        'includePreviewUrl',
        itemIndex,
        false,
      ) as boolean;
      const parsed = buildGetVoiceRequest({ voiceId, includePreviewUrl });
      if (!parsed.ok) {
        return parsed;
      }
      const res = await client.executeJson<IDataObject>(parsed.value);
      if (!res.ok) {
        return res;
      }
      return ok({ json: res.value, pairedItem: { item: itemIndex } });
    }

    case 'clone': {
      const binaryPropertyName = (
        context.getNodeParameter('binaryPropertyName', itemIndex) as string
      ).trim();
      const name = context.getNodeParameter('name', itemIndex) as string;
      const language = context.getNodeParameter('language', itemIndex) as string;
      const additionalOptions = context.getNodeParameter(
        'additionalOptions',
        itemIndex,
        {},
      ) as IDataObject;

      const binaryMeta = context.helpers.assertBinaryData(itemIndex, binaryPropertyName);
      const buffer = await context.helpers.getBinaryDataBuffer(itemIndex, binaryPropertyName);

      const parsed = buildCloneVoiceRequest({
        clipBytes: buffer,
        fileName: binaryMeta.fileName ?? 'clip.wav',
        mimeType: binaryMeta.mimeType ?? 'audio/wav',
        name,
        language,
        description: additionalOptions.description,
        tagline: additionalOptions.tagline,
        accent: additionalOptions.accent,
        access: additionalOptions.access,
      });
      if (!parsed.ok) {
        return parsed;
      }
      const res = await client.executeJson<IDataObject>(parsed.value);
      if (!res.ok) {
        return res;
      }
      return ok({ json: res.value, pairedItem: { item: itemIndex } });
    }

    case 'localize': {
      const voiceId = context.getNodeParameter('voiceId', itemIndex) as string;
      const name = context.getNodeParameter('name', itemIndex) as string;
      const accent = context.getNodeParameter('accent', itemIndex) as string;
      const additionalOptions = context.getNodeParameter(
        'additionalOptions',
        itemIndex,
        {},
      ) as IDataObject;

      const parsed = buildLocalizeVoiceRequest({
        voiceId,
        name,
        accent,
        description: additionalOptions.description,
        tagline: additionalOptions.tagline,
        access: additionalOptions.access,
      });
      if (!parsed.ok) {
        return parsed;
      }
      const res = await client.executeJson<IDataObject>(parsed.value);
      if (!res.ok) {
        return res;
      }
      return ok({ json: res.value, pairedItem: { item: itemIndex } });
    }

    case 'update': {
      const voiceId = context.getNodeParameter('voiceId', itemIndex) as string;
      const updateFields = context.getNodeParameter(
        'updateFields',
        itemIndex,
        {},
      ) as IDataObject;

      const parsed = buildUpdateVoiceRequest({
        voiceId,
        name: updateFields.name,
        description: updateFields.description,
        gender: updateFields.gender,
        accent: updateFields.accent,
        access: updateFields.access,
      });
      if (!parsed.ok) {
        return parsed;
      }
      const res = await client.executeJson<IDataObject>(parsed.value);
      if (!res.ok) {
        return res;
      }
      return ok({ json: res.value, pairedItem: { item: itemIndex } });
    }

    case 'delete': {
      const voiceId = context.getNodeParameter('voiceId', itemIndex) as string;
      const parsed = buildDeleteVoiceRequest({ voiceId });
      if (!parsed.ok) {
        return parsed;
      }
      const res = await client.executeEmpty(parsed.value);
      if (!res.ok) {
        return res;
      }
      return ok({
        json: {
          deleted: true,
          voiceId: voiceId.trim(),
          status: res.value.status,
        },
        pairedItem: { item: itemIndex },
      });
    }

    default:
      return err({
        kind: 'validation',
        field: 'operation',
        message: `Unsupported Voice operation "${operation}".`,
      });
  }
}
