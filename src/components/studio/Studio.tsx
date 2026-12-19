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
import { base64ToWav, enhanceGeneratedVoice, joinWavChunks, normalizeGeneratedAudioLevel, toWav, type VoiceSampleReport } from "@/lib/audio";
import { createVoice, deleteVoice, generateSpeech, getVoiceDetails, rewriteScript } from "@/lib/sarvam.functions";
import { supabase, type SavedVoice } from "@/lib/supabase";
import { normalizeSpeechText, splitTextIntoChunks } from "@/lib/text-front-end";
import { AuthCard } from "./AuthCard";
import { Recorder } from "./Recorder";
import { WavePlayer } from "./WavePlayer";
import { BenchmarkExporter } from "./BenchmarkExporter";
import { SCRIPTS, type Lang } from "./scripts";

const SARVAM_LANG: Record<Lang, "en-IN" | "ta-IN"> = {
  en: "en-IN",
  ta: "ta-IN",
};
const MAX_TEXT = 20000;
const MAX_PROVIDER_CHUNK = 900;
type CloneStyle = "conversational" | "audiobooks" | "entertainment" | "sales";
type DeliveryStyle = "natural" | "storytelling" | "warm" | "energetic" | "calm";
type TamilRegister = "neutral" | "chennai";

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
  const [cloneStyle, setCloneStyle] = useState<CloneStyle>("conversational");
  const [outputLang, setOutputLang] = useState<Lang>("en");
  const [scriptIdx, setScriptIdx] = useState(0);
  const [sample, setSample] = useState<Blob | null>(null);
  const [consent, setConsent] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [cloned, setCloned] = useState(false);
  const [voiceId, setVoiceId] = useState("");
  const [text, setText] = useState("");
  const [speed, setSpeed] = useState(1);
  const [deliveryStyle, setDeliveryStyle] = useState<DeliveryStyle>("natural");
  const [tamilRegister, setTamilRegister] = useState<TamilRegister>("neutral");
  const [rewritePreview, setRewritePreview] = useState<string | null>(null);
  const [rewriting, setRewriting] = useState(false);
  const [rewriteError, setRewriteError] = useState("");
  const [studioMaster, setStudioMaster] = useState(false);
  const [normalizeLevel, setNormalizeLevel] = useState(false);
  const [smoothChunkJoins, setSmoothChunkJoins] = useState(false);
  const [enableQc, setEnableQc] = useState(true);
  const [textNormalizationEnabled, setTextNormalizationEnabled] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [output, setOutput] = useState<Blob | null>(null);
  const [cloneError, setCloneError] = useState("");
  const [generateError, setGenerateError] = useState("");
  const [vaultError, setVaultError] = useState("");
  const [savedVoices, setSavedVoices] = useState<SavedVoice[]>([]);
  const [deletingVoiceId, setDeletingVoiceId] = useState<string | null>(null);
  const [qualityReport, setQualityReport] = useState<VoiceSampleReport | null>(null);
  const [referenceText, setReferenceText] = useState("");
  const [referenceAudioUrl, setReferenceAudioUrl] = useState("");
  const [referenceLoading, setReferenceLoading] = useState(false);
  const [referenceError, setReferenceError] = useState("");
  const [identityTestAudio, setIdentityTestAudio] = useState<Blob | null>(null);
  const [identityTestBusy, setIdentityTestBusy] = useState(false);
  const [identityTestError, setIdentityTestError] = useState("");
  const [identityReviewed, setIdentityReviewed] = useState(false);

  const runCreateVoice = useServerFn(createVoice);
  const runGenerateSpeech = useServerFn(generateSpeech);
  const runGetVoiceDetails = useServerFn(getVoiceDetails);
  const runDeleteVoice = useServerFn(deleteVoice);
  const runRewriteScript = useServerFn(rewriteScript);

  // These refs prevent work started under one login from updating another login's UI.
  const activeUserIdRef = useRef<string | null>(null);
  const cloneRequestRef = useRef(0);
  const generateRequestRef = useRef(0);
  const previousUserIdRef = useRef<string | null | undefined>(undefined);
  const voiceDetailsRequestRef = useRef(0);
  const identityTestRequestRef = useRef(0);
  const rewriteRequestRef = useRef(0);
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
    setCloneStyle("conversational");
    setOutputLang("en");
    setScriptIdx(0);
    setSample(null);
    setConsent(false);
    setCloning(false);
    setCloned(false);
    setVoiceId("");
    setText("");
    setSpeed(1);
    setDeliveryStyle("natural");
    setTamilRegister("neutral");
    setRewritePreview(null);
    setRewriting(false);
    setRewriteError("");
    setStudioMaster(false);
    setGenerating(false);
    setOutput(null);
    setCloneError("");
    setGenerateError("");
    setVaultError("");
    setVaultLoading(false);
    setSavedVoices([]);
    setDeletingVoiceId(null);
    setQualityReport(null);
    setReferenceText("");
    setReferenceAudioUrl("");
    setReferenceLoading(false);
    setReferenceError("");
    setIdentityTestAudio(null);
    setIdentityTestBusy(false);
    setIdentityTestError("");
    setIdentityReviewed(false);
    voiceDetailsRequestRef.current += 1;
    identityTestRequestRef.current += 1;
    rewriteRequestRef.current += 1;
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

  const selectSavedVoice = async (voice: SavedVoice) => {
    const detailsRequestId = ++voiceDetailsRequestRef.current;
    identityTestRequestRef.current += 1;
    rewriteRequestRef.current += 1;
    setRewriting(false);
    setRewritePreview(null);
    setRewriteError("");
    cloneRequestRef.current += 1;
    generateRequestRef.current += 1;
    setCloning(false);
    setGenerating(false);
    setVoiceId(voice.voice_id);
    setName(voice.name);
    setLang(voice.language);
    setOutputLang(voice.language);
    setScriptIdx(0);
    setSample(null);
    setQualityReport(null);
    setConsent(false);
    setCloned(true);
    setOutput(null);
    setGenerateError("");
    setCloneError("");
    setReferenceText("");
    setReferenceAudioUrl("");
    setReferenceError("");
    setText("");
    setIdentityTestAudio(null);
    setIdentityTestError("");
    setIdentityReviewed(false);
    setReferenceLoading(true);

    try {
      const details = await runGetVoiceDetails({ data: { id: voice.id } });
      if (voiceDetailsRequestRef.current !== detailsRequestId) return;
      setReferenceText(details.reference_text ?? "");
      setReferenceAudioUrl(details.reference_audio_url ?? "");
      if (!details.reference_audio_url) {
        setReferenceError(
          "The original recording link is unavailable right now. Your saved voice remains usable, but an A/B identity comparison cannot be completed.",
        );
      }
      setText(details.reference_text ?? "");
    } catch (detailsError) {
      if (voiceDetailsRequestRef.current === detailsRequestId) {
        setReferenceError(messageFrom(detailsError, "Could not load the original voice reference."));
      }
    } finally {
      if (voiceDetailsRequestRef.current === detailsRequestId) setReferenceLoading(false);
    }

    window.setTimeout(() => {
      document.getElementById("identity-review")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const refreshSelectedReference = async () => {
    const selectedVoice = savedVoices.find((voice) => voice.voice_id === voiceId);
    if (!selectedVoice || referenceLoading) return;

    const requestId = ++voiceDetailsRequestRef.current;
    setReferenceLoading(true);
    setReferenceError("");
    setReferenceText("");
    setReferenceAudioUrl("");
    setIdentityTestAudio(null);
    setIdentityTestError("");
    setIdentityReviewed(false);

    try {
      const details = await runGetVoiceDetails({ data: { id: selectedVoice.id } });
      if (voiceDetailsRequestRef.current !== requestId) return;
      setReferenceText(details.reference_text ?? "");
      setReferenceAudioUrl(details.reference_audio_url ?? "");
      if (!details.reference_audio_url) {
        setReferenceError("The voice provider did not return a reference-audio link. Try again shortly.");
      }
      if (details.reference_text) setText(details.reference_text);
    } catch (detailsError) {
      if (voiceDetailsRequestRef.current === requestId) {
        setReferenceError(messageFrom(detailsError, "Could not refresh the original voice reference."));
      }
    } finally {
      if (voiceDetailsRequestRef.current === requestId) setReferenceLoading(false);
    }
  };

  const deleteSavedVoice = async (id: string) => {
    if (!user || deletingVoiceId) return;
    const voiceToDelete = savedVoices.find((voice) => voice.id === id);
    if (!voiceToDelete) return;
    if (!window.confirm('Delete "' + voiceToDelete.name + '" permanently? This also removes its cloned audio from the voice provider.')) return;

    const ownerId = user.id;
    setDeletingVoiceId(id);
    setVaultError("");

    try {
      await runDeleteVoice({ data: { id } });
      if (activeUserIdRef.current !== ownerId) return;
      setSavedVoices((previous) => previous.filter((voice) => voice.id !== id));

      if (voiceToDelete.voice_id === voiceId) {
        cloneRequestRef.current += 1;
        generateRequestRef.current += 1;
        voiceDetailsRequestRef.current += 1;
        identityTestRequestRef.current += 1;
        setVoiceId("");
        setCloned(false);
        setCloning(false);
        setGenerating(false);
        setOutput(null);
        setSample(null);
        setQualityReport(null);
        setReferenceText("");
        setReferenceAudioUrl("");
        setReferenceError("");
        setReferenceLoading(false);
        setIdentityTestAudio(null);
        setIdentityTestBusy(false);
        setIdentityTestError("");
        setIdentityReviewed(false);
        setText("");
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
  const canClone = step1Done && !!sample && qualityReport?.canClone === true && consent && !cloning && !cloned;
  const script = SCRIPTS[lang][scriptIdx] ?? SCRIPTS[lang][0];

  const handleLanguageChange = (nextLang: Lang) => {
    if (nextLang === lang) return;

    // A sample and a selected voice belong to the language they were created for.
    cloneRequestRef.current += 1;
    generateRequestRef.current += 1;
    rewriteRequestRef.current += 1;
    setRewriting(false);
    setLang(nextLang);
    setCloneStyle("conversational");
    setOutputLang(nextLang);
    setRewritePreview(null);
    setRewriteError("");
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
    setQualityReport(null);
    setReferenceText("");
    setReferenceAudioUrl("");
    setReferenceError("");
    setIdentityTestAudio(null);
    setIdentityTestError("");
    setIdentityReviewed(false);
  };

  const createClone = async () => {
    if (!sample || !step1Done || qualityReport?.canClone !== true || !consent || cloning || cloned) return;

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
      form.append("file", new File([wav], "reference.wav", { type: "audio/wav" }));
      form.append("name", nameToSave);
      form.append("language", SARVAM_LANG[languageToSave]);
      form.append("style", cloneStyle);
      form.append("permission_confirmed", "true");

      // The server creates the provider voice and persists ownership in one operation.
      const result = await runCreateVoice({ data: form });
      if (!isCurrentRequest()) return;
      if (!result?.voice_id || !result.saved_voice) {
        throw new Error("The voice service did not return a saved voice profile.");
      }

      const savedVoice = result.saved_voice as SavedVoice;
      setVoiceId(result.voice_id);
      setOutputLang(languageToSave);
      setCloned(true);
      setOutput(null);
      setSample(sampleToClone);
      setConsent(false);
      setSavedVoices((previous) => [
        savedVoice,
        ...previous.filter((voice) => voice.id !== savedVoice.id),
      ]);

      setReferenceText(result.reference_text ?? "");
      setReferenceAudioUrl(result.reference_audio_url ?? "");
      setReferenceError(
        result.reference_audio_url
          ? ""
          : "The voice was created, but its original recording link could not be loaded. Try reloading this voice later.",
      );
      setIdentityTestAudio(null);
      setIdentityTestError("");
      setIdentityReviewed(false);
      setText(result.reference_text ?? SCRIPTS[languageToSave][scriptIdx]?.text ?? "");

      window.setTimeout(() => {
        if (isCurrentRequest()) {
          document.getElementById("identity-review")?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 50);
    } catch (cloneError) {
      if (isCurrentRequest()) {
        setCloneError(messageFrom(cloneError, "Voice cloning failed. Try a longer, clearer sample."));
      }
    } finally {
      if (isCurrentRequest()) setCloning(false);
    }
  };

  const runIdentityTest = async () => {
    const voiceIdToTest = voiceId;
    const textToTest = referenceText.trim();
    const ownerId = user.id;
    if (!voiceIdToTest || !textToTest || identityTestBusy || (!referenceAudioUrl && !sample)) return;

    const requestId = ++identityTestRequestRef.current;
    const isCurrentRequest = () =>
      activeUserIdRef.current === ownerId && identityTestRequestRef.current === requestId;

    setIdentityTestBusy(true);
    setIdentityTestError("");
    setIdentityTestAudio(null);
    setIdentityReviewed(false);

    try {
      // Recreate the exact ASR transcript at natural pace for a fair A/B comparison.
      const result = await runGenerateSpeech({
        data: {
          voice_id: voiceIdToTest,
          text: textToTest,
          language_code: SARVAM_LANG[lang],
          pace: 1,
        },
      });
      if (!isCurrentRequest()) return;
      if (!result?.audio) throw new Error("The voice identity test returned no audio.");
      setIdentityTestAudio(base64ToWav(result.audio));
    } catch (testError) {
      if (isCurrentRequest()) {
        setIdentityTestError(messageFrom(testError, "Could not generate the identity test. Please try again."));
      }
    } finally {
      if (isCurrentRequest()) setIdentityTestBusy(false);
    }
  };

  const polishScript = async () => {
    const sourceText = text.trim();
    const languageToUse = outputLang;
    const ownerId = user.id;
    if (!sourceText || rewriting) return;

    const requestId = ++rewriteRequestRef.current;
    setRewriting(true);
    setRewriteError("");
    setRewritePreview(null);

    try {
      const normalizedSource = normalizeSpeechText(sourceText, SARVAM_LANG[languageToUse]);
      const scriptChunks = splitTextIntoChunks(normalizedSource, MAX_PROVIDER_CHUNK);
      const rewrittenChunks: string[] = [];

      for (const chunk of scriptChunks) {
        const result = await runRewriteScript({
          data: {
            text: chunk,
            language_code: SARVAM_LANG[languageToUse],
            delivery_style: deliveryStyle,
            tamil_register: languageToUse === "ta" ? tamilRegister : "neutral",
          },
        });

        if (
          activeUserIdRef.current !== ownerId ||
          rewriteRequestRef.current !== requestId
        ) return;
        if (!result?.text?.trim()) throw new Error("The AI returned an empty rewrite for one of the script chunks.");
        rewrittenChunks.push(result.text.trim());
      }

      if (rewrittenChunks.length === 0) throw new Error("There is no text to polish.");
      setRewritePreview(rewrittenChunks.join("\n\n"));
    } catch (rewriteFailure) {
      if (
        activeUserIdRef.current === ownerId &&
        rewriteRequestRef.current === requestId
      ) {
        setRewriteError(
          messageFrom(rewriteFailure, "Could not polish this script. Please try again."),
        );
      }
    } finally {
      if (
        activeUserIdRef.current === ownerId &&
        rewriteRequestRef.current === requestId
      ) setRewriting(false);
    }
  };

  const generate = async () => {
    const textToGenerate = text.trim();
    const voiceIdToUse = voiceId;
    const languageToUse = outputLang;
    const paceToUse = speed;
    const studioMasterToUse = studioMaster;
    const normalizeLevelToUse = normalizeLevel;
    const smoothChunkJoinsToUse = smoothChunkJoins;
    const enableQcToUse = enableQc;
    const textNormalizationToUse = textNormalizationEnabled;
    const ownerId = user.id;

    if (!voiceIdToUse || !textToGenerate || generating) return;

    const requestId = ++generateRequestRef.current;
    const isCurrentRequest = () =>
      activeUserIdRef.current === ownerId && generateRequestRef.current === requestId;

    setGenerating(true);
    setGenerateError("");
    setOutput(null);

    try {
      const normalizedText = normalizeSpeechText(textToGenerate, SARVAM_LANG[languageToUse]);
      const textChunks = splitTextIntoChunks(normalizedText, MAX_PROVIDER_CHUNK);
      const generatedChunks: Blob[] = [];

      for (const chunk of textChunks) {
        const result = await runGenerateSpeech({
          data: {
            voice_id: voiceIdToUse,
            text: chunk,
            language_code: SARVAM_LANG[languageToUse],
            pace: paceToUse,
            enable_qc: enableQcToUse,
            enable_text_normalization: textNormalizationToUse,
          },
        });

        if (!isCurrentRequest()) return;
        if (!result?.audio) throw new Error("The speech service returned an empty audio response for one of the chunks.");
        generatedChunks.push(base64ToWav(result.audio));
      }

      if (generatedChunks.length === 0) throw new Error("There is no text to generate.");
      const generatedAudio = generatedChunks.length === 1
        ? generatedChunks[0]!
        : await joinWavChunks(generatedChunks, smoothChunkJoinsToUse ? 12 : 0);
      let finalAudio = generatedAudio;
      if (studioMasterToUse) finalAudio = await enhanceGeneratedVoice(finalAudio);
      if (normalizeLevelToUse) finalAudio = await normalizeGeneratedAudioLevel(finalAudio);
      if (!isCurrentRequest()) return;
      setOutput(finalAudio);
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
            <div className="mb-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-xl bg-primary/15 text-primary">
                  <AudioWaveform className="size-4" />
                </span>
                <div>
                  <h3 className="font-display text-base font-bold text-foreground">
                    Manage voices
                  </h3>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-primary">
                    Stage 05 · Manage
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Your private voice collection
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

        {/* Right Column: Five-stage Voice Identity Studio */}
        <div className="space-y-6">
          {/* Step 1: Voice profile */}
          <section className={luxuryCard}>
            <StepHeader
              n={1}
              title="Capture Your Voice"
              subtitle="Set up the voice profile, then record a clean reference sample"
              done={cloned || (!!sample && qualityReport?.canClone === true)}
              active={step1Done}
            />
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
                  Reference language
                </span>
                <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-1">
                  <button
                    type="button"
                    onClick={() => handleLanguageChange("en")}
                    disabled={cloned || cloning}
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
                    disabled={cloned || cloning}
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

            <div className="mt-5 space-y-2">
              <Label htmlFor="clone-style" className="text-xs uppercase tracking-wider text-muted-foreground">
                Voice use style
              </Label>
              <select
                id="clone-style"
                value={cloneStyle}
                disabled={cloned || cloning}
                onChange={(event) => setCloneStyle(event.target.value as CloneStyle)}
                className="h-11 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-sm text-foreground outline-none transition focus:border-primary disabled:opacity-60"
              >
                <option value="conversational">Conversational · Everyday speech</option>
                <option value="audiobooks">Audiobooks · Long-form narration</option>
                <option value="entertainment">Entertainment · Expressive content</option>
                <option value="sales">Sales · Promotional delivery</option>
              </select>
              <p className="text-xs leading-relaxed text-muted-foreground">
                This selects Sarvam’s documented voice-creation style. It guides the clone’s use case; it does not train a separate custom model.
              </p>
            </div>
          </section>

          {/* Step 1 continues: reference recording */}
          <section className={luxuryCard}>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-primary">
                  Reference recording
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Read the passage naturally, or upload a clean recording of the same speaker.
                </p>
              </div>
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-medium text-muted-foreground">
                10–15 seconds recommended
              </span>
            </div>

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
              onQualityChange={setQualityReport}
              onAudio={(nextSample) => {
                // Starting a replacement recording or uploading a new file invalidates
                // any clone and identity review based on the previous reference.
                cloneRequestRef.current += 1;
                generateRequestRef.current += 1;
                voiceDetailsRequestRef.current += 1;
                identityTestRequestRef.current += 1;
                setSample(nextSample);
                setQualityReport(null);
                setCloning(false);
                setCloned(false);
                setVoiceId("");
                setGenerating(false);
                setOutput(null);
                setReferenceText("");
                setReferenceAudioUrl("");
                setReferenceLoading(false);
                setReferenceError("");
                setIdentityTestAudio(null);
                setIdentityTestBusy(false);
                setIdentityTestError("");
                setIdentityReviewed(false);
                setGenerateError("");
                setCloneError("");
              }}
            />


          </section>

          {/* Step 2: Create and save the voice identity */}
          <section className={luxuryCard}>
            <StepHeader
              n={2}
              title="Create Voice Identity"
              subtitle="Turn the reference recording into a reusable, securely saved voice"
              done={cloned}
              active={step1Done && !!sample && qualityReport?.canClone === true}
            />

            {cloned ? (
              <div className="flex items-start gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                <Check className="mt-0.5 size-5 shrink-0 text-emerald-400" />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Voice identity created and saved
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {name} is now available in your Voice Vault. Continue to the identity review before generating new speech.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="mt-6 flex items-start gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3.5 text-sm">
              <Checkbox
                id="voice-consent"
                checked={consent}
                onCheckedChange={(checked) => setConsent(checked === true)}
                className="mt-0.5"
              />
              <Label htmlFor="voice-consent" className="cursor-pointer text-muted-foreground">
                I own this voice or have the speaker’s explicit permission to clone and use it. I will not use the result to impersonate or mislead anyone.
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
                    ? "Record or upload a 10–15 second sample"
                    : qualityReport === null
                      ? "Checking reference audio quality"
                      : !qualityReport.canClone
                        ? "Improve the reference recording before cloning"
                        : "Confirm that you have permission to clone this voice"}{" "}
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
              </div>
            )}
          </section>


          {/* Step 3: Voice identity review */}
          <section id="identity-review" className={luxuryCard + (cloned ? "" : " pointer-events-none opacity-45")}>
            <StepHeader
              n={3}
              title="Voice Identity Review"
              subtitle="Compare the original recording against a same-text clone"
              done={identityReviewed}
              active={cloned}
            />

            {cloned ? (
              <div className="space-y-5">
                {referenceLoading ? (
                  <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/20 p-4 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" /> Loading your original reference…
                  </div>
                ) : (
                  <>
                    <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-primary">
                        Sarvam's recognised reference transcript
                      </p>
                      {referenceText ? (
                        <p className={"text-sm leading-relaxed text-foreground " + (lang === "ta" ? "font-tamil" : "")}>
                          “{referenceText}”
                        </p>
                      ) : (
                        <p className="text-sm text-muted-foreground">
                          The reference transcript is unavailable. Reload this voice to try retrieving it again.
                        </p>
                      )}
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2 rounded-2xl border border-white/10 bg-black/25 p-4">
                        <div>
                          <p className="text-sm font-semibold text-foreground">A · Original voice</p>
                          <p className="text-xs text-muted-foreground">The recording used to create this voice identity</p>
                        </div>
                        {referenceAudioUrl || sample ? (
                          <WavePlayer
                            blob={referenceAudioUrl || sample!}
                            filename="original-voice-reference.wav"
                            showDownload={false}
                            onPlaybackError={() => {
                              setReferenceError(
                                "The original recording link may have expired. Refresh it to load a new playback link.",
                              );
                            }}
                          />
                        ) : (
                          <p className="rounded-xl border border-dashed border-white/10 p-3 text-xs text-muted-foreground">
                            Original reference audio is not currently available.
                          </p>
                        )}
                      </div>

                      <div className="space-y-2 rounded-2xl border border-white/10 bg-black/25 p-4">
                        <div>
                          <p className="text-sm font-semibold text-foreground">B · Cloned voice</p>
                          <p className="text-xs text-muted-foreground">The clone reading exactly the same recognised words</p>
                        </div>
                        {identityTestAudio ? (
                          <WavePlayer blob={identityTestAudio} filename="voice-identity-test.mp3" showDownload={false} />
                        ) : (
                          <div className="flex min-h-[72px] items-center justify-center rounded-xl border border-dashed border-white/10 p-3 text-center text-xs text-muted-foreground">
                            Run the identity test to hear the cloned version here.
                          </div>
                        )}
                      </div>
                    </div>

                    <Button
                      variant="glow"
                      className="w-full rounded-xl"
                      onClick={() => void runIdentityTest()}
                      disabled={
                        !referenceText.trim() ||
                        (!referenceAudioUrl && !sample) ||
                        identityTestBusy ||
                        generating ||
                        referenceLoading
                      }
                    >
                      {identityTestBusy ? (
                        <Loader2 className="mr-2 size-4 animate-spin" />
                      ) : (
                        <AudioWaveform className="mr-2 size-4" />
                      )}
                      {identityTestBusy ? "Generating comparison…" : "Run same-text identity test"}
                    </Button>

                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Listen to both samples. They contain the same words, so you can focus on vocal identity, pronunciation, rhythm and consistency. This is a listening comparison, not an objective similarity score.
                    </p>

                    {referenceError && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
                        <p className="min-w-0 flex-1 text-xs text-amber-200" role="status">{referenceError}</p>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="rounded-lg"
                          onClick={() => void refreshSelectedReference()}
                          disabled={referenceLoading}
                        >
                          {referenceLoading ? <Loader2 className="mr-2 size-3.5 animate-spin" /> : null}
                          Refresh reference
                        </Button>
                      </div>
                    )}
                    {identityTestError && (
                      <p className="text-sm text-destructive" role="alert">{identityTestError}</p>
                    )}

                    <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4">
                      <Checkbox
                        id="identity-reviewed"
                        checked={identityReviewed}
                        disabled={!identityTestAudio || !(referenceAudioUrl || sample)}
                        onCheckedChange={(checked) => setIdentityReviewed(checked === true)}
                        className="mt-0.5"
                      />
                      <Label htmlFor="identity-reviewed" className="cursor-pointer text-sm leading-relaxed text-muted-foreground">
                        I listened to both recordings and confirmed that this clone represents the voice I intended to create.
                      </Label>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-white/10 bg-black/20 p-6 text-center">
                <p className="text-sm text-muted-foreground">
                  Your original and cloned voice recordings will appear here after the voice is created.
                </p>
              </div>
            )}
          </section>

          {/* Step 4: Generate new speech */}
          <section
            id="playground"
            className={luxuryCard + (cloned && identityReviewed ? "" : " pointer-events-none opacity-45")}
            aria-disabled={!cloned || !identityReviewed}
          >
            <StepHeader
              n={4}
              title="Speech Generation"
              subtitle={
                !cloned
                  ? "Create or select a saved voice first"
                  : !identityReviewed
                    ? "Complete the voice identity comparison above to unlock generation"
                    : "Active verified voice: " + name
              }
              done={!!output}
              active={cloned && identityReviewed}
            />

            {cloned && identityReviewed ? (
              <div className="space-y-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>SCRIPT INPUT · {outputLang === "ta" ? "TAMIL" : "ENGLISH"}</span>
                    <span>
                      {text.length} / {MAX_TEXT}
                    </span>
                  </div>
                  <Textarea
                    aria-label="Text to speak"
                    rows={4}
                    maxLength={MAX_TEXT}
                    disabled={generating}
                    placeholder={outputLang === "ta" ? "வணக்கம்! உங்கள் குரலில் பேச வேண்டிய உரையை இங்கே உள்ளிடுங்கள்…" : "Hello! Type what you want your cloned voice to say…"}
                    className={"rounded-2xl border-white/10 bg-black/40 p-4 text-base focus-visible:border-primary " + (outputLang === "ta" ? "font-tamil" : "")}
                    value={text}
                    onChange={(event) => {
                      setText(event.target.value);
                      rewriteRequestRef.current += 1;
                      setRewriting(false);
                      setRewritePreview(null);
                      setRewriteError("");
                      setOutput(null);
                      setGenerateError("");
                    }}
                  />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="delivery-style" className="text-xs uppercase tracking-wider text-muted-foreground">
                        Narration direction
                      </Label>
                      <select
                        id="delivery-style"
                        value={deliveryStyle}
                        disabled={generating || rewriting}
                        onChange={(event) => {
                          rewriteRequestRef.current += 1;
                          setRewriting(false);
                          setDeliveryStyle(event.target.value as DeliveryStyle);
                          setRewritePreview(null);
                          setRewriteError("");
                        }}
                        className="h-11 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-sm text-foreground outline-none focus:border-primary disabled:opacity-60"
                      >
                        <option value="natural">Natural</option>
                        <option value="storytelling">Storytelling</option>
                        <option value="warm">Warm &amp; reassuring</option>
                        <option value="energetic">Energetic</option>
                        <option value="calm">Calm &amp; measured</option>
                      </select>
                    </div>
                    {outputLang === "ta" && (
                      <div className="space-y-2">
                        <Label htmlFor="tamil-register" className="text-xs uppercase tracking-wider text-muted-foreground">
                          Spoken Tamil register
                        </Label>
                        <select
                          id="tamil-register"
                          value={tamilRegister}
                          disabled={generating || rewriting}
                          onChange={(event) => {
                            rewriteRequestRef.current += 1;
                            setRewriting(false);
                            setTamilRegister(event.target.value as TamilRegister);
                            setRewritePreview(null);
                            setRewriteError("");
                          }}
                          className="h-11 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-sm text-foreground outline-none focus:border-primary disabled:opacity-60"
                        >
                          <option value="neutral">Natural, widely understood</option>
                          <option value="chennai">Chennai conversational</option>
                        </select>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="max-w-lg text-xs leading-relaxed text-muted-foreground">
                      AI Script Polish improves natural phrasing and punctuation. It guides delivery; the voice model still determines the final emotion and prosody. Your script is sent to Sarvam for processing and may use API credits.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={generating || rewriting || !text.trim()}
                      onClick={() => void polishScript()}
                      className="rounded-lg"
                    >
                      {rewriting ? <Loader2 className="mr-2 size-3.5 animate-spin" /> : <Sparkles className="mr-2 size-3.5" />}
                      {rewriting ? "Polishing script..." : "AI Script Polish"}
                    </Button>
                  </div>
                  {rewriteError && (
                    <p className="text-sm text-destructive" role="alert">{rewriteError}</p>
                  )}
                  {rewritePreview !== null && (
                    <div className="space-y-3 rounded-2xl border border-primary/25 bg-primary/5 p-4">
                      <div>
                        <p className="text-sm font-semibold text-foreground">AI rewrite preview</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Review and edit the result before applying it to your script.
                        </p>
                      </div>
                      <Textarea
                        aria-label="AI rewrite preview"
                        rows={4}
                        maxLength={MAX_TEXT}
                        value={rewritePreview}
                        disabled={generating}
                        onChange={(event) => setRewritePreview(event.target.value)}
                        className={"rounded-xl border-white/10 bg-black/40 p-3 text-base " + (outputLang === "ta" ? "font-tamil" : "")}
                      />
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button type="button" size="sm" variant="outline" disabled={generating} onClick={() => setRewritePreview(null)}>
                          Discard
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={!rewritePreview.trim() || generating}
                          onClick={() => {
                            setText(rewritePreview);
                            setRewritePreview(null);
                            setOutput(null);
                            setGenerateError("");
                            setRewriteError("");
                            rewriteRequestRef.current += 1;
                          }}
                        >
                          Apply rewrite
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-white/5 bg-black/30 p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <Label className="font-medium">Output language</Label>
                    <span className="text-xs text-muted-foreground">
                      Reference: {lang === "ta" ? "Tamil" : "English"}
                    </span>
                  </div>
                  <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (outputLang !== "en") {
                          rewriteRequestRef.current += 1;
                          setRewriting(false);
                          setRewritePreview(null);
                          setRewriteError("");
                          setOutputLang("en");
                          setText("");
                          setOutput(null);
                          setGenerateError("");
                        }
                      }}
                      disabled={generating}
                      aria-pressed={outputLang === "en"}
                      className={
                        "rounded-lg px-4 py-2 text-sm font-medium transition-all " +
                        (outputLang === "en"
                          ? "bg-gradient-brand text-primary-foreground shadow-md"
                          : "text-muted-foreground hover:text-foreground")
                      }
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (outputLang !== "ta") {
                          rewriteRequestRef.current += 1;
                          setRewriting(false);
                          setRewritePreview(null);
                          setRewriteError("");
                          setOutputLang("ta");
                          setText("");
                          setOutput(null);
                          setGenerateError("");
                        }
                      }}
                      disabled={generating}
                      aria-pressed={outputLang === "ta"}
                      className={
                        "rounded-lg px-4 py-2 font-tamil text-sm font-medium transition-all " +
                        (outputLang === "ta"
                          ? "bg-gradient-brand text-primary-foreground shadow-md"
                          : "text-muted-foreground hover:text-foreground")
                      }
                    >
                      தமிழ்
                    </button>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                    Enter text in the selected language. Switching languages clears the text so a script in the previous language is not accidentally sent with the new pronunciation setting.
                  </p>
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
                    onValueChange={(values) => {
                      setSpeed(values[0] ?? 1);
                      setOutput(null);
                    }}
                  />
                </div>

                  <div className="space-y-2 rounded-2xl border border-white/5 bg-black/30 p-5">
                    <Label htmlFor="audio-mastering" className="text-xs uppercase tracking-wider text-muted-foreground">
                      Audio rendering
                    </Label>
                    <select
                      id="audio-mastering"
                      value={studioMaster ? "master" : "faithful"}
                      disabled={generating}
                      onChange={(event) => {
                        setStudioMaster(event.target.value === "master");
                        setOutput(null);
                      }}
                      className="h-11 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-sm text-foreground outline-none focus:border-primary disabled:opacity-60"
                    >
                      <option value="faithful">Original model output · Maximum voice fidelity</option>
                      <option value="master">Studio Master · Gentle EQ, compression and peak control</option>
                    </select>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Original model output is the default. Studio Master is optional EQ/compression processing and may subtly change the speaker’s timbre.
                    </p>
                    <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                      <Checkbox
                        id="speech-qc"
                        checked={enableQc}
                        disabled={generating}
                        onCheckedChange={(checked) => {
                          setEnableQc(checked === true);
                          setOutput(null);
                        }}
                        className="mt-0.5"
                      />
                      <Label htmlFor="speech-qc" className="cursor-pointer text-xs leading-relaxed text-muted-foreground">
                        Provider quality check (QC) · compares generated speech against the requested text. Enabled by default; disable only for a controlled A/B test.
                      </Label>
                    </div>
                    <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                      <Checkbox
                        id="speech-text-normalization"
                        checked={textNormalizationEnabled}
                        disabled={generating}
                        onCheckedChange={(checked) => {
                          setTextNormalizationEnabled(checked === true);
                          setOutput(null);
                        }}
                        className="mt-0.5"
                      />
                      <Label htmlFor="speech-text-normalization" className="cursor-pointer text-xs leading-relaxed text-muted-foreground">
                        Provider text normalization · interprets numbers and written forms for speech. Enabled by default; compare both settings using identical prompts.
                      </Label>
                    </div>
                    <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                      <Checkbox
                        id="normalize-audio-level"
                        checked={normalizeLevel}
                        disabled={generating}
                        onCheckedChange={(checked) => {
                          setNormalizeLevel(checked === true);
                          setOutput(null);
                        }}
                        className="mt-0.5"
                      />
                      <Label htmlFor="normalize-audio-level" className="cursor-pointer text-xs leading-relaxed text-muted-foreground">
                        RMS level normalization · gain only, target −18 dBFS RMS, peak ceiling −1 dBFS. This is not LUFS mastering; use it only for an A/B comparison.
                      </Label>
                    </div>
                    <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                      <Checkbox
                        id="smooth-chunk-joins"
                        checked={smoothChunkJoins}
                        disabled={generating}
                        onCheckedChange={(checked) => {
                          setSmoothChunkJoins(checked === true);
                          setOutput(null);
                        }}
                        className="mt-0.5"
                      />
                      <Label htmlFor="smooth-chunk-joins" className="cursor-pointer text-xs leading-relaxed text-muted-foreground">
                        12 ms equal-power crossfade at chunk joins · opt-in. It only affects scripts split into multiple synthesis requests and slightly shortens their total duration.
                      </Label>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Speech is generated from your saved voice profile. Keep the pace near 1.0× when matching the reference performance is your priority.
                  </p>

                <Button
                  variant="glow"
                  size="lg"
                  className="h-13 w-full rounded-2xl text-base font-semibold shadow-glow"
                  disabled={!text.trim() || generating || rewriting}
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
                  <>
                    <WavePlayer
                      blob={output}
                      filename={(name.trim() || "vocal-oli") + "-speech.wav"}
                      generatedScriptOutput
                    />
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      AI-generated speech. Make its synthetic origin clear when sharing it with others.
                    </p>
                  </>
                )}

                <BenchmarkExporter
                  voiceId={voiceId}
                  pace={speed}
                  cloneStyle={cloneStyle}
                  deliveryStyle={deliveryStyle}
                  tamilRegister={tamilRegister}
                  enableQc={enableQc}
                  textNormalization={textNormalizationEnabled}
                  studioMaster={studioMaster}
                  normalizeLevel={normalizeLevel}
                  smoothChunkJoins={smoothChunkJoins}
                  disabled={generating || rewriting}
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-white/10 bg-black/20 p-6 text-center">
                <p className="text-sm text-muted-foreground">
                  {cloned
                    ? "Complete the original-versus-clone identity review above to unlock speech generation."
                    : "Create a voice and complete its identity review before generating new speech."}
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
