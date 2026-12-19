/**
 * Deterministic WER/CER helpers for benchmark reports.
 *
 * Punctuation and casing are ignored, but lexical content and Unicode letters
 * are preserved. Tamil is tokenized on whitespace for WER; CER uses Unicode
 * code points after NFC normalization.
 */

export type EditCounts = {
  substitutions: number;
  deletions: number;
  insertions: number;
  referenceUnits: number;
};

export type ErrorRate = EditCounts & {
  rate: number | null;
};

export type SpeechErrorMetrics = {
  wer: ErrorRate;
  cer: ErrorRate;
  normalizedReference: string;
  normalizedHypothesis: string;
};

function normalizeText(value: string): string {
  return value
    .normalize("NFC")
    .toLocaleLowerCase()
    .replace(/[’‘]/gu, "'")
    .replace(/[“”]/gu, '"')
    .replace(/[‐‑‒–—]/gu, "-")
    .replace(/[\p{P}\p{S}]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function editCounts(reference: readonly string[], hypothesis: readonly string[]): EditCounts {
  const rows = reference.length + 1;
  const columns = hypothesis.length + 1;
  const cost = Array.from({ length: rows }, () => new Uint32Array(columns));

  for (let row = 0; row < rows; row++) cost[row]![0] = row;
  for (let column = 0; column < columns; column++) cost[0]![column] = column;

  for (let row = 1; row < rows; row++) {
    for (let column = 1; column < columns; column++) {
      const substitutionCost = reference[row - 1] === hypothesis[column - 1] ? 0 : 1;
      cost[row]![column] = Math.min(
        cost[row - 1]![column]! + 1,
        cost[row]![column - 1]! + 1,
        cost[row - 1]![column - 1]! + substitutionCost,
      );
    }
  }

  let row = reference.length;
  let column = hypothesis.length;
  let substitutions = 0;
  let deletions = 0;
  let insertions = 0;

  while (row > 0 || column > 0) {
    if (row > 0 && column > 0) {
      const diagonalCost = cost[row - 1]![column - 1]!;
      const isMatch = reference[row - 1] === hypothesis[column - 1];
      if (isMatch && cost[row]![column] === diagonalCost) {
        row--;
        column--;
        continue;
      }
      if (!isMatch && cost[row]![column] === diagonalCost + 1) {
        substitutions++;
        row--;
        column--;
        continue;
      }
    }

    if (row > 0 && cost[row]![column] === cost[row - 1]![column]! + 1) {
      deletions++;
      row--;
      continue;
    }

    if (column > 0) {
      insertions++;
      column--;
      continue;
    }
  }

  return {
    substitutions,
    deletions,
    insertions,
    referenceUnits: reference.length,
  };
}

function asErrorRate(counts: EditCounts): ErrorRate {
  const errors = counts.substitutions + counts.deletions + counts.insertions;
  return {
    ...counts,
    rate: counts.referenceUnits > 0 ? errors / counts.referenceUnits : null,
  };
}

export function calculateSpeechErrorMetrics(reference: string, hypothesis: string): SpeechErrorMetrics {
  const normalizedReference = normalizeText(reference);
  const normalizedHypothesis = normalizeText(hypothesis);
  const referenceWords = normalizedReference ? normalizedReference.split(" ") : [];
  const hypothesisWords = normalizedHypothesis ? normalizedHypothesis.split(" ") : [];
  const referenceCharacters = Array.from(normalizedReference.replace(/\s/gu, ""));
  const hypothesisCharacters = Array.from(normalizedHypothesis.replace(/\s/gu, ""));

  return {
    wer: asErrorRate(editCounts(referenceWords, hypothesisWords)),
    cer: asErrorRate(editCounts(referenceCharacters, hypothesisCharacters)),
    normalizedReference,
    normalizedHypothesis,
  };
}
