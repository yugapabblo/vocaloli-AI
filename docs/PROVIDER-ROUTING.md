# Voice provider routing

The authenticated Sarvam server functions now resolve an engine route before creating a voice or generating speech. The router is based on the existing `VoiceProvider` capability contract and refuses to dispatch when the selected provider does not advertise the requested language and operation.

## Current route configuration

- `en-IN` -> `sarvam-instant` for cloning and synthesis.
- `ta-IN` -> `sarvam-instant` for cloning and synthesis.
- `en-US` -> `disabled`; there is no active provider registered for it.

Set `VOICE_PROVIDER_EN_IN` and `VOICE_PROVIDER_TA_IN` on the server to `sarvam-instant` (default) or `disabled` (fail closed). The router rejects any other provider ID for these two Indian-language routes. No professional provider is registered, and Sarvam's provider descriptor advertises only the `instant` clone mode with `professionalVoiceCloning: false`.

The fallback is capability-checked. It never sends a language to an engine that does not list that language. The current fallback is `disabled`, so a missing/unsupported route produces a clear error and no provider request.

This router selects metadata for the existing Sarvam server implementation; it does not add another provider adapter. Provider-specific operations remain in the authenticated server functions so the existing Supabase ownership check and API-key boundary are retained.
