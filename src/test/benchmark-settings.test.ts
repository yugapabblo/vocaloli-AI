import { describe, expect, it } from "vitest";

import {
  createBenchmarkExperiments,
  summarizeBenchmarkResults,
  summarizePostprocessResults,
} from "@/lib/benchmark-settings";

describe("benchmark settings harness", () => {
  it("creates a baseline experiment without values", () => {
    expect(createBenchmarkExperiments("baseline")).toEqual([
      { setting: "baseline", value: "default" },
    ]);
  });

  it("parses numeric pace variants", () => {
    expect(createBenchmarkExperiments("pace", "0.8,1,1.2").map((item) => item.value)).toEqual([0.8, 1, 1.2]);
    expect(() => createBenchmarkExperiments("pace", "2.5")).toThrow("0.5 to 2");
  });

  it("parses boolean variants strictly", () => {
    expect(createBenchmarkExperiments("enable_qc", "true,false").map((item) => item.value)).toEqual([true, false]);
    expect(() => createBenchmarkExperiments("text_normalization", "yes")).toThrow("only true or false");
  });

  it("accepts only documented style variants", () => {
    expect(createBenchmarkExperiments("clone_style", "conversational,audiobooks")).toHaveLength(2);
    expect(() => createBenchmarkExperiments("delivery_style", "angry")).toThrow("unsupported");
  });

  it("requires a single setting and rejects unknown settings", () => {
    expect(() => createBenchmarkExperiments("pace")).toThrow("--values is required");
    expect(() => createBenchmarkExperiments("pace,enable_qc", "1")).toThrow("Unknown setting");
  });

  it("selects the lowest mean WER per language and uses CER as the tie-break", () => {
    const summary = summarizeBenchmarkResults([
      { language: "en-IN", settingName: "pace", settingValue: 1, wer: { rate: 0.1 }, cer: { rate: 0.08 } },
      { language: "en-IN", settingName: "pace", settingValue: 1.2, wer: { rate: 0.1 }, cer: { rate: 0.05 } },
      { language: "ta-IN", settingName: "enable_qc", settingValue: true, wer: { rate: 0.2 }, cer: { rate: 0.1 } },
    ]);

    expect(summary["en-IN"]?.bestSetting).toBe("pace=1.2");
    expect(summary["ta-IN"]?.bestSetting).toBe("enable_qc=true");
  });

  it("does not invent a best setting when no WER values exist", () => {
    const summary = summarizeBenchmarkResults([
      { language: "ta-IN", settingName: "baseline", settingValue: "default", wer: { rate: null } },
    ]);
    expect(summary["ta-IN"]?.bestSetting).toBeNull();
  });
  it("accepts post-processing A/B variants", () => {
    expect(createBenchmarkExperiments("postprocess", "original,rms-normalized,crossfaded")).toEqual([
      { setting: "postprocess", value: "original" },
      { setting: "postprocess", value: "rms-normalized" },
      { setting: "postprocess", value: "crossfaded" },
    ]);
    expect(() => createBenchmarkExperiments("postprocess", "enhanced" )).toThrow("unsupported");
  });

  it("summarizes post-processing measurements without selecting a subjective winner", () => {
    const summary = summarizePostprocessResults([
      {
        language: "en-IN",
        settingName: "postprocess",
        settingValue: "original",
        speakerCosineSimilarity: 0.7,
        audioQuality: { rmsDbfs: -23, peakDbfs: -4, clippedSamplePercent: 0, silencePercent: 6 },
      },
      {
        language: "en-IN",
        settingName: "postprocess",
        settingValue: "original",
        speakerCosineSimilarity: 0.8,
        audioQuality: { rmsDbfs: -21, peakDbfs: -3, clippedSamplePercent: 0, silencePercent: 4 },
      },
      {
        language: "en-IN",
        settingName: "postprocess",
        settingValue: "rms-normalized",
        speakerCosineSimilarity: null,
        audioQuality: { rmsDbfs: -18, peakDbfs: -1, clippedSamplePercent: 0, silencePercent: 4 },
      },
    ]);

    expect(summary["en-IN"]).toHaveLength(2);
    expect(summary["en-IN"]?.find((item) => item.variant === "original")?.meanSpeakerCosineSimilarity).toBe(0.75);
    expect(summary["en-IN"]?.find((item) => item.variant === "original")?.meanRmsDbfs).toBe(-22);
    expect(summary["en-IN"]?.find((item) => item.variant === "rms-normalized")?.meanSpeakerCosineSimilarity).toBeNull();
  });

});
