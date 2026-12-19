/**
 * Provider-neutral voice engine contract.
 *
 * This module deliberately contains no provider URLs, credentials or network
 * calls. Provider adapters belong on the server and should implement this
 * contract only after their account, age, consent and commercial-use
 * requirements have been independently satisfied.
 */

export type VoiceLanguage = "en-IN" | "ta-IN";
export type VoiceCloneMode = "instant" | "professional";

export type VoiceProviderCapabilities = {
  /** Languages the connected provider explicitly supports for cloning. */
  cloneLanguages: readonly VoiceLanguage[];
  /** Languages explicitly supported by its speech-generation endpoint. */
  synthesisLanguages: readonly VoiceLanguage[];
  cloneModes: readonly VoiceCloneMode[];
  streaming: boolean;
  voiceDetails: boolean;
  voiceDeletion: boolean;
};

export type CreateVoiceInput = {
  name: string;
  language: VoiceLanguage;
  audio: Blob;
  /** Identifier for a consent record held by the application. */
  consentRecordId: string;
};

export type VoiceProfile = {
  providerVoiceId: string;
  name: string;
  language: VoiceLanguage;
  cloneMode: VoiceCloneMode;
  createdAt?: string;
};

export type GenerateSpeechInput = {
  providerVoiceId: string;
  text: string;
  language: VoiceLanguage;
  pace?: number;
};

export type GeneratedSpeech = {
  audio: Blob;
  mimeType: string;
  sampleRate?: number;
};

export type VoiceDetailsInput = {
  providerVoiceId: string;
};

export type DeleteVoiceInput = {
  providerVoiceId: string;
};

export type StreamSpeechInput = GenerateSpeechInput;

export interface VoiceProvider {
  readonly id: string;
  readonly name: string;
  readonly capabilities: VoiceProviderCapabilities;

  createVoice(input: CreateVoiceInput): Promise<VoiceProfile>;
  generateSpeech(input: GenerateSpeechInput): Promise<GeneratedSpeech>;
  getVoiceDetails(input: VoiceDetailsInput): Promise<VoiceProfile>;
  deleteVoice(input: DeleteVoiceInput): Promise<void>;
  streamSpeech?(input: StreamSpeechInput): Promise<ReadableStream<Uint8Array>>;
}

export type VoiceEngineErrorCode =
  | "VOICE_PROVIDER_NOT_CONFIGURED"
  | "VOICE_OPERATION_UNSUPPORTED"
  | "VOICE_PROVIDER_ERROR";

export class VoiceEngineError extends Error {
  readonly code: VoiceEngineErrorCode;

  constructor(code: VoiceEngineErrorCode, message: string) {
    super(message);
    this.name = "VoiceEngineError";
    this.code = code;
  }
}

/**
 * Safe default until a provider adapter has been reviewed and enabled.
 * It deliberately cannot create or generate voices.
 */
const disabledCapabilities: VoiceProviderCapabilities = Object.freeze({
  cloneLanguages: [],
  synthesisLanguages: [],
  cloneModes: [],
  streaming: false,
  voiceDetails: false,
  voiceDeletion: false,
});

function unavailable(): never {
  throw new VoiceEngineError(
    "VOICE_PROVIDER_NOT_CONFIGURED",
    "No approved voice provider is configured for this environment.",
  );
}

export const disabledVoiceProvider: VoiceProvider = Object.freeze({
  id: "disabled",
  name: "No provider connected",
  capabilities: disabledCapabilities,
  createVoice: async (_input: CreateVoiceInput): Promise<VoiceProfile> => unavailable(),
  generateSpeech: async (_input: GenerateSpeechInput): Promise<GeneratedSpeech> => unavailable(),
  getVoiceDetails: async (_input: VoiceDetailsInput): Promise<VoiceProfile> => unavailable(),
  deleteVoice: async (_input: DeleteVoiceInput): Promise<void> => unavailable(),
  streamSpeech: async (_input: StreamSpeechInput): Promise<ReadableStream<Uint8Array>> => unavailable(),
});

/**
 * Resolve an explicitly injected, server-configured provider. Passing no
 * provider intentionally returns the disabled implementation.
 */
export function createVoiceEngine(provider?: VoiceProvider): VoiceProvider {
  return provider ?? disabledVoiceProvider;
}

/** Validate a provider response before persisting its profile in the vault. */
export function validateVoiceProfile(profile: VoiceProfile): VoiceProfile {
  if (!profile.providerVoiceId.trim()) {
    throw new VoiceEngineError("VOICE_PROVIDER_ERROR", "The provider returned an empty voice ID.");
  }
  if (!profile.name.trim()) {
    throw new VoiceEngineError("VOICE_PROVIDER_ERROR", "The provider returned an empty voice name.");
  }
  if (profile.language !== "en-IN" && profile.language !== "ta-IN") {
    throw new VoiceEngineError("VOICE_PROVIDER_ERROR", "The provider returned an unsupported language.");
  }
  if (profile.cloneMode !== "instant" && profile.cloneMode !== "professional") {
    throw new VoiceEngineError("VOICE_PROVIDER_ERROR", "The provider returned an unknown clone mode.");
  }
  return profile;
}
