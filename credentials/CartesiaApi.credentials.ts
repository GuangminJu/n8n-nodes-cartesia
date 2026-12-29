import type {
  IAuthenticateGeneric,
  ICredentialTestRequest,
  ICredentialType,
  INodeProperties,
} from 'n8n-workflow';

import { DEFAULT_CARTESIA_API_VERSION } from '../src/domain/ApiVersion';
import { DEFAULT_CARTESIA_BASE_URL } from '../src/domain/BaseUrl';

export class CartesiaApi implements ICredentialType {
  name = 'cartesiaApi';

  displayName = 'Cartesia API';

  documentationUrl = 'https://docs.cartesia.ai/get-started/authenticate-your-client-applications';

  properties: INodeProperties[] = [
    {
      displayName: 'API Key',
      name: 'apiKey',
      type: 'string',
      typeOptions: { password: true },
      default: '',
      required: true,
      description: 'Your Cartesia API key (sk_car_...). Create one at play.cartesia.ai/keys.',
    },
    {
      displayName: 'Authentication Header',
      name: 'authHeaderMode',
      type: 'options',
      options: [
        {
          name: 'Authorization: Bearer (Recommended)',
          value: 'authorization',
        },
        {
          name: 'X-API-Key',
          value: 'x-api-key',
        },
      ],
      default: 'authorization',
      description: 'Header used to send the Cartesia API key.',
    },
    {
      displayName: 'Cartesia-Version',
      name: 'apiVersion',
      type: 'string',
      default: DEFAULT_CARTESIA_API_VERSION,
      required: true,
      description: 'API date version sent in the Cartesia-Version header (YYYY-MM-DD).',
    },
    {
      displayName: 'Base URL',
      name: 'baseUrl',
      type: 'string',
      default: DEFAULT_CARTESIA_BASE_URL,
      required: true,
      description: 'Base URL for Cartesia REST API requests.',
    },
  ];

  authenticate: IAuthenticateGeneric = {
    type: 'generic',
    properties: {
      headers: {
        'Cartesia-Version': `={{$credentials.apiVersion || "${DEFAULT_CARTESIA_API_VERSION}"}}`,
        Authorization:
          '={{$credentials.authHeaderMode === "x-api-key" ? undefined : "Bearer " + $credentials.apiKey}}',
        'X-API-Key':
          '={{$credentials.authHeaderMode === "x-api-key" ? $credentials.apiKey : undefined}}',
      },
    },
  };

  test: ICredentialTestRequest = {
    request: {
      baseURL: `={{$credentials.baseUrl || "${DEFAULT_CARTESIA_BASE_URL}"}}`,
      url: '/whoami',
      method: 'GET',
    },
  };
}
