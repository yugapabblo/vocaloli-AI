import { describe, expect, it } from "vitest";

import { analyzePcmChannels } from "@/lib/audio-quality";

describe("audio signal quality measurements", () => {
  it("measures duration, peak and RMS without altering samples", () => {
    const samples = Float32Array.from([0.5, 0.5, 0.5, 0.5]);
    const report = analyzePcmChannels([samples], 1000);

    expect(report.durationSeconds).toBe(0.004);
    expect(report.sampleRate).toBe(1000);
    expect(report.channelCount).toBe(1);
    expect(report.peakDbfs).toBeCloseTo(-6.0206, 3);
    expect(report.rmsDbfs).toBeCloseTo(-6.0206, 3);
    expect(report.clippedSamplePercent).toBe(0);
    expect(samples).toEqual(Float32Array.from([0.5, 0.5, 0.5, 0.5]));
  });

  it("measures silence in 10 ms windows", () => {
    const samples = Float32Array.from([
      ...Array.from({ length: 10 }, () => 0),
      ...Array.from({ length: 10 }, () => 0.5),
    ]);
    const report = analyzePcmChannels([samples], 1000);

    expect(report.silencePercent).toBe(50);
  });

  it("reports clipping without modifying the original audio", () => {
    const samples = Float32Array.from([-1, 0, 0.9995]);
    const report = analyzePcmChannels([samples], 1000);

    expect(report.clippedSamplePercent).toBeCloseTo(66.6667, 3);
    expect(samples[0]).toBe(-1);
    expect(samples[2]).toBe(0.9995);
  });

  it("supports stereo audio and checks matching channel lengths", () => {
    const left = Float32Array.from([0.25, -0.25]);
    const right = Float32Array.from([-0.25, 0.25]);
    const report = analyzePcmChannels([left, right], 48000);

    expect(report.channelCount).toBe(2);
    expect(report.durationSeconds).toBeCloseTo(2 / 48000, 8);
    expect(() =>
      analyzePcmChannels([left, Float32Array.from([0.1])], 48000),
    ).toThrow("same frame count");
  });

  it("rejects empty audio and invalid sample rates", () => {
    expect(() => analyzePcmChannels([], 24000)).toThrow("At least one audio channel");
    expect(() => analyzePcmChannels([new Float32Array()], 24000)).toThrow("at least one sample");
    expect(() => analyzePcmChannels([Float32Array.from([0.1])], 0)).toThrow("positive integer");
    expect(() => analyzePcmChannels([Float32Array.from([Number.NaN])], 1000)).toThrow("finite numbers");
  });

  it("returns a stable floor for completely silent audio", () => {
    const report = analyzePcmChannels([new Float32Array(100)], 1000);

    expect(report.peakDbfs).toBe(-120);
    expect(report.rmsDbfs).toBe(-120);
    expect(report.crestFactorDb).toBe(0);
    expect(report.silencePercent).toBe(100);
  });
});
