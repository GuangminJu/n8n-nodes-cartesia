import type { INodeProperties } from 'n8n-workflow';

import { DEFAULT_INFILL_MODEL } from '../../../src/protocol/InfillRequest';

export const infillOperations: INodeProperties[] = [
  {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    noDataExpression: true,
    displayOptions: {
      show: {
        resource: ['infill'],
      },
    },
    options: [
      {
        name: 'Generate Infill Audio',
        value: 'generate',
        description: 'Generate seamless bridge audio connecting left and/or right binary audio clips',
        action: 'Generate audio infill between audio clips',
      },
    ],
    default: 'generate',
  },
];

export const infillFields: INodeProperties[] = [
  {
    displayName: 'Model',
    name: 'modelId',
    type: 'options',
    displayOptions: {
      show: {
        resource: ['infill'],
        operation: ['generate'],
      },
    },
    options: [
      { name: 'Sonic 3', value: 'sonic-3' },
      { name: 'Sonic 3 (2026-01-12)', value: 'sonic-3-2026-01-12' },
    ],
    default: DEFAULT_INFILL_MODEL,
    description: 'Infill model ID.',
  },
  {
    displayName: 'Voice ID',
    name: 'voiceId',
    type: 'string',
    required: true,
    default: '',
    displayOptions: {
      show: {
        resource: ['infill'],
        operation: ['generate'],
      },
    },
    description: 'Cartesia voice ID used to generate the infill audio.',
  },
  {
    displayName: 'Transcript',
    name: 'transcript',
    type: 'string',
    typeOptions: { rows: 3 },
    required: true,
    default: '',
    displayOptions: {
      show: {
        resource: ['infill'],
        operation: ['generate'],
      },
    },
    description: 'Text to synthesize between the left and right audio clips.',
  },
  {
    displayName: 'Language',
    name: 'language',
    type: 'string',
    default: 'en',
    required: true,
    displayOptions: {
      show: {
        resource: ['infill'],
        operation: ['generate'],
      },
    },
    description: 'ISO-639-1 language code of the infill transcript.',
  },
  {
    displayName: 'Left Audio Binary Property',
    name: 'leftBinaryPropertyName',
    type: 'string',
    default: 'left_audio',
    displayOptions: {
      show: {
        resource: ['infill'],
        operation: ['generate'],
      },
    },
    description: 'Binary property for audio before the infill segment (leave empty if unused; at least one of left or right is required).',
  },
  {
    displayName: 'Right Audio Binary Property',
    name: 'rightBinaryPropertyName',
    type: 'string',
    default: '',
    displayOptions: {
      show: {
        resource: ['infill'],
        operation: ['generate'],
      },
    },
    description: 'Binary property for audio after the infill segment (leave empty if unused; at least one of left or right is required).',
  },
  {
    displayName: 'Output Container',
    name: 'container',
    type: 'options',
    displayOptions: {
      show: {
        resource: ['infill'],
        operation: ['generate'],
      },
    },
    options: [
      { name: 'WAV', value: 'wav' },
      { name: 'MP3', value: 'mp3' },
      { name: 'Raw PCM', value: 'raw' },
    ],
    default: 'wav',
  },
  {
    displayName: 'Sample Rate (Hz)',
    name: 'sampleRate',
    type: 'options',
    displayOptions: {
      show: {
        resource: ['infill'],
        operation: ['generate'],
      },
    },
    options: [
      { name: '8000 Hz', value: 8000 },
      { name: '16000 Hz', value: 16000 },
      { name: '22050 Hz', value: 22050 },
      { name: '24000 Hz', value: 24000 },
      { name: '44100 Hz', value: 44100 },
      { name: '48000 Hz', value: 48000 },
    ],
    default: 44100,
  },
  {
    displayName: 'PCM Encoding',
    name: 'encoding',
    type: 'options',
    displayOptions: {
      show: {
        resource: ['infill'],
        operation: ['generate'],
        container: ['wav', 'raw'],
      },
    },
    options: [
      { name: 'PCM S16LE', value: 'pcm_s16le' },
      { name: 'PCM F32LE', value: 'pcm_f32le' },
      { name: 'PCM Mu-Law', value: 'pcm_mulaw' },
      { name: 'PCM A-Law', value: 'pcm_alaw' },
    ],
    default: 'pcm_s16le',
  },
  {
    displayName: 'MP3 Bit Rate',
    name: 'bitRate',
    type: 'options',
    displayOptions: {
      show: {
        resource: ['infill'],
        operation: ['generate'],
        container: ['mp3'],
      },
    },
    options: [
      { name: '32 kbps', value: 32000 },
      { name: '64 kbps', value: 64000 },
      { name: '96 kbps', value: 96000 },
      { name: '128 kbps', value: 128000 },
      { name: '192 kbps', value: 192000 },
    ],
    default: 128000,
  },
  {
    displayName: 'Output Binary Property',
    name: 'outputBinaryPropertyName',
    type: 'string',
    default: 'data',
    required: true,
    displayOptions: {
      show: {
        resource: ['infill'],
        operation: ['generate'],
      },
    },
    description: 'Name of the binary property on the output item to store generated infill audio.',
  },
];
