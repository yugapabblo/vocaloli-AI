/**
 * Provider-neutral voice engine contract.
 *
 * Provider adapters belong on the server and should implement this contract
 * only after the operator is eligible under provider terms and all consent,
 * privacy, commercial-use and deployment requirements are satisfied.
 *
 * This file intentionally contains no provider URLs, credentials or network
 * calls. The default provider remains disabled.
 */

export type VoiceLanguage = "en-IN" | "en-US" | "ta-IN";
export type VoiceCloneMode = "instant" | "professional";

export type VoiceProviderCapabilities = {
  /** Languages the connected provider explicitly supports for cloning. */
  cloneLanguages: readonly VoiceLanguage[];
  /** Languages explicitly supported by its speech-generation endpoint. */
  synthesisLanguages: readonly VoiceLanguage[];
  cloneModes: readonly VoiceCloneMode[];
  professionalVoiceCloning: boolean;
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

export type ProfessionalVoiceState =
  | "draft"
  | "queued"
  | "training"
  | "ready"
  | "failed";

export type ProfessionalVoiceSample = {
  file: Blob;
  fileName: string;
  mimeType: string;
  /** Duration measured from decoded audio, not inferred from the file name. */
  durationSeconds: number;
};

export type CreateProfessionalVoiceDraftInput = {
  name: string;
  language: VoiceLanguage;
  description?: string;
  /** Must reference a valid, current consent record on the server. */
  consentRecordId: string;
};

export type ProfessionalVoiceDraft = {
  draftId: string;
  name: string;
  language: VoiceLanguage;
  state: ProfessionalVoiceState;
};

export type UploadProfessionalVoiceSamplesInput = {
  draftId: string;
  samples: readonly ProfessionalVoiceSample[];
};

export type ProfessionalVoiceSampleCheck = {
  completed: boolean;
  blocksTraining: boolean;
  issues: readonly string[];
  excludedSampleIds?: readonly string[];
};

export type ProfessionalVoiceTrainingStatus = {
  draftId: string;
  state: ProfessionalVoiceState;
  /** Provider voice ID is populated only after training is ready. */
  providerVoiceId?: string;
  errorMessage?: string;
  updatedAt?: string;
};

export interface ProfessionalVoiceOperations {
  createDraft(input: CreateProfessionalVoiceDraftInput): Promise<ProfessionalVoiceDraft>;
  uploadSamples(input: UploadProfessionalVoiceSamplesInput): Promise<void>;
  checkSamples(input: { draftId: string }): Promise<ProfessionalVoiceSampleCheck>;
  startTraining(input: { draftId: string }): Promise<void>;
  getTrainingStatus(input: { draftId: string }): Promise<ProfessionalVoiceTrainingStatus>;
  deleteDraft(input: { draftId: string }): Promise<void>;
}

export interface VoiceProvider {
  readonly id: string;
  readonly name: string;
  readonly capabilities: VoiceProviderCapabilities;
  /** Omitted until a professional-cloning adapter is approved and implemented. */
  readonly professional?: ProfessionalVoiceOperations;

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

const disabledCapabilities: VoiceProviderCapabilities = Object.freeze({
  cloneLanguages: [],
  synthesisLanguages: [],
  cloneModes: [],
  professionalVoiceCloning: false,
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

/** Passing no provider intentionally selects the fail-closed implementation. */
export function createVoiceEngine(provider?: VoiceProvider): VoiceProvider {
  return provider ?? disabledVoiceProvider;
}

export function requireProfessionalVoiceOperations(
  provider: VoiceProvider,
): ProfessionalVoiceOperations {
  if (!provider.capabilities.professionalVoiceCloning || !provider.professional) {
    throw new VoiceEngineError(
      "VOICE_OPERATION_UNSUPPORTED",
      "Professional voice cloning is not configured for this provider.",
    );
  }

  return provider.professional;
}

/** Validate a provider response before persisting its profile in the vault. */
export function validateVoiceProfile(profile: VoiceProfile): VoiceProfile {
  if (!profile.providerVoiceId.trim()) {
    throw new VoiceEngineError("VOICE_PROVIDER_ERROR", "The provider returned an empty voice ID.");
  }
  if (!profile.name.trim()) {
    throw new VoiceEngineError("VOICE_PROVIDER_ERROR", "The provider returned an empty voice name.");
  }
  if (profile.language !== "en-IN" && profile.language !== "en-US" && profile.language !== "ta-IN") {
    throw new VoiceEngineError("VOICE_PROVIDER_ERROR", "The provider returned an unsupported language.");
  }
  if (profile.cloneMode !== "instant" && profile.cloneMode !== "professional") {
    throw new VoiceEngineError("VOICE_PROVIDER_ERROR", "The provider returned an unknown clone mode.");
  }
  return profile;
}
