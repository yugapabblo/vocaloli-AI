import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ChevronLeft, ChevronRight, Loader2, Mic, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { previewDemoVoice } from "@/lib/sarvam.functions";
import { setVoicePalette, setVoicePlayback } from "@/lib/vocal-effects";
import { InkCymaticOrb } from "./InkCymaticOrb";

interface DemoVoice {
  id: string;
  title: string;
  subtitle: string;
  langLabel: string;
  langCode: "ta-IN" | "en-IN";
  speaker: "priya" | "rohan" | "aditya" | "kavya";
  sampleText: string;
  colors: [string, string, string];
  glow: string;
}

const DEMO_VOICES: DemoVoice[] = [
  {
    id: "tamil-story",
    title: "Tamil Narration",
    subtitle: "Warm, expressive storytelling in native Tamil",
    langLabel: "தமிழ்",
    langCode: "ta-IN",
    speaker: "priya",
    sampleText: "வணக்கம்! இது குரல் ஒலி ஏஐ. உங்கள் சொந்த குரலில் எதையும் பேச வைக்கலாம்.",
    colors: ["#fb923c", "#f43f5e", "#7c2d12"],
    glow: "rgba(249, 115, 22, 0.45)",
  },
  {
    id: "english-conv",
    title: "Conversational",
    subtitle: "Natural Indian English AI agent for creators & podcasts",
    langLabel: "EN-IN",
    langCode: "en-IN",
    speaker: "rohan",
    sampleText: "Hey there! Clone your voice in just fifteen seconds and bring any script to life.",
    colors: ["#38bdf8", "#818cf8", "#c084fc"],
    glow: "rgba(99, 102, 241, 0.45)",
  },
  {
    id: "tamil-podcast",
    title: "Tamil Podcast",
    subtitle: "Clear, engaging voice for reels, videos & education",
    langLabel: "தமிழ்",
    langCode: "ta-IN",
    speaker: "aditya",
    sampleText: "தமிழ் மற்றும் ஆங்கிலத்தில் மிகத் துல்லியமான குரல் பதிவு இப்போது மிக எளிது.",
    colors: ["#34d399", "#06b6d4", "#3b82f6"],
    glow: "rgba(16, 185, 129, 0.4)",
  },
  {
    id: "english-dramatic",
    title: "Characters & Reels",
    subtitle: "Dynamic vocal depth for dubbing and short-form video",
    langLabel: "EN-IN",
    langCode: "en-IN",
    speaker: "kavya",
    sampleText: "From dramatic narration to everyday dialogue, every word sounds unmistakably like you.",
    colors: ["#f472b6", "#a855f7", "#3b82f6"],
    glow: "rgba(236, 72, 153, 0.45)",
  },
];

interface PlaybackGraph {
  source: MediaElementAudioSourceNode;
  analyser: AnalyserNode;
  compressor: DynamicsCompressorNode;
  outputGain: GainNode;
}

type TabMode = "voices" | "workflow" | "languages";

export function VoiceOrbsShowcase({ onStartCloning }: { onStartCloning: () => void }) {
  const [tab, setTab] = useState<TabMode>("voices");
  const [activeIndex, setActiveIndex] = useState(1);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [demoError, setDemoError] = useState("");
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioGraphRef = useRef<PlaybackGraph | null>(null);
  const blobCacheRef = useRef<Record<string, string>>({});
  const previewPromisesRef = useRef<Record<string, Promise<string>>>({});
  const runPreviewDemo = useServerFn(previewDemoVoice);

  // Fetch previews ahead of interaction so changing bubbles starts local audio,
  // rather than waiting for a fresh synthesis request after every click.
  const getPreviewUrl = (voice: DemoVoice): Promise<string> => {
    const cachedUrl = blobCacheRef.current[voice.id];
    if (cachedUrl) return Promise.resolve(cachedUrl);

    const pending = previewPromisesRef.current[voice.id];
    if (pending) return pending;

    const request = runPreviewDemo({
      data: {
        id: voice.id,
        text: voice.sampleText,
        language_code: voice.langCode,
        speaker: voice.speaker,
      },
    }).then((res) => {
      const bin = atob(res.audio);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
      blobCacheRef.current[voice.id] = url;
      return url;
    }).finally(() => {
      delete previewPromisesRef.current[voice.id];
    });

    previewPromisesRef.current[voice.id] = request;
    return request;
  };

  const disconnectAudioGraph = () => {
    const graph = audioGraphRef.current;
    if (!graph) return;

    audioGraphRef.current = null;
    for (const node of [graph.source, graph.analyser, graph.compressor, graph.outputGain]) {
      try {
        node.disconnect();
      } catch {
        // A node may already have been disconnected during browser cleanup.
      }
    }
    setAnalyser(null);
  };

  const stopPlayback = () => {
    setVoicePlayback("voice-showcase", false);
    disconnectAudioGraph();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingId(null);
  };

  useEffect(() => {
    // Warm all four short showcase clips in parallel while the page is idle.
    // The initial centred orb still waits for the user's first Play click.
    void Promise.allSettled(DEMO_VOICES.map((voice) => getPreviewUrl(voice)));

    return () => {
      stopPlayback();
      Object.values(blobCacheRef.current).forEach((url) => URL.revokeObjectURL(url));
      blobCacheRef.current = {};
      previewPromisesRef.current = {};
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const togglePlay = async (voice: DemoVoice) => {
    if (playingId === voice.id) {
      stopPlayback();
      return;
    }

    stopPlayback();
    setLoadingId(voice.id);
    setDemoError("");

    try {
      const url = await getPreviewUrl(voice);

      const audio = new Audio(url);
      audio.preload = "auto";
      audioRef.current = audio;

      const AudioCtx =
        window.AudioContext ||
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      let releasePlaybackGraph = () => {};

      if (AudioCtx) {
        if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
          audioCtxRef.current = new AudioCtx();
        }
        const context = audioCtxRef.current;
        // Resume without blocking the audio start; awaiting this can add a
        // noticeable pause after the preview has already been downloaded.
        if (context.state === "suspended") {
          void context.resume().catch(() => {});
        }

        const source = context.createMediaElementSource(audio);
        const node = context.createAnalyser();
        const compressor = context.createDynamicsCompressor();
        const outputGain = context.createGain();

        node.fftSize = 512;
        compressor.threshold.setValueAtTime(-12, context.currentTime);
        compressor.knee.setValueAtTime(10, context.currentTime);
        compressor.ratio.setValueAtTime(2.4, context.currentTime);
        compressor.attack.setValueAtTime(0.004, context.currentTime);
        compressor.release.setValueAtTime(0.18, context.currentTime);
        outputGain.gain.setValueAtTime(0.88, context.currentTime);

        source.connect(node);
        node.connect(compressor);
        compressor.connect(outputGain);
        outputGain.connect(context.destination);

        const graph: PlaybackGraph = { source, analyser: node, compressor, outputGain };
        audioGraphRef.current = graph;
        releasePlaybackGraph = () => {
          if (audioGraphRef.current !== graph) return;
          disconnectAudioGraph();
        };
        setAnalyser(node);
      }

      audio.onplay = () => setVoicePlayback("voice-showcase", true);
      audio.onpause = () => setVoicePlayback("voice-showcase", false);
      audio.onended = () => {
        releasePlaybackGraph();
        setPlayingId(null);
        setVoicePlayback("voice-showcase", false);
      };
      audio.onerror = () => {
        releasePlaybackGraph();
        setPlayingId(null);
        setVoicePlayback("voice-showcase", false);
      };

      setLoadingId(null);
      setPlayingId(voice.id);
      await audio.play();
    } catch (err) {
      console.error("Sarvam demo voice failed:", err);
      disconnectAudioGraph();
      setDemoError(err instanceof Error ? err.message : "Could not play voice preview.");
      setLoadingId(null);
      setPlayingId(null);
      setVoicePlayback("voice-showcase", false);
    }
  };

  // Selecting a different orb is an intentional play action. The initially
  // centred orb remains manual so the page never starts speaking on load.
  const selectVoice = (index: number) => {
    const nextVoice = DEMO_VOICES[index];
    if (!nextVoice) return;
    setActiveIndex(index);
    void togglePlay(nextVoice);
  };

  const prevOrb = () => {
    selectVoice((activeIndex - 1 + DEMO_VOICES.length) % DEMO_VOICES.length);
  };

  const nextOrb = () => {
    selectVoice((activeIndex + 1) % DEMO_VOICES.length);
  };

  const activeVoice = DEMO_VOICES[activeIndex];
  const prevVoice = DEMO_VOICES[(activeIndex - 1 + DEMO_VOICES.length) % DEMO_VOICES.length];
  const nextVoice = DEMO_VOICES[(activeIndex + 1) % DEMO_VOICES.length];

  useEffect(() => {
    setVoicePalette(activeVoice.colors);
  }, [activeVoice]);

  return (
    <div className="mx-auto mt-12 max-w-5xl">
      <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={() => { stopPlayback(); setTab("voices"); }}
          className={"flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-medium transition " + (tab === "voices" ? "border-primary bg-card text-foreground shadow-glow" : "border-border/60 bg-card/40 text-muted-foreground hover:text-foreground")}
        >
          <span className="size-2 rounded-full bg-orange-400" />
          Voice Showcase
        </button>
        <button
          type="button"
          onClick={() => { stopPlayback(); setTab("workflow"); }}
          className={"flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-medium transition " + (tab === "workflow" ? "border-primary bg-card text-foreground shadow-glow" : "border-border/60 bg-card/40 text-muted-foreground hover:text-foreground")}
        >
          <span className="size-2 rounded-full bg-emerald-400" />
          3-Step Cloning
        </button>
        <button
          type="button"
          onClick={() => { stopPlayback(); setTab("languages"); }}
          className={"flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-medium transition " + (tab === "languages" ? "border-primary bg-card text-foreground shadow-glow" : "border-border/60 bg-card/40 text-muted-foreground hover:text-foreground")}
        >
          <span className="size-2 rounded-full bg-blue-400" />
          Tamil &amp; English Engine
        </button>
      </div>

      <div className="relative overflow-hidden rounded-3xl border border-border bg-card/70 p-6 shadow-2xl backdrop-blur-md sm:p-10">
        <div
          className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full blur-3xl transition-all duration-700"
          style={{ background: activeVoice.glow }}
        />

        {tab === "voices" && (
          <div className="relative flex flex-col items-center">
            <div className="my-6 flex w-full items-center justify-center gap-6 sm:gap-14">
              <button
                type="button"
                onClick={prevOrb}
                className="hidden flex-col items-center gap-3 opacity-65 transition hover:scale-105 hover:opacity-100 sm:flex"
              >
                <InkCymaticOrb colors={prevVoice.colors} isPlaying={false} analyser={null} size={112} />
                <span className="text-xs font-medium text-muted-foreground">{prevVoice.title}</span>
              </button>

              <div className="flex flex-col items-center">
                <button
                  type="button"
                  onClick={() => togglePlay(activeVoice)}
                  disabled={loadingId === activeVoice.id}
                  className={"group relative flex items-center justify-center rounded-full shadow-2xl transition-all duration-500 " + (playingId === activeVoice.id ? "scale-105" : "hover:scale-105")}
                  style={{ boxShadow: "0 0 65px " + activeVoice.glow }}
                >
                  <InkCymaticOrb
                    colors={activeVoice.colors}
                    isPlaying={playingId === activeVoice.id}
                    analyser={playingId === activeVoice.id ? analyser : null}
                    size={212}
                  />
                  <span className="absolute flex size-14 items-center justify-center rounded-full bg-white/95 text-zinc-950 shadow-lg transition group-hover:scale-110">
                    {loadingId === activeVoice.id ? (
                      <Loader2 className="size-6 animate-spin" />
                    ) : playingId === activeVoice.id ? (
                      <Pause className="size-6 fill-current" />
                    ) : (
                      <Play className="ml-0.5 size-6 fill-current" />
                    )}
                  </span>
                </button>

                <div className="mt-6 flex items-center gap-4">
                  <button type="button" onClick={prevOrb} className="rounded-full border border-border bg-background/60 p-2 text-muted-foreground hover:text-foreground">
                    <ChevronLeft className="size-4" />
                  </button>
                  <div className="text-center">
                    <div className="flex items-center justify-center gap-2">
                      <span className="font-display text-lg font-semibold text-foreground">{activeVoice.title}</span>
                      <span className="rounded-full border border-border bg-background/80 px-2.5 py-0.5 text-xs font-medium text-primary">{activeVoice.langLabel}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{activeVoice.subtitle}</p>
                  </div>
                  <button type="button" onClick={nextOrb} className="rounded-full border border-border bg-background/60 p-2 text-muted-foreground hover:text-foreground">
                    <ChevronRight className="size-4" />
                  </button>
                </div>

                <p className="mt-4 max-w-md rounded-xl border border-border/60 bg-background/50 px-4 py-2.5 text-center font-tamil text-xs text-muted-foreground">
                  “{activeVoice.sampleText}”
                </p>

                {demoError && (
                  <p className="mt-2 text-center text-xs text-destructive">{demoError}</p>
                )}
              </div>

              <button
                type="button"
                onClick={nextOrb}
                className="hidden flex-col items-center gap-3 opacity-65 transition hover:scale-105 hover:opacity-100 sm:flex"
              >
                <InkCymaticOrb colors={nextVoice.colors} isPlaying={false} analyser={null} size={112} />
                <span className="text-xs font-medium text-muted-foreground">{nextVoice.title}</span>
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 border-t border-border/60 pt-5">
              {DEMO_VOICES.map((v, i) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => selectVoice(i)}
                  className={"rounded-full px-3.5 py-1.5 text-xs font-medium transition " + (i === activeIndex ? "bg-primary text-primary-foreground" : "bg-muted/70 text-muted-foreground hover:text-foreground")}
                >
                  {v.title}
                </button>
              ))}
              <Button variant="glow" size="sm" onClick={onStartCloning} className="ml-2 rounded-full">
                <Mic className="mr-1 size-3.5" /> Clone Yours
              </Button>
            </div>
          </div>
        )}

        {tab === "workflow" && (
          <div className="grid gap-4 py-6 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-background/50 p-6">
              <span className="font-display text-3xl font-bold text-primary">01</span>
              <h3 className="mt-3 font-display text-lg font-semibold">Read a guided phrase</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">Speak a phonetically rich 15-second Tamil or English script, or upload a clean audio clip.</p>
            </div>
            <div className="rounded-2xl border border-border bg-background/50 p-6">
              <span className="font-display text-3xl font-bold text-primary">02</span>
              <h3 className="mt-3 font-display text-lg font-semibold">Instant AI Cloning</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">Our model strips background noise and captures your exact vocal pitch, cadence, and accent.</p>
            </div>
            <div className="rounded-2xl border border-border bg-background/50 p-6">
              <span className="font-display text-3xl font-bold text-primary">03</span>
              <h3 className="mt-3 font-display text-lg font-semibold">Speak Anything</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">Type any sentence in Tamil or English, adjust speed, and download studio-ready MP3 audio.</p>
            </div>
          </div>
        )}

        {tab === "languages" && (
          <div className="mx-auto max-w-2xl py-8 text-center">
            <h3 className="font-display text-2xl font-bold">
              Built natively for <span className="font-tamil text-primary">தமிழ்</span> &amp; Indian English
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              Trained to preserve authentic Tamil pronunciation—including retroflex sounds like <span className="font-tamil text-foreground">ழ, ற, ண</span>—alongside natural Indian English intonation, saved permanently to your personal account.
            </p>
            <Button variant="glow" size="lg" onClick={onStartCloning} className="mt-6 rounded-full">
              Try It Now in Voice Studio
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
