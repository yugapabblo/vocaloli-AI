import { useEffect, useRef, useState } from "react";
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

const SARVAM_LANG: Record<Lang, "en-IN" | "ta-IN"> = {
  en: "en-IN",
  ta: "ta-IN",
};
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
  if (error instanceof Error && error.message.trim()) return error.message;
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string" &&
    error.message.trim()
  ) {
    return error.message;
  }
  return fallback;
}

export function Studio() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [authError, setAuthError] = useState("");
  const [vaultLoading, setVaultLoading] = useState(false);

  const [name, setName] = useState("");
  const [lang, setLang] = useState<Lang>("en");
  const [scriptIdx, setScriptIdx] = useState(0);
  const [sample, setSample] = useState<Blob | null>(null);
  const [consent, setConsent] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [cloned, setCloned] = useState(false);
  const [voiceId, setVoiceId] = useState("");
  const [text, setText] = useState("");
  const [speed, setSpeed] = useState(1);
  const [generating, setGenerating] = useState(false);
  const [output, setOutput] = useState<Blob | null>(null);
  const [cloneError, setCloneError] = useState("");
  const [generateError, setGenerateError] = useState("");
  const [vaultError, setVaultError] = useState("");
  const [savedVoices, setSavedVoices] = useState<SavedVoice[]>([]);
  const [deletingVoiceId, setDeletingVoiceId] = useState<string | null>(null);

  const runCreateVoice = useServerFn(createVoice);
  const runGenerateSpeech = useServerFn(generateSpeech);

  // These refs prevent work started under one login from updating another login's UI.
  const activeUserIdRef = useRef<string | null>(null);
  const cloneRequestRef = useRef(0);
  const generateRequestRef = useRef(0);
  const previousUserIdRef = useRef<string | null | undefined>(undefined);
  const currentUserId = user?.id ?? null;

  useEffect(() => {
    let mounted = true;
    let authEventReceived = false;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      authEventReceived = true;
      const nextUser = session?.user ?? null;
      activeUserIdRef.current = nextUser?.id ?? null;
      setAuthError("");
      setUser(nextUser);
      setAuthLoading(false);
    });

    void supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!mounted || authEventReceived) return;
        if (sessionError) {
          setAuthError(messageFrom(sessionError, "Could not load your session."));
        } else {
          setAuthError("");
        }
        const initialUser = data.session?.user ?? null;
        activeUserIdRef.current = initialUser?.id ?? null;
        setUser(initialUser);
        setAuthLoading(false);
      })
      .catch((sessionError: unknown) => {
        if (!mounted || authEventReceived) return;
        setAuthError(messageFrom(sessionError, "Could not load your session."));
        setAuthLoading(false);
      });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Clear all account-specific state whenever the signed-in user changes.
  useEffect(() => {
    if (previousUserIdRef.current === currentUserId) return;
    previousUserIdRef.current = currentUserId;

    cloneRequestRef.current += 1;
    generateRequestRef.current += 1;

    setName("");
    setLang("en");
    setScriptIdx(0);
    setSample(null);
    setConsent(false);
    setCloning(false);
    setCloned(false);
    setVoiceId("");
    setText("");
    setSpeed(1);
    setGenerating(false);
    setOutput(null);
    setCloneError("");
    setGenerateError("");
    setVaultError("");
    setVaultLoading(false);
    setSavedVoices([]);
    setDeletingVoiceId(null);
  }, [currentUserId]);

  // Load the current user's vault and ignore responses from obsolete requests.
  useEffect(() => {
    if (!currentUserId) {
      setSavedVoices([]);
      setVaultLoading(false);
      return;
    }

    let active = true;
    const ownerId = currentUserId;

    const loadSavedVoices = async () => {
      setVaultError("");
      setVaultLoading(true);
      try {
        const { data, error: queryError } = await supabase
          .from("cloned_voices")
          .select("*")
          .eq("user_id", ownerId)
          .order("created_at", { ascending: false });

        if (!active || activeUserIdRef.current !== ownerId) return;
        if (queryError) {
          setVaultError(messageFrom(queryError, "Could not load your saved voices."));
          return;
        }

        setSavedVoices((data ?? []) as SavedVoice[]);
      } catch (queryError) {
        if (!active || activeUserIdRef.current !== ownerId) return;
        setVaultError(messageFrom(queryError, "Could not load your saved voices."));
      } finally {
        if (active && activeUserIdRef.current === ownerId) setVaultLoading(false);
      }
    };

    void loadSavedVoices();

    return () => {
      active = false;
    };
  }, [currentUserId]);

  // Invalidate pending operations if this component unmounts.
  useEffect(() => {
    return () => {
      cloneRequestRef.current += 1;
      generateRequestRef.current += 1;
    };
  }, []);

  const handleLogout = async () => {
    setLogoutLoading(true);
    setVaultError("");
    try {
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
    } catch (signOutError) {
      setVaultError(messageFrom(signOutError, "Could not log out. Please try again."));
    } finally {
      setLogoutLoading(false);
    }
  };

  const selectSavedVoice = (voice: SavedVoice) => {
    cloneRequestRef.current += 1;
    generateRequestRef.current += 1;
    setCloning(false);
    setGenerating(false);
    setVoiceId(voice.voice_id);
    setName(voice.name);
    setLang(voice.language);
    setScriptIdx(0);
    setSample(null);
    setConsent(false);
    setCloned(true);
    setOutput(null);
    setGenerateError("");
    setCloneError("");

    window.setTimeout(() => {
      document.getElementById("playground")?.scrollIntoView({ behavior: "smooth" });
    }, 50);
  };

  const deleteSavedVoice = async (id: string) => {
    if (!user || deletingVoiceId) return;

    const voiceToDelete = savedVoices.find((voice) => voice.id === id);
    if (!voiceToDelete) return;

    const ownerId = user.id;
    setDeletingVoiceId(id);
    setVaultError("");

    try {
      const { data: deleted, error: deleteError } = await supabase
        .from("cloned_voices")
        .delete()
        .eq("id", id)
        .eq("user_id", ownerId)
        .select("id")
        .maybeSingle();

      if (activeUserIdRef.current !== ownerId) return;
      if (deleteError) throw deleteError;
      if (!deleted) {
        throw new Error("This saved voice was not found or could not be deleted.");
      }

      setSavedVoices((previous) => previous.filter((voice) => voice.id !== id));

      if (voiceToDelete.voice_id === voiceId) {
        generateRequestRef.current += 1;
        setVoiceId("");
        setCloned(false);
        setGenerating(false);
        setOutput(null);
        setGenerateError("");
      }
    } catch (deleteError) {
      if (activeUserIdRef.current === ownerId) {
        setVaultError(messageFrom(deleteError, "Could not delete this voice."));
      }
    } finally {
      if (activeUserIdRef.current === ownerId) setDeletingVoiceId(null);
    }
  };

  if (authLoading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-4">
        {authError && (
          <p className="mx-auto max-w-xl rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
            {authError}
          </p>
        )}
        <AuthCard />
      </div>
    );
  }

  const step1Done = name.trim().length > 0;
  const canClone = step1Done && !!sample && consent && !cloning && !cloned;
  const script = SCRIPTS[lang][scriptIdx] ?? SCRIPTS[lang][0];

  const handleLanguageChange = (nextLang: Lang) => {
    if (nextLang === lang) return;

    // A sample and a selected voice belong to the language they were created for.
    cloneRequestRef.current += 1;
    generateRequestRef.current += 1;
    setLang(nextLang);
    setScriptIdx(0);
    setSample(null);
    setConsent(false);
    setCloning(false);
    setCloned(false);
    setVoiceId("");
    setGenerating(false);
    setOutput(null);
    setCloneError("");
    setGenerateError("");
  };

  const createClone = async () => {
    if (!sample || !step1Done || !consent || cloning || cloned) return;

    const ownerId = user.id;
    const requestId = ++cloneRequestRef.current;
    const sampleToClone = sample;
    const nameToSave = name.trim();
    const languageToSave = lang;

    const isCurrentRequest = () =>
      activeUserIdRef.current === ownerId && cloneRequestRef.current === requestId;

    setCloning(true);
    setCloneError("");
    setGenerateError("");

    try {
      const wav = await toWav(sampleToClone);
      if (!isCurrentRequest()) return;

      const form = new FormData();
      form.append("file", new File([wav], "sample.wav", { type: "audio/wav" }));
      form.append("name", nameToSave);
      form.append("language", SARVAM_LANG[languageToSave]);

      const result = await runCreateVoice({ data: form });
      if (!isCurrentRequest()) return;
      if (!result?.voice_id) {
        throw new Error("The voice service did not return a voice ID.");
      }

      // Keep the newly created voice usable even if the optional vault insert fails.
      setVoiceId(result.voice_id);
      setCloned(true);
      setOutput(null);
      setSample(null);
      setConsent(false);

      const { data: inserted, error: insertError } = await supabase
        .from("cloned_voices")
        .insert({
          user_id: ownerId,
          voice_id: result.voice_id,
          name: nameToSave,
          language: languageToSave,
        })
        .select()
        .single();

      if (!isCurrentRequest()) return;

      if (insertError) {
        setCloneError(
          "Your voice was created and is ready to use, but it could not be saved to your Voice Vault. " +
            messageFrom(insertError, "Please check your connection and database permissions."),
        );
      } else if (inserted) {
        setSavedVoices((previous) => [inserted as SavedVoice, ...previous]);
      } else {
        setCloneError(
          "Your voice was created and is ready to use, but the Voice Vault did not confirm that it was saved.",
        );
      }

      window.setTimeout(() => {
        if (isCurrentRequest()) {
          document.getElementById("playground")?.scrollIntoView({ behavior: "smooth" });
        }
      }, 50);
    } catch (cloneError) {
      if (isCurrentRequest()) {
        setCloneError(
          messageFrom(cloneError, "Voice cloning failed. Try a longer, clearer sample."),
        );
      }
    } finally {
      if (isCurrentRequest()) setCloning(false);
    }
  };

  const generate = async () => {
    const textToGenerate = text.trim();
    const voiceIdToUse = voiceId;
    const languageToUse = lang;
    const paceToUse = speed;
    const ownerId = user.id;

    if (!voiceIdToUse || !textToGenerate || generating) return;

    const requestId = ++generateRequestRef.current;
    const isCurrentRequest = () =>
      activeUserIdRef.current === ownerId && generateRequestRef.current === requestId;

    setGenerating(true);
    setGenerateError("");
    setOutput(null);

    try {
      const result = await runGenerateSpeech({
        data: {
          voice_id: voiceIdToUse,
          text: textToGenerate,
          language_code: SARVAM_LANG[languageToUse],
          pace: paceToUse,
        },
      });

      if (!isCurrentRequest()) return;
      if (!result?.audio) {
        throw new Error("The speech service returned an empty audio response.");
      }

      setOutput(base64ToMp3(result.audio));
    } catch (generationError) {
      if (isCurrentRequest()) {
        setGenerateError(
          messageFrom(generationError, "Could not generate audio. Try again in a moment."),
        );
      }
    } finally {
      if (isCurrentRequest()) setGenerating(false);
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
                {user.user_metadata?.full_name || user.email || "Creator"}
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
            <p className="text-[11px] text-muted-foreground">Your saved voices</p>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleLogout}
            disabled={logoutLoading}
            className="rounded-full border-white/15 bg-white/5 px-4 hover:bg-white/10"
          >
            {logoutLoading ? (
              <Loader2 className="mr-1.5 size-3.5 animate-spin" />
            ) : (
              <LogOut className="mr-1.5 size-3.5" />
            )}
            Log Out
          </Button>
        </div>
      </div>

      {vaultError && (
        <p className="mb-5 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive" role="alert">
          {vaultError}
        </p>
      )}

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

            {vaultLoading ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-black/20 p-6 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading saved voices...
              </div>
            ) : savedVoices.length > 0 ? (
              <div className="max-h-[520px] space-y-2.5 overflow-y-auto pr-1">
                {savedVoices.map((voice, index) => {
                  const isSelected = cloned && voiceId === voice.voice_id;
                  const orbColors = [
                    "from-blue-500 to-indigo-600",
                    "from-amber-400 to-rose-500",
                    "from-emerald-400 to-teal-600",
                    "from-fuchsia-500 to-purple-600",
                  ];
                  const gradientClass = orbColors[index % orbColors.length];

                  return (
                    <div
                      key={voice.id}
                      className={
                        "group relative flex items-center justify-between rounded-2xl border p-3 transition-all duration-300 " +
                        (isSelected
                          ? "border-primary/70 bg-primary/15 shadow-glow"
                          : "border-white/10 bg-black/30 hover:border-white/25 hover:bg-white/5")
                      }
                    >
                      <button
                        type="button"
                        onClick={() => selectSavedVoice(voice)}
                        disabled={deletingVoiceId !== null}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-not-allowed"
                      >
                        <span
                          className={
                            "flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-white shadow-md " +
                            gradientClass
                          }
                        >
                          <Mic className="size-4" />
                        </span>

                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate font-display text-sm font-semibold text-foreground">
                              {voice.name}
                            </span>
                            {isSelected && (
                              <span className="size-2 shrink-0 animate-pulse rounded-full bg-primary" />
                            )}
                          </span>
                          <span className="mt-0.5 inline-block rounded-md bg-white/5 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                            {voice.language === "ta" ? "தமிழ் · Tamil" : "EN-IN · English"}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-label={"Delete " + voice.name}
                        onClick={() => void deleteSavedVoice(voice.id)}
                        disabled={deletingVoiceId !== null}
                        className="ml-2 rounded-xl p-2 text-muted-foreground opacity-70 transition hover:bg-destructive/15 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-40 group-hover:opacity-100"
                      >
                        {deletingVoiceId === voice.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Trash2 className="size-4" />
                        )}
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
                  onChange={(event) => setName(event.target.value)}
                  disabled={cloned}
                  maxLength={80}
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
                    onClick={() => handleLanguageChange("en")}
                    aria-pressed={lang === "en"}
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
                    onClick={() => handleLanguageChange("ta")}
                    aria-pressed={lang === "ta"}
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
              done={cloned || (!!sample && consent)}
              active={step1Done}
            />

            {/* Illuminated Teleprompter Box */}
            <div className="relative mb-6 overflow-hidden rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/15 via-black/50 to-purple-950/30 p-6 shadow-glow">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-primary">
                  <Radio className="size-3.5 animate-pulse" /> Teleprompter Script
                </span>
                <div className="flex gap-1.5">
                  {SCRIPTS[lang].map((scriptOption, index) => (
                    <button
                      key={scriptOption.title}
                      type="button"
                      onClick={() => setScriptIdx(index)}
                      aria-pressed={index === scriptIdx}
                      className={
                        "rounded-full px-3.5 py-1 text-xs font-medium transition " +
                        (index === scriptIdx
                          ? "bg-primary text-primary-foreground shadow-sm"
                          : "bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-foreground") +
                        (lang === "ta" ? " font-tamil" : "")
                      }
                    >
                      {scriptOption.title}
                    </button>
                  ))}
                </div>
              </div>
              <p
                className={
                  "text-lg leading-relaxed text-foreground/95 " +
                  (lang === "ta" ? "font-tamil" : "")
                }
              >
                “{script?.text}”
              </p>
            </div>

            <Recorder
              audio={sample}
              onAudio={(nextSample) => {
                setSample(nextSample);
                if (nextSample) {
                  // A newly recorded sample starts a new clone workflow.
                  cloneRequestRef.current += 1;
                  generateRequestRef.current += 1;
                  setCloning(false);
                  setCloned(false);
                  setVoiceId("");
                  setGenerating(false);
                  setOutput(null);
                  setGenerateError("");
                  setCloneError("");
                }
              }}
            />

            <div className="mt-6 flex items-start gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3.5 text-sm">
              <Checkbox
                id="voice-consent"
                checked={consent}
                onCheckedChange={(checked) => setConsent(checked === true)}
                className="mt-0.5"
              />
              <Label htmlFor="voice-consent" className="cursor-pointer text-muted-foreground">
                I confirm I have permission to clone this voice.
              </Label>
            </div>

            <Button
              variant="glow"
              size="lg"
              className="mt-6 h-13 w-full rounded-2xl text-base font-semibold shadow-glow"
              disabled={!canClone}
              onClick={() => void createClone()}
            >
              {cloning ? (
                <Loader2 className="mr-2 animate-spin" />
              ) : (
                <Sparkles className="mr-2" />
              )}
              {cloning ? "Creating Voice Clone..." : "Synthesize Voice Clone"}
            </Button>

            {!canClone && !cloning && !cloned && (
              <p className="mt-2.5 text-center text-xs text-muted-foreground">
                {!step1Done
                  ? "Enter a voice profile name above"
                  : !sample
                    ? "Record or upload a 15-second sample"
                    : "Confirm permission checkbox"}{" "}
                to unlock cloning.
              </p>
            )}

            {cloning && (
              <div
                className="mt-6 space-y-3 rounded-2xl border border-white/10 bg-black/40 p-5"
                role="status"
                aria-live="polite"
              >
                <div className="flex h-14 items-center justify-center gap-1">
                  {Array.from({ length: 24 }).map((_, index) => (
                    <div
                      key={index}
                      className="w-1.5 animate-wave rounded-full bg-gradient-brand"
                      style={{ animationDelay: index * 60 + "ms" }}
                    />
                  ))}
                </div>
                <p className="text-center text-sm font-medium text-foreground">
                  Creating your voice clone. This may take a moment.
                </p>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full w-1/3 animate-pulse rounded-full bg-gradient-brand" />
                </div>
              </div>
            )}

            {cloneError && (
              <p className="mt-3 text-center text-sm text-destructive" role="alert">
                {cloneError}
              </p>
            )}
          </section>

          {/* Step 3 */}
          <section
            id="playground"
            className={luxuryCard + (cloned ? "" : " pointer-events-none opacity-45")}
            aria-disabled={!cloned}
          >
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
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>SCRIPT INPUT (TAMIL OR ENGLISH)</span>
                    <span>
                      {text.length} / {MAX_TEXT}
                    </span>
                  </div>
                  <Textarea
                    aria-label="Text to speak"
                    rows={4}
                    maxLength={MAX_TEXT}
                    disabled={generating}
                    placeholder="வணக்கம்! Hello, type anything to hear it spoken in your cloned voice…"
                    className="rounded-2xl border-white/10 bg-black/40 p-4 font-tamil text-base focus-visible:border-primary"
                    value={text}
                    onChange={(event) => {
                      setText(event.target.value);
                      setGenerateError("");
                    }}
                  />
                </div>

                <div className="rounded-2xl border border-white/5 bg-black/30 p-5">
                  <div className="mb-3 flex justify-between text-sm">
                    <Label className="font-medium">Speaking Pace</Label>
                    <span className="font-mono text-xs text-primary">
                      {speed.toFixed(1)}×
                    </span>
                  </div>
                  <Slider
                    aria-label="Speed"
                    disabled={generating}
                    min={0.5}
                    max={2}
                    step={0.1}
                    value={[speed]}
                    onValueChange={(values) => setSpeed(values[0] ?? 1)}
                  />
                </div>

                <p className="text-xs text-muted-foreground">
                  This screen currently sends the selected voice, text, language, and speaking pace with each request. A stability value is not part of the current request.
                </p>

                <Button
                  variant="glow"
                  size="lg"
                  className="h-13 w-full rounded-2xl text-base font-semibold shadow-glow"
                  disabled={!text.trim() || generating}
                  onClick={() => void generate()}
                >
                  {generating ? (
                    <Loader2 className="mr-2 animate-spin" />
                  ) : (
                    <Wand2 className="mr-2" />
                  )}
                  {generating ? "Generating Audio..." : "Generate Master Audio"}
                </Button>

                {generateError && (
                  <p className="text-sm text-destructive" role="alert">
                    {generateError}
                  </p>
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
