import { describe, expect, it } from "vitest";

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

  it("enables Sarvam transcription verification for generated speech", () => {
    const form = speechForm({ voice_id: "svc-abc", text: "Hello, this is my voice.", language_code: "en-IN" });
    expect(form.get("enable_qc")).toBe("true");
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
