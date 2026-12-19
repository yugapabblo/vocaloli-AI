/**
 * Language-based routing over the existing VoiceProvider contract.
 *
 * In this repository the only executable remote provider is Sarvam Instant.
 * en-IN and ta-IN are deliberately locked to that route. en-US has no active
 * commercial/professional provider and therefore fails closed by default.
 */
import {
  VoiceEngineError,
  type VoiceLanguage,
  type VoiceProvider,
  type VoiceProviderCapabilities,
} from "@/lib/voice-engine";

export type VoiceRouteOperation = "clone" | "synthesis";
export type VoiceProviderDescriptor = Pick<VoiceProvider, "id" | "capabilities">;
export type VoiceRouteConfig = Readonly<Record<VoiceLanguage, string>>;

const SARVAM_INSTANT_CAPABILITIES: VoiceProviderCapabilities = Object.freeze({
  cloneLanguages: ["en-IN", "ta-IN"] as const,
  synthesisLanguages: ["en-IN", "ta-IN"] as const,
  cloneModes: ["instant"] as const,
  professionalVoiceCloning: false,
  streaming: false,
  voiceDetails: true,
  voiceDeletion: true,
});

const DISABLED_CAPABILITIES: VoiceProviderCapabilities = Object.freeze({
  cloneLanguages: [],
  synthesisLanguages: [],
  cloneModes: [],
  professionalVoiceCloning: false,
  streaming: false,
  voiceDetails: false,
  voiceDeletion: false,
});

export const DEFAULT_VOICE_PROVIDER_DESCRIPTORS: Readonly<Record<string, VoiceProviderDescriptor>> = Object.freeze({
  "sarvam-instant": Object.freeze({ id: "sarvam-instant", capabilities: SARVAM_INSTANT_CAPABILITIES }),
  disabled: Object.freeze({ id: "disabled", capabilities: DISABLED_CAPABILITIES }),
});

export function readVoiceRouteConfig(
  environment: Readonly<Record<string, string | undefined>> = {},
): VoiceRouteConfig {
  return Object.freeze({
    "en-IN": environment["VOICE_PROVIDER_EN_IN"]?.trim() || "sarvam-instant",
    "ta-IN": environment["VOICE_PROVIDER_TA_IN"]?.trim() || "sarvam-instant",
    "en-US": "disabled",
  });
}

export type VoiceRouterOptions = {
  routes: VoiceRouteConfig;
  providers: Readonly<Record<string, VoiceProviderDescriptor>>;
  fallbackProviderId: string;
};

export type VoiceRouteResolution = {
  provider: VoiceProviderDescriptor;
  language: VoiceLanguage;
  operation: VoiceRouteOperation;
  usedFallback: boolean;
};

function supports(
  provider: VoiceProviderDescriptor,
  language: VoiceLanguage,
  operation: VoiceRouteOperation,
): boolean {
  const supportedLanguages = operation === "clone"
    ? provider.capabilities.cloneLanguages
    : provider.capabilities.synthesisLanguages;
  if (!supportedLanguages.includes(language)) return false;
  if (operation === "clone" && provider.capabilities.cloneModes.length === 0) return false;
  return true;
}

export function createVoiceRouter(options: VoiceRouterOptions) {
  return {
    resolve(language: VoiceLanguage, operation: VoiceRouteOperation): VoiceRouteResolution {
      const requestedProviderId = options.routes[language] || options.fallbackProviderId;

      // Indian-English and Tamil must remain on the existing instant-cloning
      // provider. Misconfiguration cannot send them to an unrelated engine.
      if (
        (language === "en-IN" || language === "ta-IN") &&
        requestedProviderId !== "sarvam-instant" &&
        requestedProviderId !== "disabled"
      ) {
        throw new VoiceEngineError(
          "VOICE_OPERATION_UNSUPPORTED",
          `${language} is locked to the Sarvam instant provider in this configuration.`,
        );
      }

      const requestedProvider = options.providers[requestedProviderId];
      if (requestedProvider && supports(requestedProvider, language, operation)) {
        return { provider: requestedProvider, language, operation, usedFallback: false };
      }

      // Fallback is explicit and capability-checked; it never silently sends a
      // language to a provider that does not advertise support.
      const fallback = options.providers[options.fallbackProviderId];
      if (fallback && supports(fallback, language, operation)) {
        return { provider: fallback, language, operation, usedFallback: true };
      }

      const reason = requestedProvider
        ? `Provider '${requestedProviderId}' does not support ${operation} for ${language}.`
        : `Provider '${requestedProviderId}' is not configured.`;
      throw new VoiceEngineError(
        "VOICE_PROVIDER_NOT_CONFIGURED",
        `${reason} No configured fallback supports ${language}; the request was not sent.`,
      );
    },
  };
}

export function createDefaultVoiceRouter(
  environment: Readonly<Record<string, string | undefined>> = {},
) {
  return createVoiceRouter({
    routes: readVoiceRouteConfig(environment),
    providers: DEFAULT_VOICE_PROVIDER_DESCRIPTORS,
    fallbackProviderId: "disabled",
  });
}
