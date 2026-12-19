import { describe, expect, it } from "vitest";

import { decodePcmWav } from "@/lib/wav-pcm";

function makePcm16Wav(samples: readonly number[], sampleRate = 24000, channels = 1): Uint8Array {
  const blockAlign = channels * 2;
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const write = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index++) view.setUint8(offset + index, value.charCodeAt(index));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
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
  view.setUint32(40, dataSize, true);
  samples.forEach((sample, index) => view.setInt16(44 + index * 2, sample, true));
  return new Uint8Array(buffer);
}

describe("offline WAV PCM decoder", () => {
  it("decodes mono signed 16-bit PCM samples", () => {
    const decoded = decodePcmWav(makePcm16Wav([-32768, 0, 16384]));
    expect(decoded.sampleRate).toBe(24000);
    expect(decoded.channelCount).toBe(1);
    expect(decoded.bitDepth).toBe(16);
    expect(decoded.encoding).toBe("pcm");
    expect(decoded.channels[0]![0]).toBe(-1);
    expect(decoded.channels[0]![1]).toBe(0);
    expect(decoded.channels[0]![2]).toBeCloseTo(0.5, 6);
  });

  it("deinterleaves stereo frames into separate channels", () => {
    const decoded = decodePcmWav(makePcm16Wav([8192, -8192, 16384, -16384], 48000, 2));
    expect(decoded.channels).toHaveLength(2);
    expect(decoded.channels[0]![0]).toBeCloseTo(0.25, 6);
    expect(decoded.channels[1]![0]).toBeCloseTo(-0.25, 6);
    expect(decoded.channels[0]![1]).toBeCloseTo(0.5, 6);
    expect(decoded.channels[1]![1]).toBeCloseTo(-0.5, 6);
  });

  it("rejects non-WAV input and misaligned data", () => {
    expect(() => decodePcmWav(new Uint8Array(4))).toThrow("too small");
    const invalid = makePcm16Wav([0]);
    invalid[0] = 0;
    expect(() => decodePcmWav(invalid)).toThrow("RIFF/WAVE");
  });
});
