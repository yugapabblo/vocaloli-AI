import { describe, expect, it } from "vitest";

import {
  normalizeSpeechText,
  splitTextIntoChunks,
  TEXT_FRONT_END_CONFIG,
} from "@/lib/text-front-end";

describe("speech text front-end", () => {
  it("normalizes whitespace and Tamil numeral code points without changing words", () => {
    expect(normalizeSpeechText("  வணக்கம்\u00a0உலகம் ௧௨௩  ", "ta-IN")).toBe("வணக்கம் உலகம் 123");
  });

  it("expands Indian day/month/year dates with English month names", () => {
    expect(normalizeSpeechText("Meeting: 21/12/2026", "en-IN")).toBe("Meeting: 21 December 2026");
  });

  it("expands ISO dates with Tamil month names", () => {
    expect(normalizeSpeechText("தேதி 2026-12-19", "ta-IN")).toBe("தேதி 19 டிசம்பர் 2026");
  });

  it("spells out Indian currency and percentages while preserving code-mixed words", () => {
    expect(normalizeSpeechText("Project cost ₹1,275.50; progress 50%.", "en-IN"))
      .toBe("Project cost 1,275 rupees 50 paise; progress 50 percent.");
    expect(normalizeSpeechText("Fee ₹1.5", "en-IN")).toBe("Fee 1 rupees 50 paise");
    expect(normalizeSpeechText("மொத்தம் ₹1,275.50; முன்னேற்றம் 50%.", "ta-IN"))
      .toBe("மொத்தம் 1,275 ரூபாய் 50 பைசா; முன்னேற்றம் 50 சதவீதம்.");
  });

  it("keeps mixed Tamil and English text readable", () => {
    const input = "இன்று meeting முடிந்ததும், project update-ஐ email-ல் அனுப்புகிறேன்.";
    expect(normalizeSpeechText(input, "ta-IN")).toBe(input);
  });

  it("does not split decimals or abbreviated tokens at an internal dot", () => {
    expect(splitTextIntoChunks("The value is 12.5 percent, e.g. for this test.", 30)).toEqual([
      "The value is 12.5 percent,",
      "e.g. for this test.",
    ]);
  });

  it("does not split normal sentences when the combined text fits", () => {
    expect(splitTextIntoChunks("First sentence. Second sentence!", 950)).toEqual([
      "First sentence. Second sentence!",
    ]);
  });

  it("prefers sentence boundaries when the limit is reached", () => {
    const text = "First sentence. Second sentence. Third sentence.";
    const chunks = splitTextIntoChunks(text, 18);
    expect(chunks).toEqual(["First sentence.", "Second sentence.", "Third sentence."]);
  });

  it("splits oversized sentences at spaces and never exceeds the UTF-16 limit", () => {
    const text = `${"தமிழ் ".repeat(160)}. Done.`;
    const chunks = splitTextIntoChunks(text, 100);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 100)).toBe(true);
    expect(chunks.join(" ").replace(/\s+/gu, " ").trim()).toContain("Done.");
  });

  it("splits an unbroken oversized token without dropping characters", () => {
    const token = "க".repeat(101);
    const chunks = splitTextIntoChunks(token, 40);
    expect(chunks.every((chunk) => chunk.length <= 40)).toBe(true);
    expect(chunks.join("")).toBe(token);
  });

  it("handles blank input and validates the maximum chunk size", () => {
    expect(splitTextIntoChunks("  ")).toEqual([]);
    expect(() => splitTextIntoChunks("x", 0)).toThrow("Chunk size");
    expect(() => splitTextIntoChunks("x", TEXT_FRONT_END_CONFIG.providerMaximumCharacters + 1)).toThrow("Chunk size");
  });
});
