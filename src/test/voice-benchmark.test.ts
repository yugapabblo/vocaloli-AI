import { describe, expect, it } from "vitest";

import {
  calculateVoiceQualityScore,
  VOICE_BENCHMARK_CASES,
  VOICE_QUALITY_DIMENSIONS,
} from "@/lib/voice-benchmark";

describe("voice quality benchmark", () => {
  it("includes Tamil and English test material", () => {
    expect(VOICE_BENCHMARK_CASES.some((item) => item.language === "ta-IN")).toBe(true);
    expect(VOICE_BENCHMARK_CASES.some((item) => item.language === "en-IN")).toBe(true);
  });

  it("covers Tamil phoneme contrasts, code-switching and number reading", () => {
    const ids = new Set(VOICE_BENCHMARK_CASES.map((item) => item.id));

    expect(ids.has("ta-phoneme-contrast")).toBe(true);
    expect(ids.has("ta-code-switch")).toBe(true);
    expect(ids.has("ta-numbers")).toBe(true);
  });

  it("keeps every benchmark prompt non-empty and uniquely identified", () => {
    const ids = VOICE_BENCHMARK_CASES.map((item) => item.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(VOICE_BENCHMARK_CASES.every((item) => item.text.trim().length > 0)).toBe(true);
  });

  it("calculates the score only when all dimensions have valid ratings", () => {
    const ratings = Object.fromEntries(
      VOICE_QUALITY_DIMENSIONS.map((dimension) => [dimension, 4]),
    );

    expect(calculateVoiceQualityScore(ratings)).toBe(4);
    expect(calculateVoiceQualityScore({ pronunciation: 5 })).toBeNull();
    expect(
      calculateVoiceQualityScore({
        pronunciation: 5,
        naturalness: 4,
        prosody: 3,
        consistency: 4,
        artifactControl: 6,
      }),
    ).toBeNull();
  });

  it("rounds the average to two decimal places", () => {
    expect(
      calculateVoiceQualityScore({
        pronunciation: 5,
        naturalness: 4,
        prosody: 4,
        consistency: 3,
        artifactControl: 4,
      }),
    ).toBe(4);
  });
});
