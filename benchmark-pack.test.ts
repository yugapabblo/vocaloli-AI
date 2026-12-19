import { describe, expect, it } from "vitest";

import {
  BENCHMARK_PACK_FORMAT,
  validateBenchmarkAudioPack,
  type BenchmarkAudioPack,
} from "@/lib/benchmark-pack";
import { VOICE_BENCHMARK_CASES } from "@/lib/voice-benchmark";

function makePack(): BenchmarkAudioPack {
  return {
    format: BENCHMARK_PACK_FORMAT,
    createdAt: "2026-12-19T12:00:00.000Z",
    settingName: "baseline",
    settingValue: "default",
    samples: VOICE_BENCHMARK_CASES.map((item) => ({
      caseId: item.id,
      language: item.language,
      expectedText: item.text,
      audioBase64: "UklGRg==",
      mimeType: "audio/wav",
    })),
  };
}

describe("benchmark audio pack validation", () => {
  it("accepts a complete WAV pack covering Tamil and English", () => {
    expect(validateBenchmarkAudioPack(makePack()).samples).toHaveLength(VOICE_BENCHMARK_CASES.length);
  });

  it("rejects packs that omit benchmark cases", () => {
    const pack = makePack();
    pack.samples.pop();
    expect(() => validateBenchmarkAudioPack(pack)).toThrow("must contain all");
  });

  it("rejects duplicate and unknown case IDs", () => {
    const pack = makePack();
    pack.samples[1]!.caseId = pack.samples[0]!.caseId;
    expect(() => validateBenchmarkAudioPack(pack)).toThrow("unknown or duplicate");
  });

  it("rejects invalid base64 and wrong audio MIME types", () => {
    const pack = makePack();
    pack.samples[0]!.audioBase64 = "not base64!";
    expect(() => validateBenchmarkAudioPack(pack)).toThrow("invalid base64");

    const other = makePack();
    other.samples[0]!.mimeType = "audio/mpeg" as "audio/wav";
    expect(() => validateBenchmarkAudioPack(other)).toThrow("not a WAV");
  });

  it("rejects invalid setting names and timestamps", () => {
    const pack = makePack();
    pack.settingName = "provider-secret" as BenchmarkAudioPack["settingName"];
    expect(() => validateBenchmarkAudioPack(pack)).toThrow("unsupported setting name");

    const other = makePack();
    other.createdAt = "no-date";
    expect(() => validateBenchmarkAudioPack(other)).toThrow("valid creation timestamp");
  });
});
