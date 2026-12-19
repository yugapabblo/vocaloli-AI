import { useEffect, useRef, useState } from "react";
import { Download, Headphones, RotateCcw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  createBlindAssignment,
  isListeningTestRecord,
  summarizeListeningResults,
  type BlindClipLabel,
  type ListeningPreference,
  type ListeningTestRecord,
} from "@/lib/listening-test";

const STORAGE_KEY = "vocal-oli-blind-listening-v2";
const MAX_CLIP_BYTES = 100 * 1024 * 1024;

type ActivePair = {
  id: string;
  aUrl: string;
  bUrl: string;
  playbackOrder: readonly [BlindClipLabel, BlindClipLabel];
  sourceAId: string;
  sourceAName: string;
  sourceBId: string;
  sourceBName: string;
};

function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function BlindListeningTest() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activePair, setActivePair] = useState<ActivePair | null>(null);
  const [records, setRecords] = useState<ListeningTestRecord[]>([]);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [storageReady, setStorageReady] = useState(false);
  const [storageWarning, setStorageWarning] = useState("");
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (Array.isArray(parsed)) setRecords(parsed.filter(isListeningTestRecord));
      }
    } catch {
      setStorageWarning("Local results could not be read. Browser storage may be disabled or full.");
    } finally {
      setStorageReady(true);
    }
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      setStorageWarning("");
    } catch {
      setStorageWarning("Could not save results in this browser. Export your results to keep a copy.");
    }
  }, [records, storageReady]);

  useEffect(() => {
    if (!activePair) return;
    return () => {
      URL.revokeObjectURL(activePair.aUrl);
      URL.revokeObjectURL(activePair.bUrl);
    };
  }, [activePair]);

  const summary = summarizeListeningResults(records);

  const loadPair = (files: FileList | null) => {
    setError("");
    if (!files || files.length !== 2) {
      setError("Choose exactly two audio files to start a comparison.");
      return;
    }

    const selected = Array.from(files);
    if (selected.some((file) => !file.type.startsWith("audio/"))) {
      setError("Both selected files must be audio recordings.");
      return;
    }
    if (selected.some((file) => file.size <= 0 || file.size > MAX_CLIP_BYTES)) {
      setError("Each audio file must be non-empty and smaller than 100 MB.");
      return;
    }

    const assignment = createBlindAssignment();
    const fileA = selected[assignment.clipAIndex]!;
    const fileB = selected[assignment.clipBIndex]!;
    const sourceAId = `${fileA.name}::${fileA.size}::${fileA.lastModified}`;
    const sourceBId = `${fileB.name}::${fileB.size}::${fileB.lastModified}`;
    if (sourceAId === sourceBId) {
      setError("Choose two distinct exports with different filenames. The test needs to keep their source identities separate.");
      return;
    }

    setActivePair({
      id: createId(),
      aUrl: URL.createObjectURL(fileA),
      bUrl: URL.createObjectURL(fileB),
      playbackOrder: assignment.playbackOrder,
      sourceAId,
      sourceAName: fileA.name,
      sourceBId,
      sourceBName: fileB.name,
    });
    setNote("");
  };

  const recordPreference = (preference: ListeningPreference) => {
    if (!activePair) return;
    const record: ListeningTestRecord = {
      id: createId(),
      recordedAt: new Date().toISOString(),
      preference,
      playbackOrder: activePair.playbackOrder,
      sourceAId: activePair.sourceAId,
      sourceAName: activePair.sourceAName,
      sourceBId: activePair.sourceBId,
      sourceBName: activePair.sourceBName,
      ...(note.trim() ? { note: note.trim().slice(0, 500) } : {}),
    };
    setRecords((current) => [record, ...current]);
    setActivePair(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const exportResults = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      format: "vocal-oli-blind-listening-v1",
      summary,
      records,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `vocal-oli-listening-results-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };

  const clearResults = () => {
    if (!window.confirm("Clear all locally saved listening-test results?")) return;
    setRecords([]);
    setRevealed(false);
    setActivePair(null);
  };

  const urlForLabel = (label: BlindClipLabel) =>
    label === "A" ? activePair?.aUrl : activePair?.bUrl;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <section className="rounded-3xl border border-border/70 bg-card/75 p-5 shadow-2xl shadow-primary/5 backdrop-blur-xl sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              <Headphones className="size-4" /> Local listening evaluation
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Blind <span className="text-gradient">A/B listening test</span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Compare two exports of the same script without seeing their original filenames. Clip labels and playback order are randomized for each trial.
            </p>
          </div>
          <Button variant="outline" className="rounded-full" onClick={exportResults} disabled={records.length === 0 || !revealed}>
            <Download className="mr-2 size-4" /> Export JSON
          </Button>
        </div>

        <div className="mt-6 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-sm leading-relaxed text-muted-foreground">
          Select exactly two audio files. Their contents stay in this browser; neither recording is uploaded. Results keep a hidden filename-to-A/B mapping so randomized trials can be aggregated by source. Exported JSON includes those filenames; keep it private.
        </div>

        <div className="mt-6 space-y-3">
          <Label htmlFor="blind-audio-files" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Choose two audio clips
          </Label>
          <input
            ref={fileInputRef}
            id="blind-audio-files"
            type="file"
            accept="audio/*"
            multiple
            onChange={(event) => {
              loadPair(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
            className="block w-full cursor-pointer rounded-xl border border-border bg-background/70 px-3 py-3 text-sm text-foreground file:mr-4 file:rounded-lg file:border-0 file:bg-primary/15 file:px-3 file:py-2 file:font-medium file:text-primary hover:file:bg-primary/20"
          />
          <p className="text-xs text-muted-foreground">WAV, MP3 and other browser-supported audio formats. Maximum 100 MB per file.</p>
          {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
        </div>

        {activePair && (
          <div className="mt-7 space-y-5 rounded-2xl border border-border bg-background/50 p-4 sm:p-5">
            <div>
              <h2 className="text-lg font-semibold">Listen to both clips</h2>
              <p className="mt-1 text-xs text-muted-foreground">Play them in the displayed order. Source filenames and source-to-label mappings remain hidden until you reveal the results.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {activePair.playbackOrder.map((label, index) => (
                <div key={label} className="space-y-3 rounded-xl border border-border bg-card/70 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Clip {label}</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Listen {index + 1}</span>
                  </div>
                  <audio controls preload="none" src={urlForLabel(label)} className="w-full" />
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <Label htmlFor="listening-note" className="text-xs uppercase tracking-wider text-muted-foreground">Optional notes</Label>
              <textarea
                id="listening-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
                rows={2}
                placeholder="For example: clearer consonants, smoother pauses, more natural rhythm…"
                className="w-full resize-y rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/70 focus:border-primary"
              />
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium">Which clip sounds more natural overall?</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="glow" onClick={() => recordPreference("A")}>Clip A sounds better</Button>
                <Button variant="glow" onClick={() => recordPreference("B")}>Clip B sounds better</Button>
                <Button variant="outline" onClick={() => recordPreference("tie")}>No preference</Button>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-border/70 bg-card/70 p-5 backdrop-blur-xl sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">Results summary</p>
            <h2 className="mt-1 text-xl font-bold">Your listening history</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {!revealed && (
              <Button size="sm" variant="outline" className="rounded-full" onClick={() => setRevealed(true)} disabled={records.length === 0 || !!activePair}>
                Reveal source results
              </Button>
            )}
            <Button size="sm" variant="outline" className="rounded-full" onClick={() => fileInputRef.current?.click()} disabled={revealed}>
              <Upload className="mr-2 size-3.5" /> New comparison
            </Button>
            <Button size="sm" variant="ghost" className="rounded-full text-muted-foreground" onClick={clearResults} disabled={records.length === 0}>
              <RotateCcw className="mr-2 size-3.5" /> Clear history
            </Button>
          </div>
        </div>

        {!revealed ? (
          <p className="mt-5 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
            {summary.total} preference{summary.total === 1 ? "" : "s"} recorded. The results and source filenames stay hidden until you reveal them after the final comparison.
          </p>
        ) : (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-border bg-background/60 p-4">
                <p className="text-xs text-muted-foreground">Comparisons</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summary.total}</p>
              </div>
              <div className="rounded-xl border border-border bg-background/60 p-4">
                <p className="text-xs text-muted-foreground">Clip A preferred</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summary.aPreferred} <span className="text-sm text-muted-foreground">{summary.aShare === null ? "" : `${summary.aShare}%`}</span></p>
              </div>
              <div className="rounded-xl border border-border bg-background/60 p-4">
                <p className="text-xs text-muted-foreground">Clip B preferred</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summary.bPreferred} <span className="text-sm text-muted-foreground">{summary.bShare === null ? "" : `${summary.bShare}%`}</span></p>
              </div>
              <div className="rounded-xl border border-border bg-background/60 p-4">
                <p className="text-xs text-muted-foreground">No preference</p>
                <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{summary.ties} <span className="text-sm text-muted-foreground">{summary.tieShare === null ? "" : `${summary.tieShare}%`}</span></p>
              </div>
            </div>

        {summary.bySource.length > 0 && (
          <div className="mt-5 rounded-xl border border-border bg-background/50 p-4">
            <p className="text-sm font-semibold">Preference by original file</p>
            <div className="mt-3 space-y-2">
              {summary.bySource.map((source) => (
                <div key={source.sourceId} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 break-all text-foreground">{source.sourceName}</span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground">
                    {source.wins} wins / {source.comparisons} trials {source.winShare === null ? "" : `· ${source.winShare}%`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {records.length > 0 ? (
          <div className="mt-5 divide-y divide-border rounded-xl border border-border">
            {records.slice(0, 10).map((record) => (
              <div key={record.id} className="flex flex-wrap items-start justify-between gap-3 p-3 text-sm">
                <div>
                  <span className="font-medium">{record.preference === "tie" ? "No preference" : `Clip ${record.preference} preferred`}</span>
                  {record.note && <p className="mt-1 text-xs text-muted-foreground">{record.note}</p>}
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(record.recordedAt).toLocaleString()} · first: {record.playbackOrder[0]}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-5 rounded-xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
            No comparisons recorded yet. Select two audio files to begin.
          </p>
        )}
          </>
        )}
        {storageWarning && <p className="mt-3 text-xs text-amber-300" role="status">{storageWarning}</p>}
        <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
          Preferences and hidden source mappings are saved in this browser only. Reveal results only after completing the listening session; exporting JSON includes the original filenames. A larger, repeated listening panel is more reliable than a single preference; these results are descriptive, not a statistical proof of model quality.
        </p>
      </section>
    </div>
  );
}
