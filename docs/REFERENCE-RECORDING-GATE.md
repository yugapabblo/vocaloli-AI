# Reference recording preflight

The Studio performs this analysis locally in the browser before the existing voice-create action can be unlocked. The quality gate does not upload, transcribe, or otherwise transmit the reference audio. Sarvam's server-side validation remains authoritative.

## Provider guidance checked

Sarvam's current voice-cloning FAQ says reference clips must be at least 5 seconds, recommends 10–15 seconds of clean single-speaker audio, accepts up to 50 MB at voice creation, trims leading silence, and processes at most the first 60 seconds. It recommends roughly -23 to -18 dBFS RMS with peaks at or below -3 dBFS, while noting that voice creation can automatically raise or lower usable recordings.

Official sources:

- https://docs.sarvam.ai/api/api-guides-tutorials/voice-cloning/faq
- https://docs.sarvam.ai/api/api-guides-tutorials/voice-cloning/how-to/prepare-reference-audio
- https://docs.sarvam.ai/api-reference/voice-cloning/create-voice

## Local gate thresholds

All values are centralized in `REFERENCE_AUDIO_GATE_CONFIG` in `src/lib/reference-audio-quality.ts`.

| Check | Threshold | Reason |
|---|---:|---|
| Total duration | 10–60 s | 10 s is the lower end of the provider's recommended 10–15 s window; 60 s is the documented processing cap. |
| Estimated active speech | at least 7.5 s | Prevents a nominally long file from passing when much of it is quiet or empty. |
| Active speech ratio | at least 55% | Rejects clips dominated by silence or low-level sound. |
| Longest continuous quiet segment | at most 1.2 s | Rejects long leading, middle or trailing gaps. |
| Approximate noise floor | no higher than -38 dBFS | A conservative local energy heuristic for obvious room noise; it is not a neural noise classifier. |
| Clipped samples | at most 0.1% | Rejects materially clipped source recordings. |
| Peak level | warn above -3 dBFS | Matches the provider's recommended headroom; it is a warning because the provider documents automatic level adjustment. |

Speech activity and noise floor are estimates derived from 20 ms energy frames and a low-percentile floor. They are not a VAD model. A clean-sounding recording can still be rejected by an energy heuristic; listen to the sample and re-record where appropriate. Conversely, an energy pass does not prove that the audio contains one speaker or intelligible speech.

The gate intentionally uses a stricter 10-second local minimum even though the provider accepts 5 seconds. The UI keeps the existing 15-second recording cap, so a clean recording from the recorder can meet the gate. Uploaded files may be longer, but the preflight rejects files over 60 seconds to avoid silent truncation.
