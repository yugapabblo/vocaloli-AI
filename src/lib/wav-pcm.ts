/** Minimal RIFF/WAVE decoder for uncompressed PCM and IEEE-float WAV files. */

export type DecodedPcmWav = {
  sampleRate: number;
  channelCount: number;
  bitDepth: number;
  encoding: "pcm" | "float";
  channels: Float32Array[];
};

function fourCc(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

/** Decode common WAV sample encodings for offline benchmark inspection. */
export function decodePcmWav(input: Uint8Array): DecodedPcmWav {
  const bytes = input;
  if (bytes.byteLength < 44) throw new Error("WAV file is too small to contain a valid header.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (fourCc(view, 0) !== "RIFF" || fourCc(view, 8) !== "WAVE") {
    throw new Error("Expected a little-endian RIFF/WAVE file.");
  }

  let formatCode = 0;
  let channelCount = 0;
  let sampleRate = 0;
  let blockAlign = 0;
  let bitDepth = 0;
  let dataOffset = -1;
  let dataLength = 0;

  for (let offset = 12; offset + 8 <= bytes.byteLength;) {
    const id = fourCc(view, offset);
    const length = view.getUint32(offset + 4, true);
    const contentStart = offset + 8;
    const contentEnd = contentStart + length;
    if (contentEnd > bytes.byteLength) throw new Error(`WAV ${id} chunk extends beyond the file.`);

    if (id === "fmt ") {
      if (length < 16) throw new Error("WAV format chunk is incomplete.");
      formatCode = view.getUint16(contentStart, true);
      channelCount = view.getUint16(contentStart + 2, true);
      sampleRate = view.getUint32(contentStart + 4, true);
      blockAlign = view.getUint16(contentStart + 12, true);
      bitDepth = view.getUint16(contentStart + 14, true);
    } else if (id === "data") {
      dataOffset = contentStart;
      dataLength = length;
    }

    offset = contentEnd + (length % 2);
  }

  if (![1, 3].includes(formatCode)) {
    throw new Error(`Unsupported WAV encoding ${formatCode}; only PCM and IEEE-float WAV are supported.`);
  }
  if (channelCount < 1 || sampleRate < 1 || blockAlign < 1) {
    throw new Error("WAV format metadata is invalid.");
  }
  const encoding = formatCode === 1 ? "pcm" : "float";
  const validBitDepths = encoding === "pcm" ? [8, 16, 24, 32] : [32, 64];
  if (!validBitDepths.includes(bitDepth)) {
    throw new Error(`Unsupported ${encoding} WAV bit depth: ${bitDepth}.`);
  }
  const bytesPerSample = bitDepth / 8;
  if (blockAlign !== channelCount * bytesPerSample) {
    throw new Error("WAV block alignment does not match its channel and sample format.");
  }
  if (dataOffset < 0) throw new Error("WAV data chunk is missing.");
  if (dataLength === 0 || dataLength % blockAlign !== 0) {
    throw new Error("WAV data length is empty or not aligned to complete sample frames.");
  }

  const frameCount = dataLength / blockAlign;
  const channels = Array.from({ length: channelCount }, () => new Float32Array(frameCount));

  for (let frame = 0; frame < frameCount; frame++) {
    for (let channel = 0; channel < channelCount; channel++) {
      const offset = dataOffset + frame * blockAlign + channel * bytesPerSample;
      let sample: number;
      if (encoding === "float") {
        sample = bitDepth === 32 ? view.getFloat32(offset, true) : view.getFloat64(offset, true);
      } else if (bitDepth === 8) {
        sample = (view.getUint8(offset) - 128) / 128;
      } else if (bitDepth === 16) {
        sample = view.getInt16(offset, true) / 32768;
      } else if (bitDepth === 24) {
        let value = view.getUint8(offset) | (view.getUint8(offset + 1) << 8) | (view.getUint8(offset + 2) << 16);
        if (value & 0x800000) value |= 0xff000000;
        sample = value / 8388608;
      } else {
        sample = view.getInt32(offset, true) / 2147483648;
      }

      if (!Number.isFinite(sample)) throw new Error("WAV contains a non-finite audio sample.");
      channels[channel]![frame] = Math.max(-1, Math.min(1, sample));
    }
  }

  return { sampleRate, channelCount, bitDepth, encoding, channels };
}
