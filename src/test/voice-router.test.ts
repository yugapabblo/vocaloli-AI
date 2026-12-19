import { describe, expect, it } from "vitest";

import { VoiceEngineError, type VoiceProviderCapabilities } from "@/lib/voice-engine";
import {
  createDefaultVoiceRouter,
  createVoiceRouter,
  DEFAULT_VOICE_PROVIDER_DESCRIPTORS,
  readVoiceRouteConfig,
  type VoiceProviderDescriptor,
} from "@/lib/voice-router";

const englishUsCapabilities: VoiceProviderCapabilities = {
  cloneLanguages: ["en-US"],
  synthesisLanguages: ["en-US"],
  cloneModes: ["instant"],
  professionalVoiceCloning: false,
  streaming: false,
  voiceDetails: false,
  voiceDeletion: false,
};

describe("voice provider router", () => {
  it("routes Indian English and Tamil to Sarvam instant for cloning and synthesis", () => {
    const router = createDefaultVoiceRouter();

    expect(router.resolve("en-IN", "synthesis").provider.id).toBe("sarvam-instant");
    expect(router.resolve("ta-IN", "synthesis").provider.id).toBe("sarvam-instant");
    expect(router.resolve("en-IN", "clone").provider.id).toBe("sarvam-instant");
    expect(router.resolve("ta-IN", "clone").provider.id).toBe("sarvam-instant");
  });

  it("keeps professional cloning disabled in the registered instant provider", () => {
    const provider = DEFAULT_VOICE_PROVIDER_DESCRIPTORS["sarvam-instant"]!;
    expect(provider.capabilities.professionalVoiceCloning).toBe(false);
    expect(provider.capabilities.cloneModes).toEqual(["instant"]);
  });

  it("reads provider IDs from server-side environment configuration", () => {
    expect(readVoiceRouteConfig({
      VOICE_PROVIDER_EN_IN: "sarvam-instant",
      VOICE_PROVIDER_TA_IN: "sarvam-instant",
    })).toEqual({
      "en-IN": "sarvam-instant",
      "ta-IN": "sarvam-instant",
      "en-US": "disabled",
    });
  });

  it("rejects routing Indian English or Tamil to another provider", () => {
    const router = createDefaultVoiceRouter({ VOICE_PROVIDER_EN_IN: "other-provider" });
    expect(() => router.resolve("en-IN", "synthesis")).toThrow(
      "en-IN is locked to the Sarvam instant provider",
    );
  });

  it("fails closed when an Indian language route is explicitly disabled", () => {
    const router = createDefaultVoiceRouter({ VOICE_PROVIDER_TA_IN: "disabled" });
    expect(() => router.resolve("ta-IN", "synthesis")).toThrow(VoiceEngineError);
  });

  it("fails closed for en-US while no approved provider is registered", () => {
    const router = createDefaultVoiceRouter();
    expect(() => router.resolve("en-US", "synthesis")).toThrow(
      "No configured fallback supports en-US",
    );
  });

  it("uses a fallback only when that provider advertises the requested language", () => {
    const fallback: VoiceProviderDescriptor = {
      id: "fallback-en",
      capabilities: englishUsCapabilities,
    };
    const router = createVoiceRouter({
      routes: { "en-IN": "sarvam-instant", "ta-IN": "sarvam-instant", "en-US": "missing-provider" },
      providers: { ...DEFAULT_VOICE_PROVIDER_DESCRIPTORS, "fallback-en": fallback },
      fallbackProviderId: "fallback-en",
    });

    const resolution = router.resolve("en-US", "synthesis");
    expect(resolution.provider.id).toBe("fallback-en");
    expect(resolution.usedFallback).toBe(true);
  });

  it("rejects a fallback that does not support the requested language", () => {
    const fallback = DEFAULT_VOICE_PROVIDER_DESCRIPTORS.disabled;
    const router = createVoiceRouter({
      routes: { "en-IN": "sarvam-instant", "ta-IN": "sarvam-instant", "en-US": "missing-provider" },
      providers: { disabled: fallback! },
      fallbackProviderId: "disabled",
    });
    expect(() => router.resolve("en-US", "synthesis")).toThrow("No configured fallback");
  });
});
