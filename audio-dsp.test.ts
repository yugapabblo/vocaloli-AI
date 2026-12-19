import { describe, expect, it } from "vitest";

import { crossfadePcmChunks, normalizePcmAudio } from "@/lib/audio-dsp";

describe("audio DSP helpers", () => {
  it("normalizes a quiet mono signal toward the target RMS within gain and peak limits", () => {
    const source = Float32Array.from([0.05, -0.05, 0.05, -0.05]);
    const result = normalizePcmAudio({ sampleRate: 24000, channels: [source] });

    expect(result.appliedGainDb).toBeCloseTo(6, 5);
    expect(result.rmsAfterDbfs).toBeGreaterThan(result.rmsBeforeDbfs);
    expect(result.peakAfterDbfs).toBeLessThanOrEqual(-1);
    expect(source).toEqual(Float32Array.from([0.05, -0.05, 0.05, -0.05]));
  });

  it("does not exceed the peak ceiling when a requested RMS gain would clip", () => {
    const source = new Float32Array(1000);
    source[0] = 0.8;
    const result = normalizePcmAudio({ sampleRate: 24000, channels: [source] });

    expect(result.peakLimited).toBe(true);
    expect(result.peakAfterDbfs).toBeCloseTo(-1, 4);
  });

  it("leaves digital silence unchanged and finite", () => {
    const result = normalizePcmAudio({ sampleRate: 24000, channels: [new Float32Array(12)] });

    expect(result.appliedGainDb).toBe(0);
    expect(result.rmsAfterDbfs).toBe(-120);
  });

  it("crossfades chunks using one short equal-power overlap", () => {
    const left = new Float32Array(100).fill(0.5);
    const right = new Float32Array(100).fill(-0.5);
    const result = crossfadePcmChunks([
      { sampleRate: 1000, channels: [left] },
      { sampleRate: 1000, channels: [right] },
    ], 10);

    expect(result.crossfadeFrames).toBe(10);
    expect(result.audio.channels[0]).toHaveLength(190);
    expect(result.audio.channels[0]![94]).toBeGreaterThan(-0.5);
    expect(result.audio.channels[0]![95]).toBeLessThan(0.5);
  });

  it("performs a sample-preserving concatenation when crossfade is zero", () => {
    const first = Float32Array.from([0.1, 0.2]);
    const second = Float32Array.from([0.3, 0.4]);
    const result = crossfadePcmChunks([
      { sampleRate: 24000, channels: [first] },
      { sampleRate: 24000, channels: [second] },
    ]);

    const joined = result.audio.channels[0]!;
    expect(joined).toHaveLength(4);
    expect(joined[0]).toBeCloseTo(0.1, 6);
    expect(joined[1]).toBeCloseTo(0.2, 6);
    expect(joined[2]).toBeCloseTo(0.3, 6);
    expect(joined[3]).toBeCloseTo(0.4, 6);
    expect(result.crossfadeFrames).toBe(0);
  });

  it("preserves multiple channels and rejects mismatched formats", () => {
    const result = crossfadePcmChunks([
      { sampleRate: 48000, channels: [Float32Array.of(0.1, 0.2), Float32Array.of(0.3, 0.4)] },
      { sampleRate: 48000, channels: [Float32Array.of(0.5, 0.6), Float32Array.of(0.7, 0.8)] },
    ]);
    expect(result.audio.channels).toHaveLength(2);
    expect(() => crossfadePcmChunks([
      { sampleRate: 48000, channels: [Float32Array.of(0.1)] },
      { sampleRate: 24000, channels: [Float32Array.of(0.2)] },
    ])).toThrow("same sample rate");
  });

  it("rejects invalid crossfade durations and non-finite samples", () => {
    expect(() => crossfadePcmChunks([
      { sampleRate: 24000, channels: [Float32Array.of(0.1)] },
    ], 101)).toThrow("between 0 and 100");
    expect(() => normalizePcmAudio({ sampleRate: 24000, channels: [Float32Array.of(Number.NaN)] })).toThrow("finite numbers");
  });
});
