import { useEffect, useId, useRef, useState } from "react";
import { Pause, Play, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPeaks } from "@/lib/audio";
import { setVoicePlayback } from "@/lib/vocal-effects";

export function WavePlayer({ blob, filename, showDownload = true }: { blob: Blob; filename: string; showDownload?: boolean }) {
  const [url, setUrl] = useState("");
  const [peaks, setPeaks] = useState<number[]>([]);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const playbackSourceId = useId();

  useEffect(() => {
    return () => setVoicePlayback(playbackSourceId, false);
  }, [playbackSourceId]);

  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    setProgress(0);
    getPeaks(blob).then(setPeaks).catch(() => setPeaks(Array.from({ length: 80 }, () => 0.3)));
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) void a.play();
    else a.pause();
  };

  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-background/60 p-3">
      <audio
        ref={audioRef}
        src={url || undefined}
        onPlay={() => {
          setPlaying(true);
          setVoicePlayback(playbackSourceId, true);
        }}
        onPause={() => {
          setPlaying(false);
          setVoicePlayback(playbackSourceId, false);
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setVoicePlayback(playbackSourceId, false);
        }}
        onTimeUpdate={(e) => {
          const a = e.currentTarget;
          if (a.duration && isFinite(a.duration)) setProgress(a.currentTime / a.duration);
        }}
      />
      <Button size="icon" variant="glow" onClick={toggle} aria-label={playing ? "Pause" : "Play Back"} className="shrink-0 rounded-full">
        {playing ? <Pause /> : <Play />}
      </Button>
      <div className="flex h-12 min-w-0 flex-1 items-center gap-[2px]">
        {peaks.map((p, i) => (
          <div
            key={i}
            className={`flex-1 rounded-full ${i / peaks.length <= progress ? "bg-primary" : "bg-muted-foreground/40"}`}
            style={{ height: `${Math.max(8, p * 100)}%` }}
          />
        ))}
      </div>
      {showDownload && (
        <Button asChild size="icon" variant="outline" className="shrink-0 rounded-full" aria-label="Download">
          <a href={url} download={filename}><Download /></a>
        </Button>
      )}
    </div>
  );
}
