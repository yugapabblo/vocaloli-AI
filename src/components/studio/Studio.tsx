import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import type { User } from "@supabase/supabase-js";
import {
  AudioWaveform,
  Check,
  Crown,
  Loader2,
  LogOut,
  Mic,
  Radio,
  Sparkles,
  Trash2,
  User as UserIcon,
  Wand2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { base64ToMp3, toWav } from "@/lib/audio";
import { createVoice, generateSpeech } from "@/lib/sarvam.functions";
import { supabase, type SavedVoice } from "@/lib/supabase";
import { AuthCard } from "./AuthCard";
import { Recorder } from "./Recorder";
import { WavePlayer } from "./WavePlayer";
import { SCRIPTS, type Lang } from "./scripts";

const STAGES = [
  "Analyzing voice sample…",
  "Extracting vocal timbre…",
  "Training neural model…",
  "Finalizing studio clone…",
];
const SARVAM_LANG: Record<Lang, "en-IN" | "ta-IN"> = { en: "en-IN", ta: "ta-IN" };
const MAX_TEXT = 1000;

function StepHeader({
  n,
  title,
  subtitle,
  done,
  active,
}: {
  n: number;
  title: string;
  subtitle: string;
  done: boolean;
  active: boolean;
}) {
  return (
    <div className="mb-6 flex items-start justify-between gap-4">
      <div className="flex items-center gap-3.5">
        <span
          className={
            "flex size-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold transition-all " +
            (done
              ? "bg-gradient-brand text-primary-foreground shadow-glow"
              : active
                ? "border border-primary/60 bg-primary/15 text-primary shadow-inner"
                : "border border-white/10 bg-white/5 text-muted-foreground")
          }
        >
          {done ? <Check className="size-4" /> : "0" + n}
        </span>
        <div>
          <h3 className="font-display text-xl font-bold tracking-tight text-foreground">
            {title}
          </h3>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
      </div>

      {done && (
        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-medium text-emerald-400">
          Ready
        </span>
      )}
    </div>
  );
}

function messageFrom(error: unknown, fallback: string) {
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

export function Studio() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [name, setName] = useState("");
  const [lang, setLang] = useState<Lang>("en");
  const [scriptIdx, setScriptIdx] = useState(0);
  const [sample, setSample] = useState<Blob | null>(null);
  const [consent, setConsent] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [stage, setStage] = useState(0);
  const [cloned, setCloned] = useState(false);
  const [voiceId, setVoiceId] = useState("");
  const [text, setText] = useState("");
  const [speed, setSpeed] = useState(1);
  const [stability, setStability] = useState(0.6);
  const [generating, setGenerating] = useState(false);
  const [output, setOutput] = useState<Blob | null>(null);
  const [error, setError] = useState("");
  const [savedVoices, setSavedVoices] = useState<SavedVoice[]>([]);

  const runCreateVoice = useServerFn(createVoice);
  const runGenerateSpeech = useServerFn(generateSpeech);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setAuthLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAuthLoading(false);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) {
      setSavedVoices([]);
      return;
    }
    supabase
      .from("cloned_voices")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        if (data) setSavedVoices(data as SavedVoice[]);
      });
  }, [user]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setCloned(false);
    setVoiceId("");
    setOutput(null);
    setName("");
  };

  const selectSavedVoice = (v: SavedVoice) => {
    setVoiceId(v.voice_id);
    setName(v.name);
    setLang(v.language);
    setCloned(true);
    setOutput(null);
    setTimeout(
      () => document.getElementById("playground")?.scrollIntoView({ behavior: "smooth" }),
      50,
    );
  };

  const deleteSavedVoice = async (id: string) => {
    await supabase.from("cloned_voices").delete().eq("id", id);
    setSavedVoices((prev) => prev.filter((v) => v.id !== id));
  };

  if (authLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <AuthCard />;
  }

  const step1Done = name.trim().length > 0;
  const canClone = step1Done && !!sample && consent && !cloning;
  const script = SCRIPTS[lang][scriptIdx] ?? SCRIPTS[lang][0];

  const createClone = async () => {
    if (!sample) return;
    setCloning(true);
    setStage(0);
    setError("");
    const stageTimer = window.setInterval(
      () => setStage((s) => Math.min(s + 1, STAGES.length - 1)),
      900,
    );
    try {
      const wav = await toWav(sample);
      const form = new FormData();
      form.append("file", new File([wav], "sample.wav", { type: "audio/wav" }));
      form.append("name", name.trim());
      form.append("language", SARVAM_LANG[lang]);
      const result = await runCreateVoice({ data: form });

      const { data: inserted } = await supabase
        .from("cloned_voices")
        .insert({
          user_id: user.id,
          voice_id: result.voice_id,
          name: name.trim(),
          language: lang,
        })
        .select()
        .single();

      if (inserted) {
        setSavedVoices((prev) => [inserted as SavedVoice, ...prev]);
      }

      setVoiceId(result.voice_id);
      setCloned(true);
      setTimeout(
        () => document.getElementById("playground")?.scrollIntoView({ behavior: "smooth" }),
        50,
      );
    } catch (e) {
      setError(messageFrom(e, "Voice cloning failed. Try a longer, clearer sample."));
    } finally {
      window.clearInterval(stageTimer);
      setCloning(false);
    }
  };

  const generate = async () => {
    if (!voiceId || !text.trim()) return;
    setGenerating(true);
    setError("");
    try {
      const result = await runGenerateSpeech({
        data: {
          voice_id: voiceId,
          text: text.trim(),
          language_code: SARVAM_LANG[lang],
          pace: speed,
        },
      });
      setOutput(base64ToMp3(result.audio));
    } catch (e) {
      setError(messageFrom(e, "Could not generate audio. Try again in a moment."));
    } finally {
      setGenerating(false);
    }
  };

  const luxuryCard =
    "relative overflow-hidden rounded-3xl border border-white/10 bg-card/70 p-6 shadow-2xl backdrop-blur-xl sm:p-8";

return (
  <div className="mx-auto max-w-6xl">
    {/* Top Creator Studio Bar */}
    <div className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-white/10 bg-card/70 px-6 py-4 shadow-xl backdrop-blur-xl">
      <div className="flex items-center gap-3.5">
        <div className="relative flex size-11 items-center justify-center rounded-2xl bg-gradient-brand text-primary-foreground shadow-glow">
          <UserIcon className="size-5" />
          <span className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-zinc-950 bg-emerald-400" />
        </div>

        <div>
          <div className="flex items-center gap-2">
            <p className="font-display text-base font-bold text-foreground">
              {user.user_metadata?.full_name || user.email}
            </p>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
              <Crown className="size-2.5" /> Studio
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{user.email}</p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden text-right sm:block">
          <p className="text-xs font-medium text-foreground">
            {savedVoices.length} {savedVoices.length === 1 ? "Voice" : "Voices"} in Vault
          </p>
          <p className="text-[11px] text-muted-foreground">Cloud synced</p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={handleLogout}
          className="rounded-full border-white/15 bg-white/5 px-4 hover:bg-white/10"
        >
          <LogOut className="mr-1.5 size-3.5" /> Log Out
        </Button>
      </div>
    </div>

    {/* Main Split Workstation Grid */}
    <div className="grid items-start gap-8 lg:grid-cols-[360px_1fr]">

      {/* Left Sidebar: Luxury Voice Vault */}
      <aside className="lg:sticky lg:top-24">
        <div className={luxuryCard}>
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <AudioWaveform className="size-4" />
              </span>
              <div>
                <h3 className="font-display text-base font-bold text-foreground">
                  Voice Vault
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Tap any voice to load
                </p>
              </div>
            </div>

            <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-xs font-semibold text-foreground">
              {savedVoices.length}
            </span>
          </div>

          {savedVoices.length > 0 ? (
            <div className="max-h-[520px] space-y-2.5 overflow-y-auto pr-1">
              {savedVoices.map((v, idx) => {
                const isSelected = cloned && voiceId === v.voice_id;

                const orbColors = [
                  "from-blue-500 to-indigo-600",
                  "from-amber-400 to-rose-500",
                  "from-emerald-400 to-teal-600",
                  "from-fuchsia-500 to-purple-600",
                ];

                const gradientClass = orbColors[idx % orbColors.length];

                return (
                  <div
                    key={v.id}
                    className={
                      "group relative flex items-center justify-between rounded-2xl border p-3 transition-all duration-300 " +
                      (isSelected
                        ? "border-primary/70 bg-primary/15 shadow-glow"
                        : "border-white/10 bg-black/30 hover:border-white/25 hover:bg-white/5")
                    }
                  >
                    <button
                      type="button"
                      onClick={() => selectSavedVoice(v)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={
                          "flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-white shadow-md " +
                          gradientClass
                        }
                      >
                        <Mic className="size-4" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-display text-sm font-semibold text-foreground">
                            {v.name}
                          </span>

                          {isSelected && (
                            <span className="size-2 shrink-0 animate-pulse rounded-full bg-primary" />
                          )}
                        </div>

                        <span className="mt-0.5 inline-block rounded-md bg-white/5 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {v.language === "ta" ? "தமிழ் · Tamil" : "EN-IN · English"}
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-label={"Delete " + v.name}
                      onClick={() => deleteSavedVoice(v.id)}
                      className="ml-2 rounded-xl p-2 text-muted-foreground opacity-70 transition hover:bg-destructive/15 hover:text-destructive group-hover:opacity-100"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-white/10 bg-black/20 p-6 text-center">
              <p className="text-sm font-medium text-foreground">
                No saved voices yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Clone your first voice on the right to store it permanently in your vault.
              </p>
            </div>
          )}
        </div>
      </aside>

      {/* Right Column: 3-Step Precision Studio */}
      <div className="space-y-6">

        {/* Step 1 */}
        <section className={luxuryCard}>
          <div className="grid gap-5 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-2">
              <Label
                htmlFor="voice-name"
                className="text-xs uppercase tracking-wider text-muted-foreground"
              >
                Voice Profile Name
              </Label>

              <Input
                id="voice-name"
                placeholder="e.g. Sheru Bhai's voice"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-12 rounded-xl border-white/10 bg-black/40 px-4 text-base focus-visible:border-primary"
              />
            </div>

            {/* Segmented Luxury Language Selector */}
            <div className="space-y-2">
              <span className="block text-xs uppercase tracking-wider text-muted-foreground">
                Language
              </span>

              <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setLang("en");
                    setScriptIdx(0);
                  }}
                  className={
                    "rounded-lg px-4 py-2 text-sm font-medium transition-all " +
                    (lang === "en"
                      ? "bg-gradient-brand text-primary-foreground shadow-md"
                      : "text-muted-foreground hover:text-foreground")
                  }
                >
                  English
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLang("ta");
                    setScriptIdx(0);
                  }}
                  className={
                    "rounded-lg px-4 py-2 font-tamil text-sm font-medium transition-all " +
                    (lang === "ta"
                      ? "bg-gradient-brand text-primary-foreground shadow-md"
                      : "text-muted-foreground hover:text-foreground")
                  }
                >
                  தமிழ்
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Step 2 */}
        <section className={luxuryCard}>
          <StepHeader
            n={2}
            title="Acoustic Calibration"
            subtitle="Record a 15-second studio sample or upload a clean vocal clip"
            done={!!sample && consent}
            active={step1Done}
          />

          {/* Illuminated Teleprompter Box */}
          <div className="relative mb-6 overflow-hidden rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/15 via-black/50 to-purple-950/30 p-6 shadow-glow">
            <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-primary">
              Teleprompter Script
            </p>

            <div className="mb-5 flex flex-wrap gap-2">
              {SCRIPTS[lang].map((s, i) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => setScriptIdx(i)}
                  className={
                    "rounded-full px-3.5 py-1 text-xs font-medium transition " +
                    (i === scriptIdx
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground") +
                    (lang === "ta" ? " font-tamil" : "")
                  }
                >
                  {s.title}
                </button>
              ))}
            </div>

            <p className="text-center font-display text-lg leading-relaxed text-foreground">
              “{script?.text}”
            </p>
          </div>

          <Button
            variant="glow"
            size="lg"
            className="h-13 w-full rounded-2xl text-base font-semibold shadow-glow"
            disabled={!canClone || cloning}
            onClick={handleClone}
          >
            {cloning ? "Cloning..." : "Synthesize Voice Clone"}
          </Button>

          {!canClone && !cloning && !cloned && (
            <p className="mt-3 text-center text-xs text-muted-foreground">
              {!step1Done
                ? "Enter a voice profile name above"
                : !sample
                  ? "Record or upload a 15-second sample"
                  : "Confirm permission checkbox"}{" "}
              to unlock cloning.
            </p>
          )}

          {cloning && (
            <div className="mt-6 flex flex-col items-center gap-3">
              <div className="flex h-10 items-center justify-center gap-1.5">
                {Array.from({ length: 24 }).map((_, i) => (
                  <div
                    key={i}
                    className="w-1.5 animate-wave rounded-full bg-gradient-brand"
                    style={{ animationDelay: i * 60 + "ms" }}
                  />
                ))}
              </div>

              <p className="text-sm font-medium text-primary">
                {STAGES[stage]}
              </p>
            </div>
          )}

          {error && !cloning && (
            <p className="mt-3 text-center text-sm text-destructive">
              {error}
            </p>
          )}
        </section>

        {/* Step 3 */}
        <section className={luxuryCard}>
          <StepHeader
            n={3}
            title="Speech Synthesis Console"
            subtitle={
              cloned
                ? "Active voice: " + name
                : "Select a saved voice or create a new clone to unlock"
            }
            done={!!output}
            active={cloned}
          />

          {cloned ? (
            <div className="space-y-6">

              {/* Script Input */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                    SCRIPT INPUT (TAMIL OR ENGLISH)
                  </Label>

                  <span className="text-xs tabular-nums text-muted-foreground">
                    {text.length} / {MAX_TEXT}
                  </span>
                </div>

                <Textarea
                  aria-label="Text to speak"
                  rows={4}
                  maxLength={MAX_TEXT}
                  placeholder="வணக்கம்! Hello, type anything to hear it spoken in your cloned voice…"
                  className="rounded-2xl border-white/10 bg-black/40 p-4 font-tamil text-base focus-visible:border-primary"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </div>

              {/* Speaking Pace */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                    Speaking Pace
                  </Label>

                  <span className="text-sm font-semibold text-primary">
                    {speed.toFixed(1)}×
                  </span>
                </div>

                <Slider
                  aria-label="Speed"
                  min={0.5}
                  max={2}
                  step={0.1}
                  value={[speed]}
                  onValueChange={(v) => setSpeed(v[0] ?? 1)}
                />
              </div>

              {/* Vocal Stability */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                    Vocal Stability
                  </Label>

                  <span className="text-sm font-semibold text-primary">
                    {Math.round(stability * 100)}%
                  </span>
                </div>

                <Slider
                  aria-label="Stability"
                  min={0}
                  max={1}
                  step={0.05}
                  value={[stability]}
                  onValueChange={(v) => setStability(v[0] ?? 0.6)}
                />
              </div>

              <Button
                variant="glow"
                size="lg"
                className="h-13 w-full rounded-2xl text-base font-semibold shadow-glow"
                disabled={!text.trim() || generating}
                onClick={generate}
              >
                {generating ? "Generating..." : "Generate Master Audio"}
              </Button>

              {error && (
                <p className="text-sm text-destructive">{error}</p>
              )}

              {output && (
                <WavePlayer
                  blob={output}
                  filename={(name.trim() || "vocal-oli") + "-speech.mp3"}
                />
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-white/10 bg-black/20 p-6 text-center">
              <p className="text-sm text-muted-foreground">
                Pick any voice from your <strong>Voice Vault</strong> on the left—or finish Step 2 above—to start generating audio.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  </div>
);
}
