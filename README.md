# n8n-nodes-cartesia

Community [n8n](https://n8n.io) node for the [Cartesia](https://cartesia.ai) Voice AI REST API (`Cartesia-Version: 2026-08-14`) — Sonic Text-to-Speech, Ink Speech-to-Text, Audio Infill, and Voices — built in strict TypeScript with zero external runtime dependencies and `usableAsTool: true` for n8n AI Agent workflows.

Because it ships with no external runtime dependencies (only `peerDependencies: { "n8n-workflow": "*" }` and native Node `fetch`, `FormData`, `Blob`, `AbortController`), it meets n8n Cloud's dependency requirement for verified community nodes.

## Operations

| Resource | Operation | Cartesia `2026-08-14` Endpoint | Notes |
| --- | --- | --- | --- |
| **Text-to-Speech (Sonic)** | Generate Audio (Bytes) | `POST /tts/bytes` | `sonic-3.6`, `sonic-3.5`, `sonic-3`, `sonic-latest`; WAV/MP3/Raw PCM binary output; `generation_config` (`speed`, `volume`, `emotion`), `language` or `locale`, `accent`, `normalization`, `pronunciation_dict_id`, `save` (`Cartesia-File-ID`) |
| **Speech-to-Text (Ink)** | Transcribe Audio | `POST /stt` | Multipart binary audio upload (`ink-whisper`); optional `language`, word-level timestamps (`timestamp_granularities[]=word`), and raw PCM `encoding` + `sample_rate` (`8000`–`48000` Hz) |
| **Audio Infill** | Generate Infill Audio | `POST /infill/bytes` | Multipart `left_audio` and/or `right_audio` binary clips (`sonic-3`, `sonic-3-2026-01-12`) returning WAV/MP3/Raw PCM binary audio |
| **Voice** | List | `GET /voices` | Cursor pagination (`starting_after`, `ending_before`), `limit` (`1`–`100`), `language`, `gender`, `is_owner`, `q`, `includePreviewUrl`, `includeArchived` |
| **Voice** | Get | `GET /voices/{id}` | Optional `includePreviewUrl` expansion |
| **Voice** | Clone | `POST /voices/clone` | Multipart binary clip upload (max 16 MB), `name`, `language`, optional `accent`, `access`, `description`, `tagline` (max 32 chars) |
| **Voice** | Localize | `POST /voices/localize` | Create a localized voice from an existing voice ID + target catalog `accent` |
| **Voice** | Update | `PATCH /voices/{id}` | Update `name`, `description`, `gender` (or clear), `accent`, `access` |
| **Voice** | Delete | `DELETE /voices/{id}` | Delete a voice by ID |

Supports binary audio I/O via n8n binary properties, multi-item execution, `continueOnFail`, Cartesia JSON/text error parsing, and strict boundary validation before requests leave n8n (such as mutually exclusive `language`/`locale`, `speed`/`volume` bounds, and 16 MB voice clone limit).

## Credentials (`CartesiaApi`)

- **API Key**: Cartesia API key (`sk_car_...`), password-masked in n8n.
- **Authentication Header**: `Authorization: Bearer` (default) or `X-API-Key`.
- **Cartesia-Version**: Defaults to `2026-08-14` (`YYYY-MM-DD`).
- **Base URL**: Defaults to `https://api.cartesia.ai`.

The credential test calls `GET /whoami`.

## Secret Handling

`ApiKey` stores the key in an ECMAScript private `#value` field with no raw getter, returns `[REDACTED]` across `toString()`, `toJSON()`, `valueOf()`, and `util.inspect`, applies auth headers directly onto `Headers`, and scrubs exact, URL-encoded, `Bearer`, and `sk_car_*` occurrences from errors and `continueOnFail` item payloads.

## Example Workflow

`examples/cartesia-voice-ai-workflow.json` is an importable n8n Voice AI workflow that lists English voices, synthesizes speech with Sonic 3.6, transcribes it with Ink Whisper (word timestamps enabled), extends the clip via Audio Infill, and localizes a voice to a Parisian accent.

## Build & Test

Requires Node.js `>=20.15.0`.

```bash
npm install
npm run typecheck
npm run build
npm test
```

`npm test` builds the package and runs 25 `node:test` specs across 4 suites against a local mock Cartesia HTTP server (covering all `2026-08-14` operations, binary multipart/audio handling, boundary validation, secret redaction, and example workflow validation).

## Local Install in Self-Hosted n8n

```bash
npm run build
npm pack
# Install the generated tarball into your n8n custom nodes directory (e.g. ~/.n8n/custom)
```

## License

MIT
