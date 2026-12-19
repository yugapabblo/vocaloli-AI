/** Interfaces keep local evaluation backends replaceable without changing scoring. */

export type BenchmarkLanguage = "en-IN" | "ta-IN";

export type SpeechToTextRequest = {
  caseId: string;
  language: BenchmarkLanguage;
  audioPath: string;
};

export type SpeechToTextResult = {
  caseId: string;
  text: string;
  detectedLanguage?: string;
  languageProbability?: number;
};

export interface SpeechToTextProvider {
  readonly id: string;
  transcribeBatch(requests: readonly SpeechToTextRequest[]): Promise<readonly SpeechToTextResult[]>;
}

export type SpeakerSimilarityRequest = {
  referenceAudioPath: string;
  generatedAudioPaths: readonly string[];
};

export type SpeakerSimilarityResult = {
  audioPath: string;
  cosineSimilarity: number;
};

export interface SpeakerEmbeddingProvider {
  readonly id: string;
  compareBatch(request: SpeakerSimilarityRequest): Promise<readonly SpeakerSimilarityResult[]>;
}
