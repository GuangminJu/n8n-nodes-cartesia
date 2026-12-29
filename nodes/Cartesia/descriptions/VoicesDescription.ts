import type { INodeProperties } from 'n8n-workflow';

export const voiceOperations: INodeProperties[] = [
  {
    displayName: 'Operation',
    name: 'operation',
    type: 'options',
    noDataExpression: true,
    displayOptions: {
      show: {
        resource: ['voice'],
      },
    },
    options: [
      {
        name: 'List',
        value: 'list',
        description: 'List available Cartesia voices with pagination and filtering',
        action: 'List voices',
      },
      {
        name: 'Get',
        value: 'get',
        description: 'Retrieve metadata for a single voice by ID',
        action: 'Get a voice',
      },
      {
        name: 'Clone',
        value: 'clone',
        description: 'Clone a voice from a binary audio clip (max 16 MB)',
        action: 'Clone a voice from audio',
      },
      {
        name: 'Localize',
        value: 'localize',
        description: 'Create a new voice localized to a target accent from an existing voice',
        action: 'Localize a voice',
      },
      {
        name: 'Update',
        value: 'update',
        description: 'Update name, description, gender, accent, or access of a voice',
        action: 'Update a voice',
      },
      {
        name: 'Delete',
        value: 'delete',
        description: 'Delete a voice by ID',
        action: 'Delete a voice',
      },
    ],
    default: 'list',
  },
];

export const voiceFields: INodeProperties[] = [
  {
    displayName: 'Voice ID',
    name: 'voiceId',
    type: 'string',
    required: true,
    default: '',
    displayOptions: {
      show: {
        resource: ['voice'],
        operation: ['get', 'localize', 'update', 'delete'],
      },
    },
    description: 'Cartesia voice ID.',
  },
  {
    displayName: 'Filters & Pagination',
    name: 'filters',
    type: 'collection',
    placeholder: 'Add Filter',
    default: {},
    displayOptions: {
      show: {
        resource: ['voice'],
        operation: ['list'],
      },
    },
    options: [
      {
        displayName: 'Ending Before Cursor',
        name: 'endingBefore',
        type: 'string',
        default: '',
      },
      {
        displayName: 'Gender',
        name: 'gender',
        type: 'options',
        options: [
          { name: 'Any', value: '' },
          { name: 'Masculine', value: 'masculine' },
          { name: 'Feminine', value: 'feminine' },
          { name: 'Gender Neutral', value: 'gender_neutral' },
        ],
        default: '',
      },
      {
        displayName: 'Include Archived',
        name: 'includeArchived',
        type: 'boolean',
        default: false,
      },
      {
        displayName: 'Include Preview File URL',
        name: 'includePreviewUrl',
        type: 'boolean',
        default: false,
      },
      {
        displayName: 'Language / Locale',
        name: 'language',
        type: 'string',
        default: '',
        placeholder: 'en',
      },
      {
        displayName: 'Limit (1-100)',
        name: 'limit',
        type: 'number',
        typeOptions: { minValue: 1, maxValue: 100 },
        default: 20,
      },
      {
        displayName: 'Owned by Organization Only',
        name: 'isOwner',
        type: 'boolean',
        default: false,
      },
      {
        displayName: 'Search Query',
        name: 'q',
        type: 'string',
        default: '',
      },
      {
        displayName: 'Starting After Cursor',
        name: 'startingAfter',
        type: 'string',
        default: '',
      },
    ],
  },
  {
    displayName: 'Include Preview File URL',
    name: 'includePreviewUrl',
    type: 'boolean',
    default: false,
    displayOptions: {
      show: {
        resource: ['voice'],
        operation: ['get'],
      },
    },
    description: 'Whether to expand preview_file_url in the voice response.',
  },
  {
    displayName: 'Clip Binary Property',
    name: 'binaryPropertyName',
    type: 'string',
    default: 'data',
    required: true,
    displayOptions: {
      show: {
        resource: ['voice'],
        operation: ['clone'],
      },
    },
    description: 'Binary property holding the source audio clip (max 16 MB).',
  },
  {
    displayName: 'Name',
    name: 'name',
    type: 'string',
    required: true,
    default: '',
    displayOptions: {
      show: {
        resource: ['voice'],
        operation: ['clone', 'localize'],
      },
    },
    description: 'Display name for the newly created voice.',
  },
  {
    displayName: 'Language',
    name: 'language',
    type: 'string',
    required: true,
    default: 'en',
    displayOptions: {
      show: {
        resource: ['voice'],
        operation: ['clone'],
      },
    },
    description: 'ISO-639-1 language code of the source audio clip.',
  },
  {
    displayName: 'Target Accent ID',
    name: 'accent',
    type: 'string',
    required: true,
    default: '',
    placeholder: 'parisian',
    displayOptions: {
      show: {
        resource: ['voice'],
        operation: ['localize'],
      },
    },
    description: 'Catalog accent ID from GET /accents with is_localizable=true.',
  },
  {
    displayName: 'Additional Options',
    name: 'additionalOptions',
    type: 'collection',
    placeholder: 'Add Option',
    default: {},
    displayOptions: {
      show: {
        resource: ['voice'],
        operation: ['clone', 'localize'],
      },
    },
    options: [
      {
        displayName: 'Accent ID',
        name: 'accent',
        type: 'string',
        default: '',
        description: 'Optional catalog accent ID (used for Clone Voice).',
      },
      {
        displayName: 'Access',
        name: 'access',
        type: 'options',
        options: [
          { name: 'Private', value: 'private' },
          { name: 'Public', value: 'public' },
        ],
        default: 'private',
      },
      {
        displayName: 'Description',
        name: 'description',
        type: 'string',
        default: '',
      },
      {
        displayName: 'Tagline (Max 32 Chars)',
        name: 'tagline',
        type: 'string',
        default: '',
      },
    ],
  },
  {
    displayName: 'Update Fields',
    name: 'updateFields',
    type: 'collection',
    placeholder: 'Add Field',
    default: {},
    displayOptions: {
      show: {
        resource: ['voice'],
        operation: ['update'],
      },
    },
    options: [
      {
        displayName: 'Accent ID',
        name: 'accent',
        type: 'string',
        default: '',
      },
      {
        displayName: 'Access',
        name: 'access',
        type: 'options',
        options: [
          { name: 'Private', value: 'private' },
          { name: 'Public', value: 'public' },
        ],
        default: 'private',
      },
      {
        displayName: 'Description',
        name: 'description',
        type: 'string',
        default: '',
      },
      {
        displayName: 'Gender',
        name: 'gender',
        type: 'options',
        options: [
          { name: 'Masculine', value: 'masculine' },
          { name: 'Feminine', value: 'feminine' },
          { name: 'Gender Neutral', value: 'gender_neutral' },
          { name: 'Clear (Reset to Default)', value: 'clear' },
        ],
        default: 'masculine',
      },
      {
        displayName: 'Name',
        name: 'name',
        type: 'string',
        default: '',
      },
    ],
  },
];
