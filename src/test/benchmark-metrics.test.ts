import { describe, expect, it } from "vitest";

import { calculateSpeechErrorMetrics } from "@/lib/benchmark-metrics";

describe("speech benchmark metrics", () => {
  it("returns zero WER and CER for identical English text despite punctuation and case", () => {
    const result = calculateSpeechErrorMetrics("Hello, WORLD!", "hello world");
    expect(result.wer.rate).toBe(0);
    expect(result.cer.rate).toBe(0);
  });

  it("calculates word substitutions, deletions and insertions", () => {
    const result = calculateSpeechErrorMetrics("we test voice quality", "we test the quality");
    expect(result.wer.substitutions).toBe(1);
    expect(result.wer.deletions).toBe(0);
    expect(result.wer.insertions).toBe(0);
    expect(result.wer.referenceUnits).toBe(4);
    expect(result.wer.rate).toBe(0.25);
  });

  it("preserves Tamil text and compares Unicode code points", () => {
    const exact = calculateSpeechErrorMetrics("வணக்கம் உலகம்", "வணக்கம் உலகம்!");
    const changed = calculateSpeechErrorMetrics("வணக்கம் உலகம்", "வணக்கம் தமிழகம்");
    expect(exact.wer.rate).toBe(0);
    expect(exact.cer.rate).toBe(0);
    expect(changed.wer.rate).toBeGreaterThan(0);
    expect(changed.cer.rate).toBeGreaterThan(0);
  });

  it("returns null for an undefined rate when the reference is empty", () => {
    const result = calculateSpeechErrorMetrics("!!!", "some words");
    expect(result.wer.rate).toBeNull();
    expect(result.cer.rate).toBeNull();
  });

  it("normalizes equivalent Unicode composition", () => {
    const result = calculateSpeechErrorMetrics("café", "cafe\u0301");
    expect(result.wer.rate).toBe(0);
    expect(result.cer.rate).toBe(0);
  });
});
