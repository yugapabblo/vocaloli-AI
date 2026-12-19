export const BENCHMARK_SETTING_NAMES = [
  "baseline",
  "pace",
  "clone_style",
  "delivery_style",
  "enable_qc",
  "text_normalization",
  "postprocess",
] as const;

export type BenchmarkSettingName = (typeof BENCHMARK_SETTING_NAMES)[number];
export type BenchmarkSettingValue = string | number | boolean | null;

export type BenchmarkExperiment = {
  setting: BenchmarkSettingName;
  value: BenchmarkSettingValue;
};

export type BenchmarkScoredResult = {
  language: string;
  settingName: string;
  settingValue: BenchmarkSettingValue;
  wer?: { rate?: number | null };
  cer?: { rate?: number | null };
};

export type BenchmarkSettingSummary = {
  setting: string;
  meanWer: number;
  meanCer: number | null;
  caseCount: number;
};

export type BenchmarkLanguageSummary = {
  bestSetting: string | null;
  selectionMetric: "mean WER; mean CER breaks ties";
  comparisons: BenchmarkSettingSummary[];
};

export function createBenchmarkExperiments(
  setting: string,
  rawValues?: string,
): BenchmarkExperiment[] {
  if (!BENCHMARK_SETTING_NAMES.includes(setting as BenchmarkSettingName)) {
    throw new Error(`Unknown setting '${setting}'. Allowed: ${BENCHMARK_SETTING_NAMES.join(", ")}.`);
  }

  const typedSetting = setting as BenchmarkSettingName;
  if (typedSetting === "baseline") return [{ setting: typedSetting, value: "default" }];
  if (!rawValues?.trim()) throw new Error(`--values is required when --setting=${typedSetting}.`);

  const values = rawValues.split(",").map((item) => item.trim()).filter(Boolean);
  if (values.length === 0) throw new Error("At least one --values entry is required.");

  if (typedSetting === "pace") {
    return values.map((raw) => {
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0.5 || value > 2) {
        throw new Error("Pace values must be numbers from 0.5 to 2.");
      }
      return { setting: typedSetting, value };
    });
  }

  if (typedSetting === "enable_qc" || typedSetting === "text_normalization") {
    return values.map((raw) => {
      if (raw !== "true" && raw !== "false") {
        throw new Error(`${typedSetting} accepts only true or false.`);
      }
      return { setting: typedSetting, value: raw === "true" };
    });
  }

  const allowedValues: Record<"clone_style" | "delivery_style" | "postprocess", readonly string[]> = {
    clone_style: ["conversational", "audiobooks", "entertainment", "sales"],
    delivery_style: ["natural", "storytelling", "warm", "energetic", "calm"],
    postprocess: ["original", "studio-master", "rms-normalized", "crossfaded"],
  };
  const allowed = allowedValues[typedSetting as "clone_style" | "delivery_style" | "postprocess"];
  for (const value of values) {
    if (!allowed.includes(value)) {
      throw new Error(`${typedSetting} value '${value}' is unsupported. Allowed: ${allowed.join(", ")}.`);
    }
  }
  return values.map((value) => ({ setting: typedSetting, value }));
}

export function summarizeBenchmarkResults(
  results: readonly BenchmarkScoredResult[],
): Record<string, BenchmarkLanguageSummary> {
  const output: Record<string, BenchmarkLanguageSummary> = {};
  const languages = [...new Set(results.map((result) => result.language))].sort();

  for (const language of languages) {
    const grouped = new Map<string, { wer: number[]; cer: number[] }>();
    for (const result of results) {
      if (result.language !== language || typeof result.wer?.rate !== "number") continue;
      const label = `${result.settingName}=${String(result.settingValue ?? "default")}`;
      const current = grouped.get(label) ?? { wer: [], cer: [] };
      current.wer.push(result.wer.rate);
      if (typeof result.cer?.rate === "number") current.cer.push(result.cer.rate);
      grouped.set(label, current);
    }

    const comparisons = [...grouped.entries()].map(([setting, metrics]) => ({
      setting,
      meanWer: metrics.wer.reduce((sum, value) => sum + value, 0) / metrics.wer.length,
      meanCer: metrics.cer.length
        ? metrics.cer.reduce((sum, value) => sum + value, 0) / metrics.cer.length
        : null,
      caseCount: metrics.wer.length,
    })).sort((left, right) => {
      const werDifference = left.meanWer - right.meanWer;
      if (Math.abs(werDifference) > 1e-12) return werDifference;
      return (left.meanCer ?? Number.POSITIVE_INFINITY) - (right.meanCer ?? Number.POSITIVE_INFINITY);
    });

    output[language] = {
      bestSetting: comparisons[0]?.setting ?? null,
      selectionMetric: "mean WER; mean CER breaks ties",
      comparisons,
    };
  }

  return output;
}

export type PostprocessScoredResult = {
  language: string;
  settingName: string;
  settingValue: BenchmarkSettingValue;
  speakerCosineSimilarity?: number | null;
  audioQuality?: {
    rmsDbfs?: number;
    peakDbfs?: number;
    clippedSamplePercent?: number;
    silencePercent?: number;
  };
};

export type PostprocessVariantSummary = {
  variant: string;
  caseCount: number;
  meanSpeakerCosineSimilarity: number | null;
  meanRmsDbfs: number | null;
  meanPeakDbfs: number | null;
  meanClippedSamplePercent: number | null;
  meanSilencePercent: number | null;
};

/**
 * Summarize measured post-processing variants without naming a subjective
 * winner. Similarity is a relative embedding signal and needs listening review.
 */
export function summarizePostprocessResults(
  results: readonly PostprocessScoredResult[],
): Record<string, PostprocessVariantSummary[]> {
  const output: Record<string, PostprocessVariantSummary[]> = {};
  const languages = [...new Set(results.filter((item) => item.settingName === "postprocess").map((item) => item.language))].sort();

  for (const language of languages) {
    const grouped = new Map<string, PostprocessScoredResult[]>();
    for (const result of results) {
      if (result.settingName !== "postprocess" || result.language !== language) continue;
      const variant = String(result.settingValue ?? "default");
      const group = grouped.get(variant) ?? [];
      group.push(result);
      grouped.set(variant, group);
    }

    output[language] = [...grouped.entries()].map(([variant, rows]) => {
      const average = (values: Array<number | null | undefined>): number | null => {
        const present = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
        return present.length ? present.reduce((sum, value) => sum + value, 0) / present.length : null;
      };

      return {
        variant,
        caseCount: rows.length,
        meanSpeakerCosineSimilarity: average(rows.map((row) => row.speakerCosineSimilarity)),
        meanRmsDbfs: average(rows.map((row) => row.audioQuality?.rmsDbfs)),
        meanPeakDbfs: average(rows.map((row) => row.audioQuality?.peakDbfs)),
        meanClippedSamplePercent: average(rows.map((row) => row.audioQuality?.clippedSamplePercent)),
        meanSilencePercent: average(rows.map((row) => row.audioQuality?.silencePercent)),
      };
    }).sort((left, right) => left.variant.localeCompare(right.variant));
  }

  return output;
}
