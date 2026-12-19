export type ReferenceAudioGateConfig = {
  /** 20 ms windows are short enough to catch pauses without reacting to every phoneme. */
  frameMilliseconds: number;
  /** Sarvam accepts 5 s, but its own guidance recommends a clean 10–15 s reference. */
  minimumDurationSeconds: number;
  /** The endpoint accepts longer inputs, but only its first 60 s are processed. */
  maximumDurationSeconds: number;
  /** Require a meaningful amount of actual voice rather than a nominally long silent clip. */
  minimumEstimatedSpeechSeconds: number;
  /** Reject clips where silence dominates the recording. */
  minimumSpeechRatio: number;
  /** A pause longer than this usually breaks a short single-speaker reference. */
  maximumContinuousSilenceSeconds: number;
  /** Use a relative threshold above the low-percentile noise estimate for energy VAD. */
  speechAboveNoiseDb: number;
  /** Never classify very quiet room tone as speech. */
  minimumSpeechFrameDbfs: number;
  /** Only treat the lower tail as room noise when it is separated from typical speech level. */
  noiseFloorMinimumSeparationDb: number;
  /** A high low-percentile floor is a warning sign for fan/room noise. */
  maximumNoiseFloorDbfs: number;
  /** Full-scale samples at/above this point are counted as clipped. */
  clippingSampleThreshold: number;
  /** A small amount of clipped material is tolerated; larger amounts fail the gate. */
  maximumClippedSamplePercent: number;
  /** Sarvam recommends peaks at or below -3 dBFS; loud peaks are warned, not auto-rejected. */
  peakWarningDbfs: number;
  /** Ambient floor below this is generally quiet enough for a short reference. */
  noiseFloorWarningDbfs: number;
};

export const REFERENCE_AUDIO_GATE_CONFIG: Readonly<ReferenceAudioGateConfig> = Object.freeze({
  frameMilliseconds: 20,
  minimumDurationSeconds: 10,
  maximumDurationSeconds: 60,
  minimumEstimatedSpeechSeconds: 7.5,
  minimumSpeechRatio: 0.55,
  maximumContinuousSilenceSeconds: 1.2,
  speechAboveNoiseDb: 8,
  minimumSpeechFrameDbfs: -42,
  noiseFloorMinimumSeparationDb: 12,
  maximumNoiseFloorDbfs: -38,
  clippingSampleThreshold: 0.995,
  maximumClippedSamplePercent: 0.1,
  peakWarningDbfs: -3,
  noiseFloorWarningDbfs: -45,
});

export type ReferenceAudioReport = {
  durationSeconds: number;
  estimatedSpeechSeconds: number;
  speechRatio: number;
  rmsDbfs: number;
  peakDbfs: number;
  noiseFloorDbfs: number;
  longestSilenceSeconds: number;
  silencePercent: number;
  clippedPercent: number;
  canClone: boolean;
  errors: string[];
  warnings: string[];
};

const DB_FLOOR = -120;

function toDbfs(amplitude: number): number {
  return amplitude > 0 ? 20 * Math.log10(amplitude) : DB_FLOOR;
}

function percentile(values: readonly number[], fraction: number): number {
  if (!values.length) return DB_FLOOR;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))] ?? DB_FLOOR;
}

/**
 * Estimate reference quality from decoded PCM. Noise floor and speech activity
 * are energy-based estimates, not a neural VAD or a substitute for listening.
 */
export function assessReferenceAudio(
  channels: readonly Float32Array[],
  sampleRate: number,
  config: Readonly<ReferenceAudioGateConfig> = REFERENCE_AUDIO_GATE_CONFIG,
): ReferenceAudioReport {
  if (!Number.isInteger(sampleRate) || sampleRate <= 0) {
    throw new RangeError("Sample rate must be a positive integer.");
  }
  if (!channels.length || !channels[0]?.length) {
    throw new RangeError("Audio must contain at least one non-empty channel.");
  }
  const frameCount = channels[0]!.length;
  if (channels.some((channel) => channel.length !== frameCount)) {
    throw new RangeError("All audio channels must have the same frame count.");
  }

  const channelCount = channels.length;
  const frameSize = Math.max(1, Math.round(sampleRate * (config.frameMilliseconds / 1000)));
  const frameDbfs: number[] = [];
  let totalSquares = 0;
  let totalSamples = 0;
  let peak = 0;
  let clippedSamples = 0;

  for (let frameStart = 0; frameStart < frameCount; frameStart += frameSize) {
    const frameEnd = Math.min(frameCount, frameStart + frameSize);
    let frameSquares = 0;
    let frameSamples = 0;

    for (const channel of channels) {
      for (let index = frameStart; index < frameEnd; index++) {
        const sample = channel[index] ?? 0;
        if (!Number.isFinite(sample)) throw new RangeError("Audio samples must be finite numbers.");
        const magnitude = Math.abs(sample);
        frameSquares += sample * sample;
        totalSquares += sample * sample;
        frameSamples++;
        totalSamples++;
        peak = Math.max(peak, magnitude);
        if (magnitude >= config.clippingSampleThreshold) clippedSamples++;
      }
    }

    frameDbfs.push(toDbfs(Math.sqrt(frameSquares / Math.max(1, frameSamples))));
  }

  // The lowest 5th percentile estimates room tone only when it sits well below
  // typical frame energy. With continuous speech, the low tail can still be
  // vocal energy; in that case use an absolute activity threshold and mark the
  // noise estimate uncertain rather than rejecting a clean, steady speaker.
  const noiseFloorDbfs = percentile(frameDbfs, 0.05);
  const typicalFrameDbfs = percentile(frameDbfs, 0.5);
  const noiseFloorIsMeasurable =
    typicalFrameDbfs - noiseFloorDbfs >= config.noiseFloorMinimumSeparationDb;
  const speechThresholdDbfs = noiseFloorIsMeasurable
    ? Math.max(config.minimumSpeechFrameDbfs, noiseFloorDbfs + config.speechAboveNoiseDb)
    : config.minimumSpeechFrameDbfs;
  const frameSeconds = frameSize / sampleRate;
  let activeFrames = 0;
  let silentFrames = 0;
  let currentSilenceFrames = 0;
  let longestSilenceFrames = 0;

  for (const dbfs of frameDbfs) {
    if (dbfs >= speechThresholdDbfs) {
      activeFrames++;
      currentSilenceFrames = 0;
    } else {
      silentFrames++;
      currentSilenceFrames++;
      longestSilenceFrames = Math.max(longestSilenceFrames, currentSilenceFrames);
    }
  }

  const durationSeconds = frameCount / sampleRate;
  const estimatedSpeechSeconds = Math.min(durationSeconds, activeFrames * frameSeconds);
  const speechRatio = estimatedSpeechSeconds / Math.max(durationSeconds, 0.001);
  const rmsDbfs = toDbfs(Math.sqrt(totalSquares / Math.max(1, totalSamples)));
  const peakDbfs = toDbfs(peak);
  const clippedPercent = (clippedSamples / Math.max(1, totalSamples)) * 100;
  const longestSilenceSeconds = longestSilenceFrames * frameSeconds;
  const silencePercent = (silentFrames / Math.max(1, frameDbfs.length)) * 100;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (durationSeconds < config.minimumDurationSeconds) {
    errors.push(`Record at least ${config.minimumDurationSeconds} seconds. Sarvam accepts 5 seconds, but recommends 10–15 seconds for a stronger reference.`);
  }
  if (durationSeconds > config.maximumDurationSeconds) {
    errors.push(`The reference is longer than ${config.maximumDurationSeconds} seconds; trim it before continuing because later audio may be ignored.`);
  }
  if (estimatedSpeechSeconds < config.minimumEstimatedSpeechSeconds) {
    errors.push(`Only about ${estimatedSpeechSeconds.toFixed(1)} seconds of speech were detected. Aim for at least ${config.minimumEstimatedSpeechSeconds} seconds of clear speaking.`);
  }
  if (speechRatio < config.minimumSpeechRatio) {
    errors.push("Too much of the recording is silence or low-level background sound. Record the passage again with fewer pauses.");
  }
  if (longestSilenceSeconds > config.maximumContinuousSilenceSeconds) {
    errors.push(`A silence longer than ${config.maximumContinuousSilenceSeconds.toFixed(1)} seconds was detected. Keep the reading continuous and record again.`);
  }
  if (noiseFloorIsMeasurable && noiseFloorDbfs > config.maximumNoiseFloorDbfs) {
    errors.push(`The estimated background-noise floor is high (${noiseFloorDbfs.toFixed(1)} dBFS). Move to a quieter room and record again.`);
  } else if (noiseFloorDbfs > config.noiseFloorWarningDbfs) {
    warnings.push(noiseFloorIsMeasurable
      ? `Background noise may be audible (estimated floor ${noiseFloorDbfs.toFixed(1)} dBFS). A quieter room may improve consistency.`
      : `The recording has little low-level room tone, so the background-noise estimate (${noiseFloorDbfs.toFixed(1)} dBFS) is uncertain. Listen for fan, traffic or room noise before continuing.`);
  }
  if (clippedPercent > config.maximumClippedSamplePercent) {
    errors.push(`The recording contains ${clippedPercent.toFixed(2)}% clipped samples. Lower the microphone input and record again.`);
  } else if (clippedPercent > 0) {
    warnings.push("A few samples are near full scale. Lower the microphone input slightly for a safer recording level.");
  }
  if (peakDbfs > config.peakWarningDbfs) {
    warnings.push("Peak level is above Sarvam's recommended -3 dBFS headroom. Lower the microphone input slightly; do not normalize or compress the source before upload.");
  }
  if (durationSeconds > 15) {
    warnings.push("Sarvam recommends 10–15 seconds. Only the first 60 seconds are processed.");
  }

  return {
    durationSeconds,
    estimatedSpeechSeconds,
    speechRatio,
    rmsDbfs,
    peakDbfs,
    noiseFloorDbfs,
    longestSilenceSeconds,
    silencePercent,
    clippedPercent,
    canClone: errors.length === 0,
    errors,
    warnings,
  };
}
