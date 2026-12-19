# Local voice quality benchmark

The workflow has two separate phases:

1. **Generate benchmark packs from the authenticated Studio.** The browser calls the existing `generateSpeech` server function with the currently selected saved voice and each fixed benchmark prompt. Only benchmark text goes to Sarvam; reference audio is not uploaded by this benchmark feature. The generated WAVs are downloaded together as a JSON pack.
2. **Score those packs locally.** The Bun runner imports the JSON packs, transcribes the WAVs with local faster-whisper, calculates WER/CER and audio metrics, and optionally compares speaker embeddings with local SpeechBrain ECAPA-TDNN. The runner makes no network calls. Model weights may be downloaded separately on the first local setup.

Professional voice cloning remains disabled. The benchmark only evaluates the existing authenticated instant speech-generation path.

## 1. Generate packs from Studio

1. Sign in to Vocal Oli AI.
2. Select the saved voice to evaluate and complete its identity review.
3. Open the **Quality benchmark** panel in Speech Generation.
4. Select the single setting you are varying. Adjust only that corresponding control in the Studio, then generate the pack.
5. Repeat for each value of that setting. Do not change other controls between variants.
6. Put the downloaded JSON files in `benchmark-packs/` (create the folder if necessary).

The exporter creates all 13 current benchmark samples across `en-IN` and `ta-IN`, including the longer multi-chunk cases. It uses the same saved voice ID across requests and preserves language, pace and QC/normalization choices for each sample. For `delivery_style`, the selected script-rewrite function creates the exact expected-text value included in the pack.

Available dimensions:

- `pace`: the current Studio speaking-pace slider value.
- `clone_style`: choose the label that matches the style used when the selected voice profile was created. This only labels the existing profile; it does not alter or retrain it. Use a different saved profile for each style.
- `delivery_style`: rewrites the fixed prompts with the selected delivery style before synthesis; expected rewritten text is included in the pack.
- `enable_qc`: varies Sarvam's output QC boolean; text normalization remains enabled.
- `text_normalization`: varies Sarvam's text-normalization boolean; QC remains enabled.
- `postprocess`: selects exactly one of Studio Master, RMS level normalization, 12 ms crossfade, or original output. Multiple processing controls cannot be combined in this experiment.
- `baseline`: pace 1.0, QC enabled, text normalization enabled, and no post-processing.

The exporter sends text to the existing speech service and receives WAV audio. It does not send recordings or generated WAVs to any provider. Generation may consume Sarvam API credits.

## 2. Install local analysis tools

The TypeScript runner uses Bun and the repository's lockfile. Install optional Python tools:

```bash
python3 -m venv .venv-benchmark
source .venv-benchmark/bin/activate
python -m pip install -r scripts/requirements-benchmark.txt
```

The first run may download the selected Whisper and SpeechBrain model weights to local caches. Model weights are downloaded; audio files remain on the computer. On a machine without access to the model registry, pre-populate the cache and point `WHISPER_MODEL_CACHE` / `SPEAKER_MODEL_CACHE` at it.

## 3. Run the benchmark

Score all exported packs:

```bash
bun run benchmark --manifest-dir=./benchmark-packs
```

Or score a single pack:

```bash
bun run benchmark --manifest=./benchmark-packs/vocal-oli-benchmark-baseline-default.json
```

The runner imports the WAVs and expected text into the ignored `benchmark-audio/` working directory, runs local transcription and scoring, then writes `reports/benchmarks/<run-id>/results.json` and prints per-case, per-language and comparison tables.

For pre-existing WAV directory layouts, the legacy mode remains available:

```bash
bun run benchmark --audio-dir=./benchmark-audio
```

## 4. Optional speaker similarity

Set `BENCHMARK_REFERENCE_AUDIO` in `.env` to a **local** WAV from the same adult speaker as the generated outputs. The helper computes cosine similarity between ECAPA-TDNN embeddings. If the variable is empty, similarity is `null`; the runner does not invent a score. ECAPA is trained primarily on VoxCeleb and is not calibrated specifically for Tamil or Indian English, so use the score as a relative signal, not a probability or proof of identity.

## 5. Metrics and interpretation

- WER is word edit distance divided by the number of reference words.
- CER is Unicode code-point edit distance divided by the number of reference code points after NFC normalization and whitespace removal.
- Local Whisper transcription is separate from Sarvam QC; no transcription audio is uploaded.
- WER/CER measure transcript agreement, not speaker identity, naturalness, emotion or prosody.
- Signal metrics describe RMS, peak, clipping and silence. RMS is not LUFS.
- Mean WER selects the best intelligibility setting per language; mean CER breaks ties. This does not declare an overall subjective winner.
- The blinded listening test at `/listening-test` should be used to compare naturalness and artifacts.

Do not claim a model-quality improvement or keep post-processing enabled solely from an unrun benchmark. The exported variants must use identical prompts and differ in only the named setting.
