import { describe, expect, it } from "vitest";

import {
  createVoiceEngine,
  disabledVoiceProvider,
  requireProfessionalVoiceOperations,
  validateVoiceProfile,
  VoiceEngineError,
  type VoiceProvider,
} from "@/lib/voice-engine";

describe("provider-neutral voice engine", () => {
  it("defaults to a disabled provider with no advertised cloning capability", () => {
    const engine = createVoiceEngine();

    expect(engine.id).toBe("disabled");
    expect(engine.capabilities.cloneLanguages).toEqual([]);
    expect(engine.capabilities.cloneModes).toEqual([]);
    expect(engine.capabilities.professionalVoiceCloning).toBe(false);
    expect(engine.capabilities.streaming).toBe(false);
  });

  it("refuses professional operations while the provider is disabled", () => {
    expect(() => requireProfessionalVoiceOperations(disabledVoiceProvider)).toThrow(
      "Professional voice cloning is not configured",
    );
  });

  it("does not call a provider when cloning is not configured", async () => {
    await expect(
      disabledVoiceProvider.createVoice({
        name: "Test voice",
        language: "en-IN",
        audio: new Blob(["test"], { type: "audio/wav" }),
        consentRecordId: "consent-test",
      }),
    ).rejects.toMatchObject({
      name: "VoiceEngineError",
      code: "VOICE_PROVIDER_NOT_CONFIGURED",
    });
  });

  it("does not call a provider when speech generation is not configured", async () => {
    await expect(
      createVoiceEngine().generateSpeech({
        providerVoiceId: "voice-test",
        text: "Hello.",
        language: "en-IN",
      }),
    ).rejects.toBeInstanceOf(VoiceEngineError);
  });

  it("accepts an explicitly injected provider without changing the default", () => {
    const fakeProvider = {
      ...disabledVoiceProvider,
      id: "test-provider",
      name: "Test provider",
    } satisfies VoiceProvider;

    expect(createVoiceEngine(fakeProvider)).toBe(fakeProvider);
    expect(createVoiceEngine().id).toBe("disabled");
  });

  it("rejects a provider profile with an empty voice ID", () => {
    expect(() =>
      validateVoiceProfile({
        providerVoiceId: " ",
        name: "Test",
        language: "en-IN",
        cloneMode: "professional",
      }),
    ).toThrow("empty voice ID");
  });

  it("rejects a provider profile with an empty name", () => {
    expect(() =>
      validateVoiceProfile({
        providerVoiceId: "voice-123",
        name: " ",
        language: "ta-IN",
        cloneMode: "instant",
      }),
    ).toThrow("empty voice name");
  });

  it("accepts a valid English professional voice profile", () => {
    const profile = {
      providerVoiceId: "voice-123",
      name: "Narrator",
      language: "en-IN" as const,
      cloneMode: "professional" as const,
    };

    expect(validateVoiceProfile(profile)).toEqual(profile);
  });
});
