import { useEffect, useRef, useState } from "react";
import { Mic, Square, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WavePlayer } from "./WavePlayer";

const MAX = 15;

export function Recorder({ audio, onAudio }: { audio: Blob | null; onAudio: (b: Blob | null) => void }) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>(Array.from({ length: 40 }, () => 0.05));
  const [error, setError] = useState("");
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const timerRef = useRef<number>(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const cleanup = () => {
    cancelAnimationFrame(rafRef.current);
    window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    void ctxRef.current?.close();
    ctxRef.current = null;
    setLevels(Array.from({ length: 40 }, () => 0.05));
  };
  useEffect(() => cleanup, []);

  const stop = () => {
    if (recRef.current?.state === "recording") recRef.current.stop();
    setRecording(false);
  };

  const start = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        onAudio(new Blob(chunks, { type: rec.mimeType || "audio/webm" }));
        cleanup();
      };
      recRef.current = rec;
      const ctx = new AudioContext();
      ctxRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        setLevels(Array.from({ length: 40 }, (_, i) => Math.max(0.05, (data[i + 2] ?? 0) / 255)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
      rec.start();
      onAudio(null);
      setElapsed(0);
      setRecording(true);
      const t0 = Date.now();
      timerRef.current = window.setInterval(() => {
        const s = (Date.now() - t0) / 1000;
        setElapsed(Math.min(MAX, s));
        if (s >= MAX) stop();
      }, 100);
    } catch {
      setError("Dai vendru Microphone access was blocked. Allow it in your browser, or upload an audio file instead da tharkuri.");
      cleanup();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex h-24 items-center justify-center gap-1 rounded-xl border border-border bg-background/60 px-4">
        {levels.map((l, i) => (
          <div
            key={i}
            className={`w-1.5 rounded-full transition-[height] duration-75 ${recording ? "bg-gradient-brand" : "bg-muted-foreground/30"}`}
            style={{ height: `${l * 100}%` }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant={recording ? "destructive" : "glow"} onClick={recording ? stop : start} className="rounded-full">
          {recording ? <><Square /> Stop</> : <><Mic /> Record</>}
        </Button>
        <span className="font-mono text-sm tabular-nums text-muted-foreground" data-testid="timer">
          00:{String(Math.floor(elapsed)).padStart(2, "0")} / 00:{MAX}
        </span>
        <div className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-gradient-brand transition-all" style={{ width: `${(elapsed / MAX) * 100}%` }} />
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          className="hidden"
          data-testid="upload-input"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onAudio(f);
          }}
        />
        <Button variant="outline" className="rounded-full" onClick={() => fileRef.current?.click()} disabled={recording}>
          <Upload /> Upload audio
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {audio && !recording && (
        <div>
          <p className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">Your sample — Play Back</p>
          <WavePlayer blob={audio} filename="sample" showDownload={false} />
        </div>
      )}
    </div>
  );
}
