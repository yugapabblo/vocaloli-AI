import { describe, expect, it } from "vitest";

import {
  assessReferenceAudio,
  REFERENCE_AUDIO_GATE_CONFIG,
} from "@/lib/reference-audio-quality";

function makeReference({
  durationSeconds = 15,
  speechStartSeconds = 1,
  speechEndSeconds = 14,
  speechAmplitude = 0.12,
  noiseAmplitude = 0,
}: {
  durationSeconds?: number;
  speechStartSeconds?: number;
  speechEndSeconds?: number;
  speechAmplitude?: number;
  noiseAmplitude?: number;
} = {}) {
  const sampleRate = 1000;
  const samples = new Float32Array(durationSeconds * sampleRate);
  for (let index = 0; index < samples.length; index++) {
    const time = index / sampleRate;
    const noise = noiseAmplitude * Math.sin(2 * Math.PI * 53 * time);
    const speech = time >= speechStartSeconds && time < speechEndSeconds
      ? speechAmplitude * Math.sin(2 * Math.PI * 197 * time)
      : 0;
    samples[index] = noise + speech;
  }
  return { samples, sampleRate };
}

describe("reference recording preflight", () => {
  it("accepts a clean 10–15 second single-speaker reference", () => {
    const { samples, sampleRate } = makeReference();
    const report = assessReferenceAudio([samples], sampleRate);

    expect(report.canClone).toBe(true);
    expect(report.durationSeconds).toBe(15);
    expect(report.estimatedSpeechSeconds).toBeGreaterThanOrEqual(7.5);
    expect(report.errors).toEqual([]);
  });

  it("requires 10 seconds even though the provider accepts clips from 5 seconds", () => {
    const { samples, sampleRate } = makeReference({ durationSeconds: 8, speechStartSeconds: 0.5, speechEndSeconds: 7.5 });
    const report = assessReferenceAudio([samples], sampleRate);

    expect(report.canClone).toBe(false);
    expect(report.errors.join(" ")).toContain("Record at least 10 seconds");
  });

  it("rejects long continuous silence", () => {
    const { samples, sampleRate } = makeReference({ speechStartSeconds: 4, speechEndSeconds: 14 });
    const report = assessReferenceAudio([samples], sampleRate);

    expect(report.canClone).toBe(false);
    expect(report.longestSilenceSeconds).toBeGreaterThan(REFERENCE_AUDIO_GATE_CONFIG.maximumContinuousSilenceSeconds);
    expect(report.errors.join(" ")).toContain("silence longer than");
  });

  it("does not reject a continuous high-energy signal solely because the noise estimate is uncertain", () => {
    const sampleRate = 1000;
    const samples = Float32Array.from({ length: sampleRate * 15 }, (_, index) =>
      0.12 * Math.sin(2 * Math.PI * 197 * index / sampleRate),
    );
    const report = assessReferenceAudio([samples], sampleRate);

    expect(report.canClone).toBe(true);
    expect(report.estimatedSpeechSeconds).toBeGreaterThanOrEqual(REFERENCE_AUDIO_GATE_CONFIG.minimumEstimatedSpeechSeconds);
    expect(report.errors).toEqual([]);
    expect(report.warnings.join(" ")).toContain("estimate");
  });

  it("rejects an elevated background noise floor", () => {
    const { samples, sampleRate } = makeReference({ noiseAmplitude: 0.02 });
    const report = assessReferenceAudio([samples], sampleRate);

    expect(report.canClone).toBe(false);
    expect(report.noiseFloorDbfs).toBeGreaterThan(REFERENCE_AUDIO_GATE_CONFIG.maximumNoiseFloorDbfs);
    expect(report.errors.join(" ")).toContain("background-noise floor is high");
  });

  it("rejects clipped samples", () => {
    const { samples, sampleRate } = makeReference();
    for (let index = 0; index < 60; index++) samples[index * 5] = 1;
    const report = assessReferenceAudio([samples], sampleRate);

    expect(report.canClone).toBe(false);
    expect(report.clippedPercent).toBeGreaterThan(REFERENCE_AUDIO_GATE_CONFIG.maximumClippedSamplePercent);
    expect(report.errors.join(" ")).toContain("clipped samples");
  });

  it("rejects low-activity audio", () => {
    const { samples, sampleRate } = makeReference({ speechAmplitude: 0.0001 });
    const report = assessReferenceAudio([samples], sampleRate);

    expect(report.canClone).toBe(false);
    expect(report.errors.join(" ")).toContain("seconds of speech were detected");
  });

  it("rejects a clip longer than the provider processing window", () => {
    const { samples, sampleRate } = makeReference({ durationSeconds: 61, speechStartSeconds: 1, speechEndSeconds: 60 });
    const report = assessReferenceAudio([samples], sampleRate);

    expect(report.canClone).toBe(false);
    expect(report.errors.join(" ")).toContain("longer than 60 seconds");
  });

  it("rejects malformed PCM input", () => {
    expect(() => assessReferenceAudio([], 16000)).toThrow("non-empty channel");
    expect(() => assessReferenceAudio([new Float32Array(2)], 0)).toThrow("positive integer");
    expect(() => assessReferenceAudio([Float32Array.from([Number.NaN])], 16000)).toThrow("finite numbers");
  });
});
