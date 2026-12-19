import { BENCHMARK_SETTING_NAMES, type BenchmarkSettingName, type BenchmarkSettingValue } from "./benchmark-settings";
import { VOICE_BENCHMARK_CASES, type VoiceBenchmarkLanguage } from "./voice-benchmark";

export const BENCHMARK_PACK_FORMAT = "vocal-oli-benchmark-audio-v1" as const;

export type BenchmarkAudioSample = {
  caseId: string;
  language: VoiceBenchmarkLanguage;
  expectedText: string;
  /** Base64-encoded WAV generated through the authenticated Studio path. */
  audioBase64: string;
  mimeType: "audio/wav";
};

export type BenchmarkAudioPack = {
  format: typeof BENCHMARK_PACK_FORMAT;
  createdAt: string;
  settingName: BenchmarkSettingName;
  settingValue: BenchmarkSettingValue;
  samples: BenchmarkAudioSample[];
};

const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/u;

export function validateBenchmarkAudioPack(value: unknown): BenchmarkAudioPack {
  if (!value || typeof value !== "object") throw new TypeError("Benchmark pack must be a JSON object.");
  const pack = value as Partial<BenchmarkAudioPack>;
  if (pack.format !== BENCHMARK_PACK_FORMAT) throw new TypeError("Unsupported benchmark pack format.");
  if (typeof pack.createdAt !== "string" || !Number.isFinite(Date.parse(pack.createdAt))) {
    throw new TypeError("Benchmark pack must include a valid creation timestamp.");
  }
  if (!pack.settingName || !BENCHMARK_SETTING_NAMES.includes(pack.settingName)) {
    throw new TypeError("Benchmark pack has an unsupported setting name.");
  }
  const settingValue = pack.settingValue;
  if (!(typeof settingValue === "string" || typeof settingValue === "number" || typeof settingValue === "boolean" || settingValue === null)) {
    throw new TypeError("Benchmark pack has an invalid setting value.");
  }
  if (typeof settingValue === "number" && !Number.isFinite(settingValue)) {
    throw new TypeError("Benchmark pack setting value must be finite.");
  }
  if (!Array.isArray(pack.samples)) throw new TypeError("Benchmark pack must contain samples.");

  const expectedCases = VOICE_BENCHMARK_CASES;
  const expectedLanguages = new Map(expectedCases.map((item) => [item.id, item.language]));
  const expectedIds = new Set(expectedCases.map((item) => item.id));
  if (pack.samples.length !== expectedCases.length) {
    throw new TypeError(`Benchmark pack must contain all ${expectedCases.length} benchmark cases.`);
  }

  const seen = new Set<string>();
  for (const sample of pack.samples) {
    if (!sample || typeof sample !== "object") throw new TypeError("Benchmark sample must be an object.");
    if (typeof sample.caseId !== "string" || !expectedIds.has(sample.caseId) || seen.has(sample.caseId)) {
      throw new TypeError("Benchmark pack contains an unknown or duplicate case ID.");
    }
    if (sample.language !== expectedLanguages.get(sample.caseId)) {
      throw new TypeError(`Benchmark case ${sample.caseId} has the wrong language.`);
    }
    if (typeof sample.expectedText !== "string" || !sample.expectedText.trim()) {
      throw new TypeError(`Benchmark case ${sample.caseId} has no expected text.`);
    }
    if (sample.mimeType !== "audio/wav") throw new TypeError(`Benchmark case ${sample.caseId} is not a WAV file.`);
    if (typeof sample.audioBase64 !== "string" || !sample.audioBase64 || !BASE64_PATTERN.test(sample.audioBase64)) {
      throw new TypeError(`Benchmark case ${sample.caseId} has invalid base64 audio.`);
    }
    seen.add(sample.caseId);
  }

  return value as BenchmarkAudioPack;
}

export function benchmarkPackSettingValue(pack: BenchmarkAudioPack): string {
  return String(pack.settingValue ?? "default");
}
