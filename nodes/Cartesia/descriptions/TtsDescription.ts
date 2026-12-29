import type { INodeProperties } from 'n8n-workflow';

import { DEFAULT_TTS_MODEL } from '../../../src/protocol/TtsRequest';

export const ttsOperations: INodeProperties[] = [
  {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    noDataExpression: true,
    displayOptions: {
      show: {
        resource: ['tts'],
      },
    },
    options: [
      {
        name: 'Generate Audio (Bytes)',
        value: 'generate',
        description: 'Synthesize speech from a transcript using Sonic TTS and return binary audio',
        action: 'Generate speech audio with Sonic TTS',
      },
    ],
    default: 'generate',
  },
];

export const ttsFields: INodeProperties[] = [
  {
    displayName: 'Model',
    name: 'modelId',
    type: 'options',
    displayOptions: {
      show: {
        resource: ['tts'],
        operation: ['generate'],
      },
    },
    options: [
      { name: 'Sonic 3.6 (Latest)', value: 'sonic-3.6' },
      { name: 'Sonic 3.5', value: 'sonic-3.5' },
      { name: 'Sonic 3', value: 'sonic-3' },
      { name: 'Sonic Latest Alias', value: 'sonic-latest' },
    ],
    default: DEFAULT_TTS_MODEL,
    description: 'Cartesia Sonic TTS model ID.',
  },
  {
    displayName: 'Voice ID',
    name: 'voiceId',
    type: 'string',
    required: true,
    default: '',
    placeholder: 'db6b0ed5-d5d3-463d-ae85-518a07d3c2b4',
    displayOptions: {
      show: {
        resource: ['tts'],
        operation: ['generate'],
      },
    },
    description: 'Cartesia voice ID to speak the transcript.',
  },
  {
    displayName: 'Transcript',
    name: 'transcript',
    type: 'string',
    typeOptions: { rows: 4 },
    required: true,
    default: '',
    displayOptions: {
      show: {
        resource: ['tts'],
        operation: ['generate'],
      },
    },
    description: 'Text transcript to synthesize into speech.',
  },
  {
    displayName: 'Output Container',
    name: 'container',
    type: 'options',
    displayOptions: {
      show: {
        resource: ['tts'],
        operation: ['generate'],
      },
    },
    options: [
      { name: 'WAV', value: 'wav' },
      { name: 'MP3', value: 'mp3' },
      { name: 'Raw PCM', value: 'raw' },
    ],
    default: 'wav',
    description: 'Audio container format returned by Cartesia.',
  },
  {
    displayName: 'Sample Rate (Hz)',
    name: 'sampleRate',
    type: 'options',
    displayOptions: {
      show: {
        resource: ['tts'],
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
    description: 'Audio sample rate in Hz.',
  },
  {
    displayName: 'PCM Encoding',
    name: 'encoding',
    type: 'options',
    displayOptions: {
      show: {
        resource: ['tts'],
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
    description: 'PCM sample encoding for WAV or raw output.',
  },
  {
    displayName: 'MP3 Bit Rate',
    name: 'bitRate',
    type: 'options',
    displayOptions: {
      show: {
        resource: ['tts'],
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
    description: 'Target MP3 bit rate in bits per second.',
  },
  {
    displayName: 'Output Binary Property',
    name: 'binaryPropertyName',
    type: 'string',
    default: 'data',
    required: true,
    displayOptions: {
      show: {
        resource: ['tts'],
        operation: ['generate'],
      },
    },
    description: 'Name of the binary property on the output item to store generated audio.',
  },
  {
    displayName: 'Additional Options',
    name: 'additionalOptions',
    type: 'collection',
    placeholder: 'Add Option',
    default: {},
    displayOptions: {
      show: {
        resource: ['tts'],
        operation: ['generate'],
      },
    },
    options: [
      {
        displayName: 'Accent',
        name: 'accent',
        type: 'string',
        default: '',
        description: 'Optional accent ID supported by the multilingual voice (for example parisian).',
      },
      {
        displayName: 'Emotion',
        name: 'emotion',
        type: 'string',
        default: '',
        placeholder: 'neutral',
        description: 'Optional Sonic 3+ emotion guide (for example neutral, calm, content, excited).',
      },
      {
        displayName: 'File Name',
        name: 'fileName',
        type: 'string',
        default: '',
        placeholder: 'cartesia-tts.wav',
        description: 'Custom filename for the output binary audio file.',
      },
      {
        displayName: 'Language',
        name: 'language',
        type: 'string',
        default: '',
        placeholder: 'en',
        description: 'ISO-639-1 language code (mutually exclusive with Locale).',
      },
      {
        displayName: 'Locale',
        name: 'locale',
        type: 'string',
        default: '',
        placeholder: 'en-GB',
        description: 'BCP-47 locale tag (mutually exclusive with Language).',
      },
      {
        displayName: 'Normalization',
        name: 'normalization',
        type: 'string',
        default: '',
        placeholder: 'auto',
        description: 'Text normalization mode: auto, off, or a locale code.',
      },
      {
        displayName: 'Pronunciation Dictionary ID',
        name: 'pronunciationDictId',
        type: 'string',
        default: '',
        description: 'Optional pronunciation dictionary ID for Sonic 3+ models.',
      },
      {
        displayName: 'Save Audio on Cartesia',
        name: 'save',
        type: 'boolean',
        default: false,
        description: 'Whether to save the generated audio file on Cartesia and return Cartesia-File-ID.',
      },
      {
        displayName: 'Speed (0.6 - 1.5)',
        name: 'speed',
        type: 'number',
        typeOptions: { minValue: 0.6, maxValue: 1.5, numberStepSize: 0.05 },
        default: 1,
        description: 'Speech speed multiplier for Sonic 3+ models.',
      },
      {
        displayName: 'Volume (0.5 - 2.0)',
        name: 'volume',
        type: 'number',
        typeOptions: { minValue: 0.5, maxValue: 2, numberStepSize: 0.05 },
        default: 1,
        description: 'Speech volume multiplier for Sonic 3+ models.',
      },
    ],
  },
];
