#!/usr/bin/env python3
"""Batch local ECAPA-TDNN cosine similarities; no audio is uploaded."""
import json
import os
import sys


def main() -> int:
    try:
        import torch
        import torchaudio
        import torch.nn.functional as functional
        from speechbrain.inference.speaker import EncoderClassifier
    except ImportError:
        print(json.dumps({"error": "Install scripts/requirements-benchmark.txt to enable local speaker similarity."}))
        return 2

    try:
        request = json.load(sys.stdin)
        reference_path = request["referenceAudioPath"]
        generated_paths = request["generatedAudioPaths"]
        if not isinstance(generated_paths, list):
            raise ValueError("generatedAudioPaths must be an array.")

        classifier = EncoderClassifier.from_hparams(
            source=os.getenv("SPEAKER_EMBEDDING_MODEL", "speechbrain/spkrec-ecapa-voxceleb"),
            savedir=os.getenv("SPEAKER_MODEL_CACHE") or None,
            run_opts={"device": os.getenv("SPEAKER_DEVICE", "cpu")},
        )

        def embedding(file_path: str):
            signal, sample_rate = torchaudio.load(file_path)
            if signal.shape[0] > 1:
                signal = signal.mean(dim=0, keepdim=True)
            if sample_rate != 16000:
                signal = torchaudio.functional.resample(signal, sample_rate, 16000)
            with torch.no_grad():
                return functional.normalize(
                    classifier.encode_batch(signal).squeeze().detach().cpu(), dim=0,
                )

        reference_embedding = embedding(reference_path)
        results = []
        for generated_path in generated_paths:
            generated_embedding = embedding(generated_path)
            score = float(torch.dot(reference_embedding, generated_embedding).item())
            results.append({"audioPath": generated_path, "cosineSimilarity": score})

        print(json.dumps({"results": results}))
        return 0
    except Exception as error:
        print(json.dumps({"error": str(error)}, ensure_ascii=False))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
