import {
  NodeConnectionTypes,
  type IExecuteFunctions,
  type INodeExecutionData,
  type INodeType,
  type INodeTypeDescription,
} from 'n8n-workflow';

import { executeCartesiaNode } from './CartesiaExecutor';
import { infillFields, infillOperations } from './descriptions/InfillDescription';
import { sttFields, sttOperations } from './descriptions/SttDescription';
import { ttsFields, ttsOperations } from './descriptions/TtsDescription';
import { voiceFields, voiceOperations } from './descriptions/VoicesDescription';

export class Cartesia implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Cartesia',
    name: 'cartesia',
    icon: 'file:cartesia.svg',
    group: ['transform'],
    version: 1,
    subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
    description:
      'Generate Sonic TTS audio, transcribe with Ink STT, run Audio Infill, and manage Cartesia Voices',
    defaults: {
      name: 'Cartesia',
    },
    usableAsTool: true,
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
    credentials: [
      {
        name: 'cartesiaApi',
        required: true,
      },
    ],
    properties: [
      {
        displayName: 'Resource',
        name: 'resource',
        type: 'options',
        noDataExpression: true,
        options: [
          {
            name: 'Text-to-Speech (Sonic)',
            value: 'tts',
          },
          {
            name: 'Speech-to-Text (Ink)',
            value: 'stt',
          },
          {
            name: 'Audio Infill',
            value: 'infill',
          },
          {
            name: 'Voice',
            value: 'voice',
          },
        ],
        default: 'tts',
      },
      ...ttsOperations,
      ...ttsFields,
      ...sttOperations,
      ...sttFields,
      ...infillOperations,
      ...infillFields,
      ...voiceOperations,
      ...voiceFields,
    ],
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    return executeCartesiaNode(this);
  }
}
