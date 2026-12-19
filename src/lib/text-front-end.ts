export type SpeechLanguage = "en-IN" | "ta-IN";

export const TEXT_FRONT_END_CONFIG = Object.freeze({
  providerMaximumCharacters: 1000,
  defaultChunkCharacters: 950,
});

const ENGLISH_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

const TAMIL_MONTHS = [
  "ஜனவரி", "பிப்ரவரி", "மார்ச்", "ஏப்ரல்", "மே", "ஜூன்",
  "ஜூலை", "ஆகஸ்ட்", "செப்டம்பர்", "அக்டோபர்", "நவம்பர்", "டிசம்பர்",
] as const;

const TAMIL_DIGITS: Record<string, string> = {
  "௦": "0", "௧": "1", "௨": "2", "௩": "3", "௪": "4",
  "௫": "5", "௬": "6", "௭": "7", "௮": "8", "௯": "9",
};

function monthName(month: number, language: SpeechLanguage): string | null {
  if (month < 1 || month > 12) return null;
  return language === "ta-IN" ? TAMIL_MONTHS[month - 1]! : ENGLISH_MONTHS[month - 1]!;
}

function formatDate(day: number, month: number, year: number, language: SpeechLanguage): string | null {
  if (year < 1000 || year > 9999) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  const name = monthName(month, language);
  return name ? `${day} ${name} ${year}` : null;
}

/**
 * Canonicalize common Indian-English/Tamil text patterns before chunking.
 * Numeric values stay numeric; Sarvam's documented text normalizer remains
 * responsible for spoken number expansion at synthesis time.
 */
export function normalizeSpeechText(input: string, language: SpeechLanguage): string {
  let text = input
    .normalize("NFC")
    .replace(/[௦-௯]/gu, (digit) => TAMIL_DIGITS[digit] ?? digit)
    .replace(/[\u00a0\u2007\u202f]/gu, " ")
    .replace(/\r\n?/gu, "\n");

  // ISO dates: YYYY-MM-DD.
  text = text.replace(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/gu, (match, yearText, monthText, dayText) => {
    return formatDate(Number(dayText), Number(monthText), Number(yearText), language) ?? match;
  });

  // Indian numeric dates use day/month/year order.
  text = text.replace(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\b/gu, (match, dayText, monthText, yearText) => {
    return formatDate(Number(dayText), Number(monthText), Number(yearText), language) ?? match;
  });

  // Expand currency symbols into an explicit currency phrase without changing the amount.
  text = text.replace(/₹\s*([\d,]+)(?:\.(\d{1,2}))?/gu, (_match, major: string, minor?: string) => {
    const currency = language === "ta-IN" ? "ரூபாய்" : "rupees";
    const paise = language === "ta-IN" ? "பைசா" : "paise";
    const amount = major.replace(/,/gu, ",");
    const cents = minor ? Number(minor.padEnd(2, "0")) : 0;
    return cents > 0 ? `${amount} ${currency} ${cents} ${paise}` : `${amount} ${currency}`;
  });

  text = text.replace(/(\d+(?:\.\d+)?)\s*%/gu, (_match, value: string) =>
    language === "ta-IN" ? `${value} சதவீதம்` : `${value} percent`,
  );

  return text
    .split("\n")
    .map((line) => line.replace(/[\t ]+/gu, " ").replace(/\s+([,;:!?])/gu, "$1").trim())
    .join("\n")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

function splitOversizedToken(token: string, maximumCharacters: number): string[] {
  const parts: string[] = [];
  let current = "";
  for (const character of token) {
    if (current.length + character.length > maximumCharacters) {
      if (current) parts.push(current);
      current = character;
    } else {
      current += character;
    }
  }
  if (current) parts.push(current);
  return parts;
}

function splitSentences(paragraph: string): string[] {
  const sentences: string[] = [];
  let start = 0;
  let index = 0;

  while (index < paragraph.length) {
    if (!".!?।".includes(paragraph[index] ?? "")) {
      index++;
      continue;
    }

    let end = index + 1;
    while (end < paragraph.length && ".!?।".includes(paragraph[end] ?? "")) end++;
    let boundary = end;
    while (boundary < paragraph.length && /["'”’»）)\]]/u.test(paragraph[boundary] ?? "")) boundary++;

    // Do not treat decimal points or common abbreviation dots as sentence endings.
    const prefix = paragraph.slice(start, end).trimEnd();
    if (/\b(?:e\.g|i\.e|mr|mrs|ms|dr|prof|etc|vs|st)\.$/iu.test(prefix)) {
      index = end;
      continue;
    }

    if (boundary === paragraph.length || /\s/u.test(paragraph[boundary] ?? "")) {
      const sentence = paragraph.slice(start, boundary).trim();
      if (sentence) sentences.push(sentence);
      while (boundary < paragraph.length && /\s/u.test(paragraph[boundary] ?? "")) boundary++;
      start = boundary;
      index = boundary;
    } else {
      index = end;
    }
  }

  const remainder = paragraph.slice(start).trim();
  if (remainder) sentences.push(remainder);
  return sentences;
}

function splitLongSentence(sentence: string, maximumCharacters: number): string[] {
  const words = sentence.trim().split(/\s+/u).filter(Boolean);
  const parts: string[] = [];
  let current = "";

  for (const word of words) {
    const tokens = word.length > maximumCharacters
      ? splitOversizedToken(word, maximumCharacters)
      : [word];

    for (const token of tokens) {
      const candidate = current ? `${current} ${token}` : token;
      if (candidate.length <= maximumCharacters) {
        current = candidate;
      } else {
        if (current) parts.push(current);
        current = token;
      }
    }
  }

  if (current) parts.push(current);
  return parts;
}

/**
 * Split on sentence boundaries where possible, then on word boundaries.
 * The final character-count check uses JS string length to match the server's
 * Zod `.max(1000)` validation (UTF-16 code units).
 */
export function splitTextIntoChunks(
  input: string,
  maximumCharacters = TEXT_FRONT_END_CONFIG.defaultChunkCharacters,
): string[] {
  if (!Number.isInteger(maximumCharacters) || maximumCharacters < 1 || maximumCharacters > TEXT_FRONT_END_CONFIG.providerMaximumCharacters) {
    throw new RangeError(`Chunk size must be an integer from 1 to ${TEXT_FRONT_END_CONFIG.providerMaximumCharacters}.`);
  }

  const text = input.trim();
  if (!text) return [];

  const chunks: string[] = [];
  let current = "";
  const paragraphs = text.split(/\n+/u).map((paragraph) => paragraph.trim()).filter(Boolean);

  for (const paragraph of paragraphs) {
    const sentences = splitSentences(paragraph);
    for (const sentence of sentences) {
      const candidate = current ? `${current} ${sentence}` : sentence;
      if (candidate.length <= maximumCharacters) {
        current = candidate;
        continue;
      }

      if (current) {
        chunks.push(current);
        current = "";
      }

      if (sentence.length <= maximumCharacters) {
        current = sentence;
        continue;
      }

      const pieces = splitLongSentence(sentence, maximumCharacters);
      for (let index = 0; index < pieces.length - 1; index++) chunks.push(pieces[index]!);
      current = pieces[pieces.length - 1] ?? "";
    }
  }

  if (current) chunks.push(current);
  return chunks;
}
