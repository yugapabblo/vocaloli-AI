#!/usr/bin/env python3
"""Batch-transcribe local audio with faster-whisper; no audio is uploaded."""
import json
import os
import sys


def main() -> int:
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print(json.dumps({"error": "Install scripts/requirements-benchmark.txt to enable local transcription."}))
        return 2

    try:
        jobs = json.load(sys.stdin)
        if not isinstance(jobs, list):
            raise ValueError("Expected a JSON array of transcription jobs on stdin.")

        model = WhisperModel(
            os.getenv("WHISPER_MODEL", "small"),
            device=os.getenv("WHISPER_DEVICE", "cpu"),
            compute_type=os.getenv("WHISPER_COMPUTE_TYPE", "int8"),
            download_root=os.getenv("WHISPER_MODEL_CACHE") or None,
        )

        results = []
        for job in jobs:
            language_code = job["language"]
            language = "en" if language_code == "en-IN" else "ta" if language_code == "ta-IN" else None
            if language is None:
                raise ValueError(f"Unsupported benchmark language: {language_code}")
            segments, info = model.transcribe(
                job["audioPath"],
                language=language,
                beam_size=5,
                vad_filter=True,
            )
            transcript = " ".join(segment.text.strip() for segment in segments).strip()
            results.append({
                "caseId": job["caseId"],
                "text": transcript,
                "detectedLanguage": info.language,
                "languageProbability": info.language_probability,
            })

        print(json.dumps({"results": results}, ensure_ascii=False))
        return 0
    except Exception as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
