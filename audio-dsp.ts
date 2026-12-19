/**
 * Pure PCM operations used for controlled post-processing experiments.
 * Neither operation measures perceptual quality; they only change/inspect signal
 * samples. Keep both opt-in until listening and benchmark evidence supports them.
 */

export type PcmAudio = {
  sampleRate: number;
  channels: readonly Float32Array[];
};

export type PcmNormalizationConfig = {
  /** RMS target in dBFS. This is not LUFS integrated loudness. */
  targetRmsDbfs: number;
  /** Absolute peak ceiling after gain is applied. */
  peakCeilingDbfs: number;
  /** Prevent extreme gain on unusually quiet clips. */
  maximumGainDb: number;
};

export const DEFAULT_PCM_NORMALIZATION_CONFIG: Readonly<PcmNormalizationConfig> = Object.freeze({
  targetRmsDbfs: -18,
  peakCeilingDbfs: -1,
  maximumGainDb: 6,
});

export type PcmNormalizationResult = {
  audio: PcmAudio;
  appliedGainDb: number;
  rmsBeforeDbfs: number;
  rmsAfterDbfs: number;
  peakBeforeDbfs: number;
  peakAfterDbfs: number;
  peakLimited: boolean;
};

export type PcmCrossfadeResult = {
  audio: PcmAudio;
  crossfadeFrames: number;
  crossfadeMilliseconds: number;
};

const DB_FLOOR = -120;

function toDbfs(amplitude: number): number {
  return amplitude > 0 ? 20 * Math.log10(amplitude) : DB_FLOOR;
}

function validateAudio(audio: PcmAudio): number {
  if (!Number.isInteger(audio.sampleRate) || audio.sampleRate <= 0) {
    throw new RangeError("Sample rate must be a positive integer.");
  }
  if (!audio.channels.length) throw new RangeError("At least one channel is required.");
  const frameCount = audio.channels[0]?.length ?? 0;
  if (frameCount === 0) throw new RangeError("Audio must contain at least one frame.");
  if (audio.channels.some((channel) => channel.length !== frameCount)) {
    throw new RangeError("All channels in an audio buffer must have the same frame count.");
  }
  for (const channel of audio.channels) {
    for (const sample of channel) {
      if (!Number.isFinite(sample)) throw new RangeError("Audio samples must be finite numbers.");
    }
  }
  return frameCount;
}

function getSignalLevels(channels: readonly Float32Array[]) {
  let sumSquares = 0;
  let sampleCount = 0;
  let peak = 0;

  for (const channel of channels) {
    for (const sample of channel) {
      sumSquares += sample * sample;
      sampleCount++;
      peak = Math.max(peak, Math.abs(sample));
    }
  }

  const rms = Math.sqrt(sumSquares / Math.max(1, sampleCount));
  return { rms, peak };
}

/**
 * Apply one constant gain to all channels, targeting RMS while respecting a
 * sample-peak ceiling and a maximum gain. Samples are copied, never mutated.
 */
export function normalizePcmAudio(
  audio: PcmAudio,
  config: Readonly<PcmNormalizationConfig> = DEFAULT_PCM_NORMALIZATION_CONFIG,
): PcmNormalizationResult {
  validateAudio(audio);
  if (!Number.isFinite(config.targetRmsDbfs) || config.targetRmsDbfs > 0 || config.targetRmsDbfs < -60) {
    throw new RangeError("RMS target must be between -60 and 0 dBFS.");
  }
  if (!Number.isFinite(config.peakCeilingDbfs) || config.peakCeilingDbfs > 0 || config.peakCeilingDbfs < -12) {
    throw new RangeError("Peak ceiling must be between -12 and 0 dBFS.");
  }
  if (!Number.isFinite(config.maximumGainDb) || config.maximumGainDb < 0 || config.maximumGainDb > 24) {
    throw new RangeError("Maximum gain must be between 0 and 24 dB.");
  }

  const before = getSignalLevels(audio.channels);
  const targetRms = Math.pow(10, config.targetRmsDbfs / 20);
  const peakCeiling = Math.pow(10, config.peakCeilingDbfs / 20);
  const maximumGain = Math.pow(10, config.maximumGainDb / 20);
  const wantedGain = before.rms > 0 ? targetRms / before.rms : 1;
  const peakSafeGain = before.peak > 0 ? peakCeiling / before.peak : maximumGain;
  const gain = Math.min(wantedGain, peakSafeGain, maximumGain);
  const channels = audio.channels.map((channel) => {
    const copy = new Float32Array(channel.length);
    for (let index = 0; index < channel.length; index++) {
      copy[index] = (channel[index] ?? 0) * gain;
    }
    return copy;
  });
  const after = getSignalLevels(channels);
  const idealGain = Math.min(wantedGain, maximumGain);

  return {
    audio: { sampleRate: audio.sampleRate, channels },
    appliedGainDb: 20 * Math.log10(Math.max(gain, 1e-12)),
    rmsBeforeDbfs: toDbfs(before.rms),
    rmsAfterDbfs: toDbfs(after.rms),
    peakBeforeDbfs: toDbfs(before.peak),
    peakAfterDbfs: toDbfs(after.peak),
    peakLimited: peakSafeGain < idealGain,
  };
}

/**
 * Concatenate PCM chunks; optionally use short equal-power crossfades at joins.
 * The same fade length is used for every join, limited by the shortest adjacent
 * pair. Input channel/sample-rate formats must match exactly.
 */
export function crossfadePcmChunks(
  chunks: readonly PcmAudio[],
  crossfadeMilliseconds = 0,
): PcmCrossfadeResult {
  if (!chunks.length) throw new RangeError("At least one PCM chunk is required.");
  if (!Number.isFinite(crossfadeMilliseconds) || crossfadeMilliseconds < 0 || crossfadeMilliseconds > 100) {
    throw new RangeError("Crossfade duration must be between 0 and 100 milliseconds.");
  }

  const frameCounts = chunks.map(validateAudio);
  const first = chunks[0]!;
  if (chunks.some((chunk) => chunk.sampleRate !== first.sampleRate || chunk.channels.length !== first.channels.length)) {
    throw new RangeError("All chunks must have the same sample rate and channel count.");
  }

  const requestedFrames = Math.round(first.sampleRate * crossfadeMilliseconds / 1000);
  const fadeFrames = chunks.length > 1
    ? Math.min(requestedFrames, ...frameCounts.slice(0, -1), ...frameCounts.slice(1))
    : 0;
  const outputFrames = frameCounts.reduce((sum, frames) => sum + frames, 0) - fadeFrames * (chunks.length - 1);
  if (outputFrames <= 0) throw new RangeError("Crossfade leaves no audio frames to join.");

  const outputChannels = Array.from({ length: first.channels.length }, () => new Float32Array(outputFrames));
  for (let channelIndex = 0; channelIndex < first.channels.length; channelIndex++) {
    const destination = outputChannels[channelIndex]!;
    let offset = 0;

    chunks.forEach((chunk, chunkIndex) => {
      const source = chunk.channels[channelIndex]!;
      if (chunkIndex === 0 || fadeFrames === 0) {
        destination.set(source, offset);
        offset += source.length;
        return;
      }

      const overlapStart = offset - fadeFrames;
      for (let frame = 0; frame < fadeFrames; frame++) {
        const progress = (frame + 1) / (fadeFrames + 1);
        const outgoingGain = Math.cos(progress * Math.PI / 2);
        const incomingGain = Math.sin(progress * Math.PI / 2);
        destination[overlapStart + frame] =
          (destination[overlapStart + frame] ?? 0) * outgoingGain +
          (source[frame] ?? 0) * incomingGain;
      }
      destination.set(source.subarray(fadeFrames), overlapStart + fadeFrames);
      offset = overlapStart + source.length;
    });
  }

  return {
    audio: { sampleRate: first.sampleRate, channels: outputChannels },
    crossfadeFrames: fadeFrames,
    crossfadeMilliseconds: fadeFrames * 1000 / first.sampleRate,
  };
}
