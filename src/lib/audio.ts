/** Encode mono Float32 samples to a 16-bit PCM WAV blob. */
export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const write = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([view], { type: "audio/wav" });
}

/** Mock TTS: builds a speech-like hum whose length follows the text and speed. */
export function synthesizeMock(text: string, speed: number, stability: number) {
  const sampleRate = 22050;
  const syllables = Math.max(4, Math.round(text.trim().length / 2.5));
  const sylDur = 0.18 / speed;
  const total = Math.min(30, syllables * sylDur + 0.4);
  const n = Math.floor(total * sampleRate);
  const out = new Float32Array(n);
  let seed = text.length * 9301 + 49297;
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const jitter = 1 - stability;
  let phase = 0;
  for (let s = 0; s < syllables; s++) {
    const start = Math.floor((0.2 + s * sylDur) * sampleRate);
    const len = Math.floor(sylDur * sampleRate * 0.85);
    const pitch = 140 + rand() * 60 * (0.4 + jitter);
    const gap = rand() < 0.12;
    for (let i = 0; i < len && start + i < n; i++) {
      if (gap) break;
      const t = i / len;
      const env = Math.sin(Math.PI * t) ** 1.5;
      const f = pitch * (1 + 0.05 * Math.sin(t * 6) + jitter * 0.03 * (rand() - 0.5));
      phase += (2 * Math.PI * f) / sampleRate;
      const v =
        Math.sin(phase) * 0.5 + Math.sin(phase * 2) * 0.25 + Math.sin(phase * 3) * 0.12 + (rand() - 0.5) * 0.04;
      out[start + i] = v * env * 0.5;
    }
  }
  return encodeWav(out, sampleRate);
}

/** Reduce a decoded audio blob to N normalized peak bars. */
export async function getPeaks(blob: Blob, bars = 80): Promise<number[]> {
  const Ctx = window.AudioContext;
  const ctx = new Ctx();
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const data = buf.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / bars));
    const peaks: number[] = [];
    for (let b = 0; b < bars; b++) {
      let max = 0;
      for (let i = b * step; i < (b + 1) * step && i < data.length; i++) max = Math.max(max, Math.abs(data[i] ?? 0));
      peaks.push(max);
    }
    const top = Math.max(...peaks, 0.01);
    return peaks.map((p) => p / top);
  } finally {
    void ctx.close();
  }
}

export type VoiceSampleReport = {
  durationSeconds: number;
  estimatedSpeechSeconds: number;
  speechRatio: number;
  rmsDbfs: number;
  peakDbfs: number;
  clippedPercent: number;
  canClone: boolean;
  warnings: string[];
};

/**
 * Inspect the reference clip before sending it for cloning.
 * This is a client-side preflight estimate; Sarvam performs the authoritative
 * speech, noise, duration and clipping checks during voice creation.
 */
export async function inspectVoiceSample(blob: Blob): Promise<VoiceSampleReport> {
  const ctx = new window.AudioContext();

  try {
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
    const frameSize = Math.max(1, Math.floor(audio.sampleRate * 0.01));
    let sumSquares = 0;
    let sampleCount = 0;
    let peak = 0;
    let clippedSamples = 0;
    let activeFrames = 0;
    const channelData = Array.from(
      { length: audio.numberOfChannels },
      (_, channel) => audio.getChannelData(channel),
    );

    const analysisLength = Math.min(audio.length, Math.floor(audio.sampleRate * 60));
    for (let frameStart = 0; frameStart < analysisLength; frameStart += frameSize) {
      const frameEnd = Math.min(analysisLength, frameStart + frameSize);
      let frameSquares = 0;
      let frameCount = 0;

      for (const channel of channelData) {
        for (let i = frameStart; i < frameEnd; i++) {
          const value = channel[i] ?? 0;
          const absolute = Math.abs(value);
          sumSquares += value * value;
          frameSquares += value * value;
          sampleCount++;
          frameCount++;
          if (absolute > peak) peak = absolute;
          if (absolute >= 0.995) clippedSamples++;
        }
      }

      const frameRms = Math.sqrt(frameSquares / Math.max(1, frameCount));
      if (frameRms >= 0.006) activeFrames++;
    }

    // Sarvam accepts longer clips but only uses the first 60 seconds.
    const originalDurationSeconds = audio.duration;
    const durationSeconds = Math.min(originalDurationSeconds, 60);
    const frameDuration = frameSize / audio.sampleRate;
    const estimatedSpeechSeconds = Math.min(
      durationSeconds,
      activeFrames * frameDuration,
    );
    const speechRatio = estimatedSpeechSeconds / Math.max(durationSeconds, 0.001);
    const rms = Math.sqrt(sumSquares / Math.max(1, sampleCount));
    const rmsDbfs = 20 * Math.log10(Math.max(rms, 1e-8));
    const peakDbfs = 20 * Math.log10(Math.max(peak, 1e-8));
    const clippedPercent = (clippedSamples / Math.max(1, sampleCount)) * 100;
    const warnings: string[] = [];

    if (durationSeconds < 5) {
      warnings.push("Record at least 5 seconds. A 10–15 second sample is recommended.");
    }
    if (estimatedSpeechSeconds < 4 || speechRatio < 0.4) {
      warnings.push("Speak continuously for a little longer and avoid long silent gaps.");
    }
    if (rmsDbfs < -23) {
      warnings.push("The recording level is below Sarvam's recommended range (about -23 to -18 dBFS RMS). Speak a little closer or raise microphone input slightly.");
    } else if (rmsDbfs > -18) {
      warnings.push("The recording level is above Sarvam's recommended range (about -23 to -18 dBFS RMS). Lower microphone input slightly.");
    }
    if (peakDbfs > -3) {
      warnings.push("Peaks are above Sarvam's recommended -3 dBFS headroom. Reduce microphone input slightly.");
    }
    if (clippedPercent > 1) {
      warnings.push("The recording appears clipped. Move slightly farther from the microphone and record again.");
    }
    if (rmsDbfs <= -55) {
      warnings.push("The recording is almost silent. Check microphone input and record again.");
    }
    if (originalDurationSeconds > 60) {
      warnings.push("Only the first 60 seconds will be used for voice creation.");
    }

    const canClone =
      durationSeconds >= 5 &&
      estimatedSpeechSeconds >= 4 &&
      speechRatio >= 0.4 &&
      clippedPercent <= 1 &&
      rmsDbfs > -55;

    return {
      durationSeconds,
      estimatedSpeechSeconds,
      speechRatio,
      rmsDbfs,
      peakDbfs,
      clippedPercent,
      canClone,
      warnings,
    };
  } finally {
    void ctx.close();
  }
}

/** Decode an uploaded/recorded clip and normalize its container to mono 24 kHz PCM WAV. */
export async function toWav(blob: Blob): Promise<Blob> {
  const decodeContext = new window.AudioContext();

  try {
    const sourceBuffer = await decodeContext.decodeAudioData(await blob.arrayBuffer());
    const targetSampleRate = 24000;
    // Keep the upload small and match Sarvam's 60-second processing window.
    const usableDuration = Math.min(sourceBuffer.duration, 60);
    const frameCount = Math.max(1, Math.ceil(usableDuration * targetSampleRate));
    const offlineContext = new OfflineAudioContext(1, frameCount, targetSampleRate);
    const source = offlineContext.createBufferSource();

    source.buffer = sourceBuffer;
    source.connect(offlineContext.destination);
    source.start(0);

    const rendered = await offlineContext.startRendering();
    return encodeWav(rendered.getChannelData(0), targetSampleRate);
  } finally {
    void decodeContext.close();
  }
}

/** Turn a base64 string returned by Sarvam in WAV format into an audio blob. */
export function base64ToWav(b64: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: "audio/wav" });
}

/** Turn a base64 MP3 string into an audio blob for legacy callers. */
export function base64ToMp3(b64: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: "audio/mpeg" });
}


/** Encode an AudioBuffer as interleaved 16-bit PCM WAV without collapsing stereo. */
export function encodeAudioBufferWav(audio: AudioBuffer): Blob {
  const channels = audio.numberOfChannels;
  const frames = audio.length;
  const sampleRate = audio.sampleRate;
  const blockAlign = channels * 2;
  const dataBytes = frames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const write = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };

  write(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, dataBytes, true);

  const channelData = Array.from({ length: channels }, (_, channel) => audio.getChannelData(channel));
  let offset = 44;
  for (let frame = 0; frame < frames; frame++) {
    for (let channel = 0; channel < channels; channel++) {
      const value = Math.max(-1, Math.min(1, channelData[channel]?.[frame] ?? 0));
      view.setInt16(offset, value < 0 ? value * 0x8000 : value * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}

/**
 * Apply a light broadcast-style voice polish to generated speech.
 * This is intentionally subtle: it improves intelligibility and level without
 * trying to remove room noise from an already-generated clean TTS signal.
 */
export async function enhanceGeneratedVoice(blob: Blob): Promise<Blob> {
  const decodeContext = new window.AudioContext();
  try {
    const decoded = await decodeContext.decodeAudioData(await blob.arrayBuffer());
    const sampleRate = decoded.sampleRate;
    const frameCount = decoded.length;
    const offline = new OfflineAudioContext(decoded.numberOfChannels, frameCount, sampleRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;

    const highPass = offline.createBiquadFilter();
    highPass.type = "highpass";
    highPass.frequency.value = 75;
    highPass.Q.value = 0.707;

    const warmthCut = offline.createBiquadFilter();
    warmthCut.type = "peaking";
    warmthCut.frequency.value = 280;
    warmthCut.Q.value = 0.9;
    warmthCut.gain.value = -1.5;

    const presence = offline.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 3600;
    presence.Q.value = 0.85;
    presence.gain.value = 1.8;

    const compressor = offline.createDynamicsCompressor();
    compressor.threshold.value = -21;
    compressor.knee.value = 18;
    compressor.ratio.value = 2.2;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.16;

    source.connect(highPass);
    highPass.connect(warmthCut);
    warmthCut.connect(presence);
    presence.connect(compressor);
    compressor.connect(offline.destination);
    source.start(0);

    const rendered = await offline.startRendering();
    const channelData = Array.from(
      { length: rendered.numberOfChannels },
      (_, channel) => rendered.getChannelData(channel),
    );
    let peak = 0;
    for (const data of channelData) {
      for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i] ?? 0));
    }
    const targetPeak = Math.pow(10, -1 / 20);
    const gain = peak > 0 ? Math.min(2, targetPeak / peak) : 1;
    for (const data of channelData) {
      for (let i = 0; i < data.length; i++) data[i] = (data[i] ?? 0) * gain;
    }
    return encodeAudioBufferWav(rendered);
  } finally {
    void decodeContext.close();
  }
}
