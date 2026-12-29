export { CartesiaApi } from './credentials/CartesiaApi.credentials';
export { Cartesia } from './nodes/Cartesia/Cartesia.node';
export { executeCartesiaNode } from './nodes/Cartesia/CartesiaExecutor';
export { ApiKey, redactKnownSecretPatterns, type AuthHeaderMode } from './src/domain/ApiKey';
export { ApiVersion, DEFAULT_CARTESIA_API_VERSION } from './src/domain/ApiVersion';
export {
  fileExtensionForOutputFormat,
  mimeTypeForOutputFormat,
  parseAudioClip,
  parseOutputFormat,
  type AudioClip,
  type OutputFormat,
} from './src/domain/AudioFormat';
export {
  DEFAULT_TIMEOUT_MS,
  parseCartesiaConfig,
  type CartesiaConfig,
  type RawCartesiaConfig,
} from './src/domain/AuthConfig';
export { BaseUrl, DEFAULT_CARTESIA_BASE_URL } from './src/domain/BaseUrl';
export {
  formatErrorSummary,
  parseHttpErrorBody,
  redactText,
  toRedactedErrorPayload,
  type CartesiaErrorOutcome,
  type CartesiaHttpErrorDetails,
} from './src/domain/CartesiaError';
export { err, ok, type Result } from './src/domain/Result';
export { buildInfillBytesRequest, DEFAULT_INFILL_MODEL } from './src/protocol/InfillRequest';
export { type BinaryResponsePayload, type RequestSpec } from './src/protocol/RequestSpec';
export { buildSttTranscribeRequest, DEFAULT_STT_MODEL } from './src/protocol/SttRequest';
export { buildTtsBytesRequest, DEFAULT_TTS_MODEL } from './src/protocol/TtsRequest';
export {
  buildCloneVoiceRequest,
  buildDeleteVoiceRequest,
  buildGetVoiceRequest,
  buildListVoicesRequest,
  buildLocalizeVoiceRequest,
  buildUpdateVoiceRequest,
  buildWhoamiRequest,
} from './src/protocol/VoiceRequest';
export { CartesiaClient } from './src/transport/CartesiaClient';
