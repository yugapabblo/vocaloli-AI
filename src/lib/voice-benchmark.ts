/**
 * Fixed multilingual speech-quality benchmark prompts.
 *
 * Use the exact same prompt, language and generation settings when comparing
 * speech engines. This suite evaluates pronunciation, naturalness, prosody,
 * consistency and audible artifacts; it does not measure speaker identity or
 * prove that one voice sounds like a particular person.
 */

export type VoiceBenchmarkLanguage = "ta-IN" | "en-IN";
export type VoiceBenchmarkCategory =
  | "phoneme-contrast"
  | "vowel-length"
  | "prosody"
  | "code-switching"
  | "numbers-and-dates"
  | "long-form";

export type VoiceBenchmarkCase = {
  id: string;
  language: VoiceBenchmarkLanguage;
  category: VoiceBenchmarkCategory;
  title: string;
  text: string;
  evaluates: string;
};

export const VOICE_BENCHMARK_CASES: readonly VoiceBenchmarkCase[] = [
  {
    id: "ta-phoneme-contrast",
    language: "ta-IN",
    category: "phoneme-contrast",
    title: "Tamil consonant distinctions",
    text: "வாழை, வாளை, வாலை ஆகிய மூன்று சொற்களிலும் ல, ள, ழ ஒலிகள் வேறுபடுகின்றன.",
    evaluates: "Clear distinction between ல, ள and ழ without flattening them into one sound.",
  },
  {
    id: "ta-vowel-length",
    language: "ta-IN",
    category: "vowel-length",
    title: "Tamil vowel length",
    text: "கல், கால், புலி, புளி ஆகிய சொற்களைத் தெளிவாகச் சொல்லுங்கள்.",
    evaluates: "Short and long vowels, plus the difference between ல and ள.",
  },
  {
    id: "ta-r-rra",
    language: "ta-IN",
    category: "phoneme-contrast",
    title: "Tamil ர and ற",
    text: "அறம், அரம், மரம், மறம் ஆகிய சொற்களில் ர, ற வேறுபாட்டைக் கவனியுங்கள்.",
    evaluates: "The contrast between ர and ற in connected speech.",
  },
  {
    id: "ta-prosody",
    language: "ta-IN",
    category: "prosody",
    title: "Tamil questions and emphasis",
    text: "நீங்கள் இன்று வருகிறீர்களா? வந்தால், முதலில் என்ன பேசலாம்! ஆமாம், தொடங்கலாம்.",
    evaluates: "Question intonation, a natural pause, and controlled emphasis.",
  },
  {
    id: "ta-code-switch",
    language: "ta-IN",
    category: "code-switching",
    title: "Tamil and English code-switching",
    text: "இன்று meeting முடிந்ததும், project update-ஐ email-ல் அனுப்புகிறேன்.",
    evaluates: "Natural transitions between Tamil and common English terms.",
  },
  {
    id: "ta-numbers",
    language: "ta-IN",
    category: "numbers-and-dates",
    title: "Tamil numbers, time and date",
    text: "நாளை காலை 8.30 மணிக்கு சந்திப்பு தொடங்கும். மொத்தத் தொகை ₹1,275.50; கடைசி தேதி 21 டிசம்பர் 2026.",
    evaluates: "Readable time, currency, decimal and date pronunciation.",
  },
  {
    id: "ta-long-form",
    language: "ta-IN",
    category: "long-form",
    title: "Tamil long-form narration",
    text: "மாலை நேரத்தில் மழை மெதுவாக நின்றது. தெருவோர மரங்களிலிருந்து விழுந்த நீர்த்துளிகள் மண்ணில் சிறிய வட்டங்களை உருவாக்கின. அந்த அமைதியான சூழலில், அவசரமின்றி நடந்துசெல்வது ஒரு இனிய அனுபவமாக இருந்தது.",
    evaluates: "Stable pacing, phrase grouping, breath-like pauses and consistency across a longer passage.",
  },
  {
    id: "en-clarity",
    language: "en-IN",
    category: "phoneme-contrast",
    title: "English consonant clarity",
    text: "The thoughtful technician checked the thick blue thread, then placed three small switches beside the silver desk.",
    evaluates: "Consonant clarity, clusters and intelligibility at a natural pace.",
  },
  {
    id: "en-prosody",
    language: "en-IN",
    category: "prosody",
    title: "English dialogue and expression",
    text: "“Are we ready to begin?” Maya asked. “Almost,” Arun replied. “Give me one more minute, and we can start.”",
    evaluates: "Dialogue rhythm, question intonation and pauses around punctuation.",
  },
  {
    id: "en-numbers",
    language: "en-IN",
    category: "numbers-and-dates",
    title: "English numbers and Indian currency",
    text: "The meeting starts at 8:30 a.m. on 21 December 2026. The total is ₹1,275.50, including the delivery charge.",
    evaluates: "Time, date, decimal and Indian currency reading.",
  },
  {
    id: "en-long-form",
    language: "en-IN",
    category: "long-form",
    title: "English long-form narration",
    text: "As the city slowly settled into the evening, the last buses moved through the busy streets. Shops switched on their lights, people finished their journeys home, and the noise of the day gradually gave way to a calmer rhythm.",
    evaluates: "Consistent voice, natural phrasing, pacing and sentence-to-sentence flow.",
  },
] as const;

export const VOICE_QUALITY_DIMENSIONS = [
  "pronunciation",
  "naturalness",
  "prosody",
  "consistency",
  "artifactControl",
] as const;

export type VoiceQualityDimension = (typeof VOICE_QUALITY_DIMENSIONS)[number];
export type VoiceQualityRatings = Partial<Record<VoiceQualityDimension, number>>;

/**
 * Return a 1–5 average only when every dimension has a valid whole-number
 * rating. Missing or invalid ratings return null rather than a misleading score.
 */
export function calculateVoiceQualityScore(
  ratings: VoiceQualityRatings,
): number | null {
  const scores = VOICE_QUALITY_DIMENSIONS.map((dimension) => ratings[dimension]);

  if (
    scores.some(
      (score) =>
        typeof score !== "number" ||
        !Number.isInteger(score) ||
        score < 1 ||
        score > 5,
    )
  ) {
    return null;
  }

  const total = scores.reduce((sum, score) => sum + (score ?? 0), 0);
  return Math.round((total / VOICE_QUALITY_DIMENSIONS.length) * 100) / 100;
}
