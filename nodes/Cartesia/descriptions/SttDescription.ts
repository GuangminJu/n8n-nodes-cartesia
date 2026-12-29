import type { INodeProperties } from 'n8n-workflow';

import { DEFAULT_STT_MODEL } from '../../../src/protocol/SttRequest';

export const sttOperations: INodeProperties[] = [
  {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    noDataExpression: true,
    displayOptions: {
      show: {
        resource: ['stt'],
      },
    },
    options: [
      {
        name: 'Transcribe Audio',
        value: 'transcribe',
        description: 'Transcribe a binary audio file to text using Ink Speech-to-Text',
        action: 'Transcribe audio with Ink STT',
      },
    ],
    default: 'transcribe',
  },
];

export const sttFields: INodeProperties[] = [
  {
    displayName: 'Input Binary Property',
    name: 'binaryPropertyName',
    type: 'string',
    default: 'data',
    required: true,
    displayOptions: {
      show: {
        resource: ['stt'],
        operation: ['transcribe'],
      },
    },
    description: 'Name of the binary property containing the audio file to transcribe.',
  },
  {
    displayName: 'Model',
    name: 'model',
    type: 'string',
    default: DEFAULT_STT_MODEL,
    required: true,
    displayOptions: {
      show: {
        resource: ['stt'],
        operation: ['transcribe'],
      },
    },
    description: 'Batch STT model ID (ink-whisper family).',
  },
  {
    displayName: 'Additional Options',
    name: 'additionalOptions',
    type: 'collection',
    placeholder: 'Add Option',
    default: {},
    displayOptions: {
      show: {
        resource: ['stt'],
        operation: ['transcribe'],
      },
    },
    options: [
      {
        displayName: 'Language',
        name: 'language',
        type: 'string',
        default: '',
        placeholder: 'en',
        description: 'ISO-639-1 language code of the input audio.',
      },
      {
        displayName: 'Raw PCM Encoding',
        name: 'encoding',
        type: 'options',
        options: [
          { name: 'None (Auto-Detect Container)', value: '' },
          { name: 'PCM S16LE', value: 'pcm_s16le' },
          { name: 'PCM S32LE', value: 'pcm_s32le' },
          { name: 'PCM F16LE', value: 'pcm_f16le' },
          { name: 'PCM F32LE', value: 'pcm_f32le' },
          { name: 'PCM Mu-Law', value: 'pcm_mulaw' },
          { name: 'PCM A-Law', value: 'pcm_alaw' },
        ],
        default: '',
        description: 'Only required when uploading raw headerless PCM audio.',
      },
      {
        displayName: 'Raw PCM Sample Rate (Hz)',
        name: 'sampleRate',
        type: 'number',
        typeOptions: { minValue: 8000, maxValue: 48000 },
        default: 16000,
        description: 'Sample rate in Hz (8000-48000) when uploading raw PCM audio.',
      },
      {
        displayName: 'Word Timestamps',
        name: 'wordTimestamps',
        type: 'boolean',
        default: false,
        description: 'Whether to request word-level start and end timestamps.',
      },
    ],
  },
];
