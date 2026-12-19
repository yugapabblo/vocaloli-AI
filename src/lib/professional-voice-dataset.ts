/**
 * Local preflight for a professional voice dataset.
 *
 * This module does not upload, clone, or train anything. Limits are supplied
 * by the provider adapter at runtime so the application does not rely on stale
 * hard-coded service limits.
 */

export type ProfessionalDatasetSample = {
  file: Blob;
  fileName: string;
  mimeType: string;
  /** Must come from decoded media metadata. */
  durationSeconds: number;
};

export type ProfessionalDatasetLimits = {
  minimumTotalDurationSeconds: number;
  maximumSampleCount: number;
  maximumFileSizeBytes: number;
  maximumTotalSizeBytes: number;
  acceptedMimeTypes: readonly string[];
  supportedLanguages: readonly string[];
};

export type ProfessionalDatasetAssessment = {
  ready: boolean;
  sampleCount: number;
  totalDurationSeconds: number;
  totalSizeBytes: number;
  errors: string[];
  warnings: string[];
};

/** Split files into bounded upload groups without changing file contents. */
export function chunkProfessionalSamples<T>(
  samples: readonly T[],
  maximumBatchSize = 10,
): T[][] {
  if (!Number.isInteger(maximumBatchSize) || maximumBatchSize <= 0) {
    throw new RangeError("The upload batch size must be a positive integer.");
  }

  const batches: T[][] = [];
  for (let offset = 0; offset < samples.length; offset += maximumBatchSize) {
    batches.push(samples.slice(offset, offset + maximumBatchSize));
  }
  return batches;
}

export function assessProfessionalDataset(
  samples: readonly ProfessionalDatasetSample[],
  language: string,
  limits: ProfessionalDatasetLimits,
): ProfessionalDatasetAssessment {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Number.isFinite(limits.minimumTotalDurationSeconds) || limits.minimumTotalDurationSeconds <= 0) {
    throw new RangeError("The provider minimum duration must be a positive number.");
  }
  if (!Number.isInteger(limits.maximumSampleCount) || limits.maximumSampleCount <= 0) {
    throw new RangeError("The provider sample-count limit must be a positive integer.");
  }
  if (!Number.isFinite(limits.maximumFileSizeBytes) || limits.maximumFileSizeBytes <= 0) {
    throw new RangeError("The provider per-file size limit must be a positive number.");
  }
  if (!Number.isFinite(limits.maximumTotalSizeBytes) || limits.maximumTotalSizeBytes <= 0) {
    throw new RangeError("The provider total-size limit must be a positive number.");
  }
  if (samples.length === 0) {
    errors.push("Add at least one audio sample.");
  }
  if (samples.length > limits.maximumSampleCount) {
    errors.push(`Too many files: the current provider limit is ${limits.maximumSampleCount}.`);
  }
  if (!limits.supportedLanguages.includes(language)) {
    errors.push(`The provider has not confirmed professional cloning support for ${language}.`);
  }

  let totalDurationSeconds = 0;
  let totalSizeBytes = 0;

  samples.forEach((sample, index) => {
    const label = sample.fileName.trim() || `Sample ${index + 1}`;

    if (!(sample.file instanceof Blob) || sample.file.size <= 0) {
      errors.push(`${label}: the audio file is empty or invalid.`);
      return;
    }

    if (!Number.isFinite(sample.durationSeconds) || sample.durationSeconds <= 0) {
      errors.push(`${label}: a valid decoded audio duration is required.`);
    } else {
      totalDurationSeconds += sample.durationSeconds;
    }

    if (!sample.mimeType || !limits.acceptedMimeTypes.includes(sample.mimeType)) {
      errors.push(`${label}: unsupported audio format.`);
    }

    if (sample.file.size > limits.maximumFileSizeBytes) {
      errors.push(`${label}: the file exceeds the provider's per-file size limit.`);
    }

    totalSizeBytes += sample.file.size;
  });

  if (totalSizeBytes > limits.maximumTotalSizeBytes) {
    errors.push("The combined audio files exceed the provider's total storage limit.");
  }

  if (totalDurationSeconds < limits.minimumTotalDurationSeconds) {
    const remaining = Math.max(0, limits.minimumTotalDurationSeconds - totalDurationSeconds);
    const roundedRemaining = Math.ceil(remaining);
    const unit = roundedRemaining === 1 ? "second" : "seconds";
    errors.push(
      `Add at least ${roundedRemaining} more ${unit} of valid audio to meet the provider minimum.`,
    );
  }

  if (samples.length > 0 && totalDurationSeconds > 0 && totalDurationSeconds < limits.minimumTotalDurationSeconds * 1.2) {
    warnings.push("The dataset is close to the minimum; more varied clean speech may improve training coverage.");
  }

  return {
    ready: errors.length === 0,
    sampleCount: samples.length,
    totalDurationSeconds,
    totalSizeBytes,
    errors,
    warnings,
  };
}
