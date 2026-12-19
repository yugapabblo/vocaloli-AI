import { useEffect, useId, useRef, useState } from "react";
import { Pause, Play, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPeaks } from "@/lib/audio";
import { setVoicePlayback } from "@/lib/vocal-effects";

export function WavePlayer({
  blob,
  filename,
  showDownload = true,
  onPlaybackError,
  generatedScriptOutput = false,
}: {
  blob: Blob | string;
  filename: string;
  showDownload?: boolean;
  onPlaybackError?: () => void;
  generatedScriptOutput?: boolean;
}) {
  const [url, setUrl] = useState("");
  const [peaks, setPeaks] = useState<number[]>([]);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [playbackError, setPlaybackError] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const playbackSourceId = useId();

  useEffect(() => {
    return () => setVoicePlayback(playbackSourceId, false);
  }, [playbackSourceId]);

  useEffect(() => {
    let active = true;
    const objectUrl = typeof blob === "string" ? null : URL.createObjectURL(blob);
    const sourceUrl = objectUrl ?? blob;

    setUrl(sourceUrl);
    setProgress(0);
    setPlaybackError(false);

    const loadPeaks = async () => {
      try {
        const audioBlob =
          typeof blob === "string"
            ? await fetch(blob).then((response) => {
                if (!response.ok) throw new Error("Could not load audio");
                return response.blob();
              })
            : blob;
        const nextPeaks = await getPeaks(audioBlob);
        if (active) setPeaks(nextPeaks);
      } catch {
        if (active) setPeaks(Array.from({ length: 80 }, () => 0.3));
      }
    };

    void loadPeaks();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [blob]);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) void audio.play();
    else audio.pause();
  };

  return (
    <div data-generated-script-output={generatedScriptOutput ? "true" : undefined} className="flex items-center gap-3 rounded-xl border border-border bg-background/60 p-3">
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
        onError={() => {
          setPlaying(false);
          setVoicePlayback(playbackSourceId, false);
          setPlaybackError(true);
          onPlaybackError?.();
        }}
        onTimeUpdate={(event) => {
          const audio = event.currentTarget;
          if (audio.duration && isFinite(audio.duration)) {
            setProgress(audio.currentTime / audio.duration);
          }
        }}
      />

      <Button
        size="icon"
        variant="glow"
        onClick={toggle}
        aria-label={playing ? "Pause" : "Play Back"}
        className="shrink-0 rounded-full"
      >
        {playing ? <Pause /> : <Play />}
      </Button>

      <div className="flex h-12 min-w-0 flex-1 items-center gap-[2px]">
        {peaks.map((peak, index) => (
          <div
            key={index}
            className={
              "flex-1 rounded-full " +
              (index / peaks.length <= progress
                ? "bg-primary"
                : "bg-muted-foreground/40")
            }
            style={{ height: Math.max(8, peak * 100) + "%" }}
          />
        ))}
      </div>

      {playbackError && (
        <span className="max-w-28 text-[11px] leading-tight text-amber-300" role="alert">
          Audio could not be loaded. Refresh the reference and try again.
        </span>
      )}

      {showDownload && (
        <Button
          asChild
          size="icon"
          variant="outline"
          className="shrink-0 rounded-full"
          aria-label="Download"
        >
          <a href={url} download={filename}>
            <Download />
          </a>
        </Button>
      )}
    </div>
  );
}
