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
  {
    id: "en-chunk-join",
    language: "en-IN",
    category: "long-form",
    title: "English multi-chunk narration",
    text: "On a quiet evening, a small group of neighbours gathered in the community garden to plan the next season. They began by checking the beds, loosening the soil, and making a simple list of herbs and vegetables that would grow well in the available sunlight. One person suggested planting tomatoes near the south wall, while another proposed mint and coriander in separate containers so that their roots would not spread into nearby beds. They discussed a watering schedule, the best time to collect rainwater, and how to keep the narrow paths clear for older residents. Nobody rushed the conversation. Each suggestion was heard, practical questions were answered, and the plan slowly became something everyone could help with. Before leaving, they labelled the seed trays, stacked the tools under the sheltered bench, and agreed to meet again the following weekend. A light breeze moved through the trees as the garden lights came on. The work ahead would take patience, but the group felt encouraged because every small task had a clear place in the shared plan. The next morning, they would check the weather forecast, prepare the compost, and begin with the beds closest to the water tap.",
    evaluates: "A controlled >900-character sample for chunk joins, consistent pace and long-form voice stability.",
  },
  {
    id: "ta-chunk-join",
    language: "ta-IN",
    category: "long-form",
    title: "Tamil multi-chunk narration",
    text: "ஒரு அமைதியான மாலை நேரத்தில், அக்கம் பக்கத்தில் வசிக்கும் சிலர் ஒன்றாகச் சேர்ந்து சமூகத் தோட்டத்தின் அடுத்த பருவத்திற்கான திட்டத்தைப் பற்றி பேசினர். முதலில் அவர்கள் செடிகள் வளர்க்கும் பாத்திகளைச் சரிபார்த்து, மண்ணை மெதுவாகத் தளர்த்தி, கிடைக்கும் சூரிய ஒளிக்கு ஏற்ற காய்கறிகள் மற்றும் கீரைகளின் பட்டியலைத் தயாரித்தனர். தெற்குப் பக்கச் சுவருக்கு அருகில் தக்காளி வளர்க்கலாம் என்று ஒருவர் கூறினார். புதினா மற்றும் கொத்தமல்லியைத் தனித்தனி தொட்டிகளில் வளர்த்தால் அவற்றின் வேர்கள் மற்ற பாத்திகளுக்குள் பரவாது என்று இன்னொருவர் விளக்கினார். மழைநீரை எப்போது சேகரிப்பது, செடிகளுக்கு எந்த நேரத்தில் தண்ணீர் ஊற்றுவது, வயதானவர்கள் எளிதாக நடந்து செல்லும் வகையில் பாதைகளை எப்படித் தெளிவாக வைத்திருப்பது என்பதையும் அவர்கள் விவாதித்தனர். யாரும் அவசரப்படவில்லை. ஒவ்வொருவரின் கருத்தும் கவனமாகக் கேட்கப்பட்டது; நடைமுறைக்கு ஏற்ற கேள்விகளுக்கு பதில் கிடைத்தது; இறுதியில் அனைவரும் பங்களிக்கக்கூடிய ஒரு திட்டம் உருவானது. செல்லும் முன் விதைத் தட்டுகளில் பெயர்களை ஒட்டினர், தோட்டக் கருவிகளை மூடிய இருக்கையின் கீழ் ஒழுங்காக வைத்தனர், அடுத்த வார இறுதியில் மீண்டும் சந்திக்க முடிவு செய்தனர். மரங்களின் வழியாக மெல்லிய காற்று வீசியபோது தோட்ட விளக்குகள் ஒளிரத் தொடங்கின. இன்னும் செய்ய வேண்டிய வேலைகள் அதிகமாக இருந்தாலும், ஒவ்வொரு பணிக்கும் தெளிவான இடம் இருந்ததால் அனைவருக்கும் நம்பிக்கை ஏற்பட்டது. மறுநாள் காலையில் வானிலை அறிக்கையைப் பார்த்து, உரத்தைத் தயாரித்து, தண்ணீர் குழாய்க்கு அருகிலுள்ள பாத்திகளில் இருந்து வேலையைத் தொடங்க அவர்கள் திட்டமிட்டனர்.",
    evaluates: "900 எழுத்துகளுக்கு மேற்பட்ட உரை மூலம் ஒலி இணைப்பு, பேச்சின் வேகம் மற்றும் நீண்ட உரையின் நிலைத்தன்மையைச் சோதிக்கிறது.",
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

  const total = scores.reduce<number>((sum, score) => sum + (typeof score === "number" ? score : 0), 0);
  return Math.round((total / VOICE_QUALITY_DIMENSIONS.length) * 100) / 100;
}
