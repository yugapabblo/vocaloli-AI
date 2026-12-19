import { useEffect, useRef, useState } from "react";
import { Mic, Square, Upload, CheckCircle2, AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WavePlayer } from "./WavePlayer";
import { inspectVoiceSample, type VoiceSampleReport } from "@/lib/audio";

const MAX_SECONDS = 15;

export function Recorder({
  audio,
  onAudio,
  onQualityChange,
}: {
  audio: Blob | null;
  onAudio: (blob: Blob | null) => void;
  onQualityChange?: (report: VoiceSampleReport | null) => void;
}) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [levels, setLevels] = useState<number[]>(Array.from({ length: 40 }, () => 0.05));
  const [error, setError] = useState("");
  const [quality, setQuality] = useState<VoiceSampleReport | null>(null);
  const [checkingQuality, setCheckingQuality] = useState(false);
  const recRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef(0);
  const timerRef = useRef<number>(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const onQualityChangeRef = useRef(onQualityChange);

  useEffect(() => {
    onQualityChangeRef.current = onQualityChange;
  }, [onQualityChange]);

  const cleanup = () => {
    cancelAnimationFrame(rafRef.current);
    window.clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    void ctxRef.current?.close();
    ctxRef.current = null;
    setLevels(Array.from({ length: 40 }, () => 0.05));
  };

  useEffect(() => cleanup, []);

  useEffect(() => {
    let active = true;

    if (!audio) {
      setQuality(null);
      setCheckingQuality(false);
      onQualityChangeRef.current?.(null);
      return;
    }

    setCheckingQuality(true);
    setQuality(null);
    onQualityChangeRef.current?.(null);

    void inspectVoiceSample(audio)
      .then((report) => {
        if (!active) return;
        setQuality(report);
        onQualityChangeRef.current?.(report);
      })
      .catch(() => {
        if (!active) return;
        setQuality(null);
        onQualityChangeRef.current?.(null);
        setError("This audio file could not be decoded. Try recording again or upload a WAV/MP3 file.");
      })
      .finally(() => {
        if (active) setCheckingQuality(false);
      });

    return () => {
      active = false;
    };
  }, [audio]);

  const stop = () => {
    if (recRef.current?.state === "recording") recRef.current.stop();
    setRecording(false);
    window.clearInterval(timerRef.current);
  };

  const start = async () => {
    setError("");
    setQuality(null);
    onQualityChangeRef.current?.(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      streamRef.current = stream;
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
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
        setLevels(
          Array.from({ length: 40 }, (_, index) =>
            Math.max(0.05, (data[index + 2] ?? 0) / 255),
          ),
        );
        rafRef.current = requestAnimationFrame(tick);
      };

      tick();
      rec.start();
      onAudio(null);
      setElapsed(0);
      setRecording(true);

      const startTime = Date.now();
      timerRef.current = window.setInterval(() => {
        const seconds = (Date.now() - startTime) / 1000;
        setElapsed(Math.min(MAX_SECONDS, seconds));
        if (seconds >= MAX_SECONDS) stop();
      }, 100);
    } catch {
      setError(
        "Microphone access was blocked. Allow microphone access in your browser, or upload an audio recording instead.",
      );
      cleanup();
    }
  };

  const durationLabel = quality
    ? quality.durationSeconds.toFixed(1) + " s"
    : elapsed.toFixed(1) + " s";

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Live microphone signal
          </span>
          <span className="font-mono text-xs tabular-nums text-primary">
            {durationLabel} / 15 s
          </span>
        </div>

        <div className="flex h-20 items-center justify-center gap-1 rounded-xl border border-white/5 bg-background/60 px-4">
          {levels.map((level, index) => (
            <div
              key={index}
              className={
                "w-1.5 rounded-full transition-[height] duration-75 " +
                (recording ? "bg-gradient-brand" : "bg-muted-foreground/30")
              }
              style={{ height: Math.max(4, level * 100) + "%" }}
            />
          ))}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          Record 10–15 seconds of one speaker reading naturally, in a quiet room with a steady
          microphone distance. This local check requires at least 10 seconds and screens for
          clipping, background noise and long pauses. The noise and speech estimates are signal-level
          heuristics, not a speech-recognition model.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant={recording ? "destructive" : "glow"}
          onClick={recording ? stop : start}
          className="rounded-full"
        >
          {recording ? (
            <>
              <Square /> Stop
            </>
          ) : (
            <>
              <Mic /> {audio ? "Record again" : "Record"}
            </>
          )}
        </Button>

        <span className="font-mono text-sm tabular-nums text-muted-foreground" data-testid="timer">
          00:{String(Math.floor(elapsed)).padStart(2, "0")} / 00:{MAX_SECONDS}
        </span>

        <div className="h-1.5 min-w-24 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-gradient-brand transition-all"
            style={{ width: (elapsed / MAX_SECONDS) * 100 + "%" }}
          />
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          className="hidden"
          data-testid="upload-input"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) {
              setError("");
              if (file.size > 50 * 1024 * 1024) {
                onAudio(null);
                setError("Please choose an audio file smaller than 50 MB.");
              } else {
                onAudio(file);
              }
            }
            event.currentTarget.value = "";
          }}
        />

        <Button
          variant="outline"
          className="rounded-full"
          onClick={() => fileRef.current?.click()}
          disabled={recording}
        >
          <Upload /> Upload audio
        </Button>
      </div>

      {checkingQuality && (
        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 p-3 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Checking recording quality…
        </div>
      )}

      {quality && (
        <div
          className={
            "space-y-2 rounded-xl border p-4 " +
            (quality.canClone
              ? "border-emerald-500/20 bg-emerald-500/5"
              : "border-amber-500/25 bg-amber-500/5")
          }
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            {quality.canClone ? (
              <CheckCircle2 className="size-4 text-emerald-400" />
            ) : (
              <AlertTriangle className="size-4 text-amber-400" />
            )}
            {quality.canClone ? "Reference sample passed the basic checks" : "Improve this sample before cloning"}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground sm:grid-cols-4">
            <span>Duration: {quality.durationSeconds.toFixed(1)} s</span>
            <span>Speech: {quality.estimatedSpeechSeconds.toFixed(1)} s ({Math.round(quality.speechRatio * 100)}%)</span>
            <span>RMS: {quality.rmsDbfs.toFixed(1)} dBFS</span>
            <span>Peak: {quality.peakDbfs.toFixed(1)} dBFS</span>
            <span>Noise floor: {quality.noiseFloorDbfs.toFixed(1)} dBFS</span>
            <span>Longest pause: {quality.longestSilenceSeconds.toFixed(1)} s</span>
            <span>Silence: {quality.silencePercent.toFixed(1)}%</span>
            <span>Clipped: {quality.clippedPercent.toFixed(2)}%</span>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Sarvam accepts clips from 5 seconds and recommends 10–15 seconds. Its upload endpoint also applies automatic level adjustment to usable clips. The noise-floor reading here is an approximate local estimate.
          </p>

          {quality.errors.length > 0 && (
            <div className="space-y-1 rounded-lg border border-destructive/20 bg-destructive/5 p-3">
              <p className="text-xs font-semibold text-destructive">Please record again</p>
              <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-destructive/90">
                {quality.errors.map((message) => <li key={message}>{message}</li>)}
              </ul>
            </div>
          )}
          {quality.warnings.length > 0 && (
            <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-amber-200/90">
              {quality.warnings.map((warning) => <li key={warning}>{warning}</li>)}
            </ul>
          )}
          {quality.canClone && quality.warnings.length === 0 && (
            <p className="text-xs text-emerald-200/80">The sample passed the local preflight checks. A provider may still apply additional validation.</p>
          )}
        </div>
      )}

      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}

      {audio && !recording && (
        <div>
          <p className="mb-2 text-xs uppercase tracking-wider text-muted-foreground">
            Your original sample — listen before cloning
          </p>
          <WavePlayer blob={audio} filename="original-reference.wav" showDownload={false} />
        </div>
      )}
    </div>
  );
}
