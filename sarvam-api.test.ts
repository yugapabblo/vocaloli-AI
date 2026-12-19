import { describe, expect, it } from "vitest";

import { base64ToWav, encodeAudioBufferWav } from "@/lib/audio";
import { MAX_TEXT, speechForm, unwrap } from "@/lib/sarvam.functions";

describe("Sarvam voice API", () => {
  it("finds the voice id in the nested create-voice response", () => {
    const json = { status: "success", data: { voice_id: "svc-abc", status: "saved" } };
    expect(unwrap(json)["voice_id"]).toBe("svc-abc");
  });

  it("finds the voice id when the response is flat", () => {
    expect(unwrap({ voice_id: "svc-abc" })["voice_id"]).toBe("svc-abc");
  });

  it("keeps the speak limit at the 1000 character cap the API enforces", () => {
    expect(MAX_TEXT).toBe(1000);
  });

  it("requests uncompressed WAV and enables transcription and silence checks", () => {
    const form = speechForm({ voice_id: "svc-abc", text: "Hello, this is my voice.", language_code: "en-IN" });
    expect(form.get("output_audio_codec")).toBe("wav");
    expect(form.get("enable_qc")).toBe("true");
    expect(form.get("enable_vad")).toBe("true");
    expect(form.get("enable_text_normalization")).toBe("true");
  });

  it("allows QC and text normalization to be varied while preserving true defaults", () => {
    const disabled = speechForm({
      voice_id: "svc-abc",
      text: "Hello.",
      language_code: "en-IN",
      enable_qc: false,
      enable_text_normalization: false,
    });
    expect(disabled.get("enable_qc")).toBe("false");
    expect(disabled.get("enable_text_normalization")).toBe("false");

    const enabled = speechForm({
      voice_id: "svc-abc",
      text: "Hello.",
      language_code: "en-IN",
      enable_qc: true,
      enable_text_normalization: true,
    });
    expect(enabled.get("enable_qc")).toBe("true");
    expect(enabled.get("enable_text_normalization")).toBe("true");
  });

  it("encodes both channels in the WAV file without downmixing", () => {
    const left = new Float32Array([-1, 0.5]);
    const right = new Float32Array([1, -0.5]);
    const audioBuffer = {
      numberOfChannels: 2,
      length: 2,
      sampleRate: 22050,
      getChannelData: (channel: number) => (channel === 0 ? left : right),
    } as unknown as AudioBuffer;

    const wav = encodeAudioBufferWav(audioBuffer);
    return wav.arrayBuffer().then((bytes) => {
      const view = new DataView(bytes);
      expect(String.fromCharCode(...new Uint8Array(bytes, 0, 4))).toBe("RIFF");
      expect(view.getUint16(22, true)).toBe(2);
      expect(view.getUint32(24, true)).toBe(22050);
      expect(view.getUint16(32, true)).toBe(4);
      expect(view.getInt16(44, true)).toBe(-32768);
      expect(view.getInt16(46, true)).toBe(32767);
      expect(view.getInt16(48, true)).toBe(16383);
      expect(view.getInt16(50, true)).toBe(-16384);
    });
  });

  it("wraps Sarvam WAV payloads in the correct MIME type", () => {
    expect(base64ToWav("UklGRg==").type).toBe("audio/wav");
  });

  it.each([
    { text: "Hello, this is my voice.", language_code: "en-IN" as const },
    { text: "வணக்கம்! இது என் குரல்.", language_code: "ta-IN" as const },
  ])("sends the exact requested words for $language_code", ({ text, language_code }) => {
    const form = speechForm({ voice_id: "svc-abc", text, language_code, pace: 1 });
    expect(form.get("text")).toBe(text);
    expect(form.get("language_code")).toBe(language_code);
    expect(form.get("pace")).toBe("1");
  });
});
