/**
 * Read-only signal measurements for generated audio.
 *
 * These values detect technical issues such as clipping and long silent gaps.
 * They do not measure naturalness, pronunciation or similarity to a speaker.
 * RMS is not LUFS; do not treat it as a broadcast loudness measurement.
 */

export type AudioQualityMetrics = {
  durationSeconds: number;
  sampleRate: number;
  channelCount: number;
  peakDbfs: number;
  rmsDbfs: number;
  crestFactorDb: number;
  clippedSamplePercent: number;
  silencePercent: number;
};

const SILENCE_THRESHOLD = Math.pow(10, -50 / 20);
const CLIP_THRESHOLD = 0.999;
const DB_FLOOR = -120;

function toDbfs(amplitude: number): number {
  return amplitude > 0 ? 20 * Math.log10(amplitude) : DB_FLOOR;
}

/**
 * Analyse decoded PCM channels without changing the samples.
 * Each channel must contain the same number of frames.
 */
export function analyzePcmChannels(
  channels: readonly Float32Array[],
  sampleRate: number,
): AudioQualityMetrics {
  if (!Number.isInteger(sampleRate) || sampleRate <= 0) {
    throw new RangeError("Sample rate must be a positive integer.");
  }
  if (channels.length === 0) {
    throw new RangeError("At least one audio channel is required.");
  }

  const frameCount = channels[0]?.length ?? 0;
  if (frameCount === 0) {
    throw new RangeError("Audio must contain at least one sample frame.");
  }
  if (channels.some((channel) => channel.length !== frameCount)) {
    throw new RangeError("All audio channels must have the same frame count.");
  }

  const channelCount = channels.length;
  const sampleCount = frameCount * channelCount;
  const framesPerWindow = Math.max(1, Math.round(sampleRate * 0.01));
  let squareSum = 0;
  let peak = 0;
  let clippedSamples = 0;
  let silentFrames = 0;

  for (let windowStart = 0; windowStart < frameCount; windowStart += framesPerWindow) {
    const windowEnd = Math.min(frameCount, windowStart + framesPerWindow);
    let windowSquareSum = 0;
    let windowSampleCount = 0;

    for (const channel of channels) {
      for (let frame = windowStart; frame < windowEnd; frame++) {
        const sample = channel[frame] ?? 0;
        if (!Number.isFinite(sample)) {
          throw new RangeError("Audio samples must be finite numbers.");
        }
        const magnitude = Math.abs(sample);

        squareSum += sample * sample;
        windowSquareSum += sample * sample;
        windowSampleCount++;

        if (magnitude > peak) peak = magnitude;
        if (magnitude >= CLIP_THRESHOLD) clippedSamples++;
      }
    }

    const windowRms = Math.sqrt(windowSquareSum / Math.max(1, windowSampleCount));
    if (windowRms < SILENCE_THRESHOLD) {
      silentFrames += windowEnd - windowStart;
    }
  }

  const rms = Math.sqrt(squareSum / sampleCount);
  const peakDbfs = toDbfs(peak);
  const rmsDbfs = toDbfs(rms);

  return {
    durationSeconds: frameCount / sampleRate,
    sampleRate,
    channelCount,
    peakDbfs,
    rmsDbfs,
    crestFactorDb: rms > 0 ? peakDbfs - rmsDbfs : 0,
    clippedSamplePercent: (clippedSamples / sampleCount) * 100,
    silencePercent: (silentFrames / frameCount) * 100,
  };
}

/** Convenience wrapper for decoded browser audio. */
export function analyzeAudioBuffer(audio: AudioBuffer): AudioQualityMetrics {
  const channels = Array.from(
    { length: audio.numberOfChannels },
    (_, channel) => audio.getChannelData(channel),
  );

  return analyzePcmChannels(channels, audio.sampleRate);
}
