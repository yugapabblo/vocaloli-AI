import { describe, expect, it } from "vitest";

import {
  createBlindAssignment,
  isListeningTestRecord,
  summarizeListeningResults,
  type ListeningTestRecord,
} from "@/lib/listening-test";

describe("blinded listening test helpers", () => {
  it("assigns source files to blind labels and randomizes presentation order", () => {
    expect(createBlindAssignment(() => 0.1)).toEqual({
      clipAIndex: 0,
      clipBIndex: 1,
      playbackOrder: ["A", "B"],
    });
    expect(createBlindAssignment((() => {
      const values = [0.9, 0.9];
      return () => values.shift() ?? 0;
    })())).toEqual({
      clipAIndex: 1,
      clipBIndex: 0,
      playbackOrder: ["B", "A"],
    });
  });

  it("rejects an invalid random source", () => {
    expect(() => createBlindAssignment(() => 1)).toThrow("between 0 and 1");
  });

  it("summarizes preferences, shares and first-play order", () => {
    const records: ListeningTestRecord[] = [
      { id: "1", recordedAt: "2026-12-19T12:00:00.000Z", preference: "A", playbackOrder: ["A", "B"], sourceAId: "x", sourceAName: "original.wav", sourceBId: "y", sourceBName: "processed.wav" },
      { id: "2", recordedAt: "2026-12-19T12:01:00.000Z", preference: "B", playbackOrder: ["B", "A"], sourceAId: "y", sourceAName: "processed.wav", sourceBId: "x", sourceBName: "original.wav" },
      { id: "3", recordedAt: "2026-12-19T12:02:00.000Z", preference: "A", playbackOrder: ["B", "A"], sourceAId: "y", sourceAName: "processed.wav", sourceBId: "x", sourceBName: "original.wav" },
      { id: "4", recordedAt: "2026-12-19T12:03:00.000Z", preference: "tie", playbackOrder: ["B", "A"], sourceAId: "x", sourceAName: "original.wav", sourceBId: "y", sourceBName: "processed.wav" },
    ];
    const summary = summarizeListeningResults(records);

    expect(summary.total).toBe(4);
    expect(summary.aPreferred).toBe(2);
    expect(summary.bPreferred).toBe(1);
    expect(summary.ties).toBe(1);
    expect(summary.aShare).toBe(50);
    expect(summary.bShare).toBe(25);
    expect(summary.tieShare).toBe(25);
    expect(summary.preferred).toBe("A");
    expect(summary.firstPlayedA).toBe(1);
    expect(summary.firstPlayedB).toBe(3);
    expect(summary.bySource).toEqual([
      { sourceId: "x", sourceName: "original.wav", comparisons: 4, wins: 2, ties: 1, winShare: 50 },
      { sourceId: "y", sourceName: "processed.wav", comparisons: 4, wins: 1, ties: 1, winShare: 25 },
    ]);
  });

  it("calculates each source win share from that source's own comparison count", () => {
    const records: ListeningTestRecord[] = [
      { id: "1", recordedAt: "2026-12-19T12:00:00.000Z", preference: "A", playbackOrder: ["A", "B"], sourceAId: "x", sourceAName: "x.wav", sourceBId: "y", sourceBName: "y.wav" },
      { id: "2", recordedAt: "2026-12-19T12:01:00.000Z", preference: "A", playbackOrder: ["B", "A"], sourceAId: "z", sourceAName: "z.wav", sourceBId: "x", sourceBName: "x.wav" },
      { id: "3", recordedAt: "2026-12-19T12:02:00.000Z", preference: "A", playbackOrder: ["A", "B"], sourceAId: "x", sourceAName: "x.wav", sourceBId: "w", sourceBName: "w.wav" },
    ];
    const summary = summarizeListeningResults(records);
    const sourceX = summary.bySource.find((source) => source.sourceId === "x");
    expect(sourceX?.comparisons).toBe(3);
    expect(sourceX?.wins).toBe(2);
    expect(sourceX?.winShare).toBe(66.67);
    const sourceZ = summary.bySource.find((source) => source.sourceId === "z");
    expect(sourceZ?.comparisons).toBe(1);
    expect(sourceZ?.winShare).toBe(0);
  });

  it("returns an empty summary without inventing a preference", () => {
    const summary = summarizeListeningResults([]);
    expect(summary.total).toBe(0);
    expect(summary.preferred).toBe("none");
    expect(summary.aShare).toBeNull();
  });

  it("validates locally stored records before use", () => {
    const valid: ListeningTestRecord = {
      id: "trial-1",
      recordedAt: "2026-12-19T12:00:00.000Z",
      preference: "B",
      playbackOrder: ["B", "A"],
      sourceAId: "clip-a",
      sourceAName: "a.wav",
      sourceBId: "clip-b",
      sourceBName: "b.wav",
    };
    expect(isListeningTestRecord(valid)).toBe(true);
    expect(isListeningTestRecord({ ...valid, playbackOrder: ["A", "A"] })).toBe(false);
    expect(isListeningTestRecord({ ...valid, sourceAId: "clip-b" })).toBe(false);
    expect(isListeningTestRecord(null)).toBe(false);
  });
});
