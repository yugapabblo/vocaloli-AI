export type BlindClipLabel = "A" | "B";
export type ListeningPreference = BlindClipLabel | "tie";
export type BlindPlaybackOrder = readonly [BlindClipLabel, BlindClipLabel];

export type BlindAssignment = {
  clipAIndex: 0 | 1;
  clipBIndex: 0 | 1;
  playbackOrder: BlindPlaybackOrder;
};

export type ListeningTestRecord = {
  id: string;
  recordedAt: string;
  preference: ListeningPreference;
  playbackOrder: BlindPlaybackOrder;
  /** Hidden mapping needed to aggregate randomly relabelled trials by source. */
  sourceAId: string;
  sourceAName: string;
  sourceBId: string;
  sourceBName: string;
  note?: string;
};

export type ListeningTestSummary = {
  total: number;
  aPreferred: number;
  bPreferred: number;
  ties: number;
  aShare: number | null;
  bShare: number | null;
  tieShare: number | null;
  preferred: ListeningPreference | "none";
  firstPlayedA: number;
  firstPlayedB: number;
  bySource: Array<{
    sourceId: string;
    sourceName: string;
    comparisons: number;
    wins: number;
    ties: number;
    winShare: number | null;
  }>;
};

/**
 * Randomly assigns two source files to blinded labels and randomizes which
 * label is presented first. The random source is injectable for deterministic
 * tests; Math.random is sufficient for presentation-order randomization.
 */
export function createBlindAssignment(random: () => number = Math.random): BlindAssignment {
  const assignmentFlip = random();
  const orderFlip = random();
  if (![assignmentFlip, orderFlip].every((value) => Number.isFinite(value) && value >= 0 && value < 1)) {
    throw new RangeError("Random source must return values between 0 and 1.");
  }

  const clipAIndex: 0 | 1 = assignmentFlip < 0.5 ? 0 : 1;
  const clipBIndex: 0 | 1 = clipAIndex === 0 ? 1 : 0;
  const playbackOrder: BlindPlaybackOrder = orderFlip < 0.5 ? ["A", "B"] : ["B", "A"];

  return { clipAIndex, clipBIndex, playbackOrder };
}

function share(count: number, total: number): number | null {
  return total > 0 ? Math.round((count / total) * 10000) / 100 : null;
}

export function summarizeListeningResults(
  records: readonly ListeningTestRecord[],
): ListeningTestSummary {
  let aPreferred = 0;
  let bPreferred = 0;
  let ties = 0;
  let firstPlayedA = 0;
  let firstPlayedB = 0;
  const sourceTotals = new Map<string, { sourceName: string; comparisons: number; wins: number; ties: number }>();

  for (const record of records) {
    if (record.preference === "A") aPreferred++;
    else if (record.preference === "B") bPreferred++;
    else ties++;

    if (record.playbackOrder[0] === "A") firstPlayedA++;
    else firstPlayedB++;

    const sourceA = sourceTotals.get(record.sourceAId) ?? { sourceName: record.sourceAName, comparisons: 0, wins: 0, ties: 0 };
    const sourceB = sourceTotals.get(record.sourceBId) ?? { sourceName: record.sourceBName, comparisons: 0, wins: 0, ties: 0 };
    sourceA.comparisons++;
    sourceB.comparisons++;
    if (record.preference === "A") sourceA.wins++;
    else if (record.preference === "B") sourceB.wins++;
    else {
      sourceA.ties++;
      sourceB.ties++;
    }
    sourceTotals.set(record.sourceAId, sourceA);
    sourceTotals.set(record.sourceBId, sourceB);
  }

  const total = records.length;
  const preferred = total === 0
    ? "none"
    : aPreferred > bPreferred && aPreferred > ties
      ? "A"
      : bPreferred > aPreferred && bPreferred > ties
        ? "B"
        : ties > aPreferred && ties > bPreferred
          ? "tie"
          : aPreferred === bPreferred && aPreferred > ties
            ? "tie"
            : "tie";

  return {
    total,
    aPreferred,
    bPreferred,
    ties,
    aShare: share(aPreferred, total),
    bShare: share(bPreferred, total),
    tieShare: share(ties, total),
    preferred,
    firstPlayedA,
    firstPlayedB,
    bySource: [...sourceTotals.entries()].map(([sourceId, totals]) => ({
      sourceId,
      sourceName: totals.sourceName,
      comparisons: totals.comparisons,
      wins: totals.wins,
      ties: totals.ties,
      winShare: share(totals.wins, totals.comparisons),
    })).sort((left, right) => right.wins - left.wins || left.sourceName.localeCompare(right.sourceName)),
  };
}

export function isListeningTestRecord(value: unknown): value is ListeningTestRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<ListeningTestRecord>;
  return (
    typeof record.id === "string" &&
    typeof record.recordedAt === "string" &&
    typeof record.sourceAId === "string" && record.sourceAId.length > 0 &&
    typeof record.sourceAName === "string" && record.sourceAName.length > 0 &&
    typeof record.sourceBId === "string" && record.sourceBId.length > 0 &&
    typeof record.sourceBName === "string" && record.sourceBName.length > 0 &&
    record.sourceAId !== record.sourceBId &&
    (record.preference === "A" || record.preference === "B" || record.preference === "tie") &&
    Array.isArray(record.playbackOrder) &&
    record.playbackOrder.length === 2 &&
    (record.playbackOrder[0] === "A" || record.playbackOrder[0] === "B") &&
    (record.playbackOrder[1] === "A" || record.playbackOrder[1] === "B") &&
    record.playbackOrder[0] !== record.playbackOrder[1] &&
    (record.note === undefined || typeof record.note === "string")
  );
}
