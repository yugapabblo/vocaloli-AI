# Professional voice cloning: future activation checklist

## Current state

The repository contains a provider-neutral voice engine contract and an offline dataset preflight helper. No Inworld API adapter is connected, no provider credentials are present, and no audio is sent to Inworld.

The default voice provider remains disabled. Keep it that way until the account operator is eligible under the provider's current terms and has personally accepted them.

## Provider currently evaluated

Inworld Professional Voice Cloning (PVC) is the current technical candidate for English-first testing.

Official references (recheck before activation because APIs and terms can change):

- Terms of Service: https://inworld.ai/terms
- PVC overview / creation: https://docs.inworld.ai/api-reference/pvcAPI/pvcvoiceservice/create-pvc-voice
- Upload samples: https://docs.inworld.ai/api-reference/pvcAPI/pvcvoiceservice/upload-pvc-voice-samples
- Runtime upload limits: https://docs.inworld.ai/api-reference/pvcAPI/pvcvoiceservice/resolve-pvc-upload-limits
- Check samples: https://docs.inworld.ai/api-reference/pvcAPI/pvcvoiceservice/check-pvc-voice-samples
- Train: https://docs.inworld.ai/api-reference/pvcAPI/pvcvoiceservice/train-pvc-voice
- Training state: https://docs.inworld.ai/api-reference/pvcAPI/pvcvoiceservice/get-pvc-voice
- Synthesis: https://docs.inworld.ai/api-reference/ttsAPI/texttospeech/synthesize-speech

## Published requirements to account for

- The current Inworld Terms of Service say the account holder must be at least 18 and able to form a binding contract.
- PVC requires at least 600 seconds (10 minutes) of training audio.
- The API's upload endpoint currently documents a maximum of 50 samples and 1 GB total sample storage per voice; read exact file and slot limits from the runtime limits endpoint instead of hard-coding them.
- Supported training languages must be read from the runtime upload-limits response. Inworld's current product page says English PVC is fully supported and other languages are experimental. Do not assume that en-IN is supported simply because en-US works.
- The provider flow is: create draft -> upload sample files -> check samples -> train -> poll until READY/FAILED -> use the returned custom voice ID for synthesis.
- Poll training state at the interval specified by the current documentation; do not run tight retry loops.
- The provider asks the customer to confirm that they own or are authorized to use the submitted voice.

## Work still required before a production connection

1. Recheck current terms and the provider's account eligibility from the account operator's own account.
2. Verify that English (and specifically the desired locale, such as en-IN) appears in the live PVC supported-language list.
3. Implement a server-only Inworld adapter against the current API schemas. Do not expose the API key to browser code.
4. Add durable draft/sample/training records and ownership checks in Supabase with appropriate row-level security.
5. Add a consent record flow that records the voice owner's permission and supports revocation/deletion.
6. Connect the adapter to Studio only after the server-side feature gate has passed.
7. Test on authorized adult voice recordings, run the full automated test suite, deploy to a staging environment, and verify sample upload, training state, synthesis, deletion and failure recovery.
8. Recheck API terms, pricing, model availability and data retention before production launch.

## Important boundaries

- Do not store provider API keys in Vite-exposed variables or in the browser.
- Do not upload voice recordings while the provider is disabled.
- Do not treat an app checkbox as proof of consent. The application must retain an appropriate consent record.
- Do not label the voice as an ElevenLabs-equivalent until blinded human listening and repeatable similarity tests support that claim.
- Do not assume an older version of this document overrides the provider's current terms or API documentation.
