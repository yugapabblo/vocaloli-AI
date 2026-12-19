import { describe, expect, it } from "vitest";

import {
  assessProfessionalDataset,
  chunkProfessionalSamples,
  type ProfessionalDatasetLimits,
} from "@/lib/professional-voice-dataset";

const limits: ProfessionalDatasetLimits = {
  minimumTotalDurationSeconds: 600,
  maximumSampleCount: 50,
  maximumFileSizeBytes: 1_000_000_000,
  maximumTotalSizeBytes: 1_000_000_000,
  acceptedMimeTypes: ["audio/wav", "audio/mpeg", "audio/webm"],
  supportedLanguages: ["en-US"],
};

function sample(
  seconds: number,
  size = 1024,
  mimeType = "audio/wav",
  fileName = "sample.wav",
) {
  return {
    file: new Blob([new Uint8Array(size)], { type: mimeType }),
    fileName,
    mimeType,
    durationSeconds: seconds,
  };
}

describe("professional voice dataset preflight", () => {
  it("accepts a dataset that meets provider-supplied limits", () => {
    const report = assessProfessionalDataset(
      [sample(300), sample(300)],
      "en-US",
      limits,
    );

    expect(report.ready).toBe(true);
    expect(report.totalDurationSeconds).toBe(600);
    expect(report.errors).toEqual([]);
  });

  it("rejects a dataset below the required total audio duration", () => {
    const report = assessProfessionalDataset([sample(599)], "en-US", limits);

    expect(report.ready).toBe(false);
    expect(report.errors.join(" ")).toContain("Add at least 1 more second");
  });

  it("rejects unsupported languages", () => {
    const report = assessProfessionalDataset([sample(600)], "en-IN", limits);

    expect(report.ready).toBe(false);
    expect(report.errors.join(" ")).toContain("not confirmed");
  });

  it("rejects too many files and unsupported media types", () => {
    const files = Array.from({ length: 51 }, (_, index) =>
      sample(12, 32, index === 0 ? "audio/ogg" : "audio/wav", `sample-${index}.wav`),
    );
    const report = assessProfessionalDataset(files, "en-US", limits);

    expect(report.ready).toBe(false);
    expect(report.errors.join(" ")).toContain("Too many files");
    expect(report.errors.join(" ")).toContain("unsupported audio format");
  });

  it("rejects oversized files and total datasets", () => {
    const strictLimits = {
      ...limits,
      maximumFileSizeBytes: 10,
      maximumTotalSizeBytes: 15,
    };
    const report = assessProfessionalDataset(
      [sample(300, 11), sample(300, 11)],
      "en-US",
      strictLimits,
    );

    expect(report.ready).toBe(false);
    expect(report.errors.join(" ")).toContain("per-file size limit");
    expect(report.errors.join(" ")).toContain("total storage limit");
  });

  it("splits samples into bounded upload batches without losing order", () => {
    const samples = [1, 2, 3, 4, 5];
    expect(chunkProfessionalSamples(samples, 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunkProfessionalSamples([], 2)).toEqual([]);
    expect(() => chunkProfessionalSamples(samples, 0)).toThrow("positive integer");
  });

  it("rejects invalid provider limits", () => {
    expect(() =>
      assessProfessionalDataset([], "en-US", { ...limits, maximumSampleCount: 0 }),
    ).toThrow("sample-count limit");
  });

  it("requires decoded positive duration for every sample", () => {
    const report = assessProfessionalDataset([sample(0)], "en-US", limits);

    expect(report.ready).toBe(false);
    expect(report.errors.join(" ")).toContain("decoded audio duration");
  });
});
