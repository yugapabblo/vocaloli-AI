import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Sparkles, Trash2, Volume2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { base64ToMp3, toWav } from "@/lib/audio";
import { createVoice, generateSpeech } from "@/lib/sarvam.functions";
import { getDeviceId, supabase, type SavedVoice } from "@/lib/supabase";
import { Recorder } from "./Recorder";
import { WavePlayer } from "./WavePlayer";
import { SCRIPTS, type Lang } from "./scripts";

const STAGES = ["Analyzing voice sample…", "Extracting vocal timbre…", "Training voice model…", "Finalizing clone…"];
const SARVAM_LANG: Record<Lang, "en-IN" | "ta-IN"> = { en: "en-IN", ta: "ta-IN" };
const MAX_TEXT = 1000;

function StepHeader({ n, title, done, active }: { n: number; title: string; done: boolean; active: boolean }) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${done ? "bg-gradient-brand text-primary-foreground" : active ? "border-2 border-primary text-primary" : "border border-border text-muted-foreground"}`}>
        {done ? <Check className="size-4" /> : n}
      </span>
      <h3 className="font-display text-xl font-semibold">{title}</h3>
    </div>
  );
}

function messageFrom(error: unknown, fallback: string) {
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

export function Studio() {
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
    const loadVoices = async () => {
      const deviceId = getDeviceId();
      if (!deviceId) return;
      const { data } = await supabase
        .from("cloned_voices")
        .select("*")
        .eq("device_id", deviceId)
        .order("created_at", { ascending: false });
      if (data) setSavedVoices(data as SavedVoice[]);
    };
    loadVoices();
  }, []);

  const selectSavedVoice = (v: SavedVoice) => {
    setVoiceId(v.voice_id);
    setName(v.name);
    setLang(v.language);
    setCloned(true);
    setOutput(null);
    setTimeout(() => document.getElementById("playground")?.scrollIntoView({ behavior: "smooth" }), 50);
  };

  const deleteSavedVoice = async (id: string) => {
    await supabase.from("cloned_voices").delete().eq("id", id);
    setSavedVoices((prev) => prev.filter((v) => v.id !== id));
  };

  const step1Done = name.trim().length > 0;
  const canClone = step1Done && !!sample && consent && !cloning;
  const script = SCRIPTS[lang][scriptIdx] ?? SCRIPTS[lang][0];

  const createClone = async () => {
    if (!sample) return;
    setCloning(true);
    setStage(0);
    setError("");
    const stageTimer = window.setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 900);
    try {
      const wav = await toWav(sample);
      const form = new FormData();
      form.append("file", new File([wav], "sample.wav", { type: "audio/wav" }));
      form.append("name", name.trim());
      form.append("language", SARVAM_LANG[lang]);
      const result = await runCreateVoice({ data: form });

      const deviceId = getDeviceId();
      const { data: inserted } = await supabase
        .from("cloned_voices")
        .insert({
          device_id: deviceId,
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
      setTimeout(() => document.getElementById("playground")?.scrollIntoView({ behavior: "smooth" }), 50);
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
        data: { voice_id: voiceId, text: text.trim(), language_code: SARVAM_LANG[lang], pace: speed },
      });
      setOutput(base64ToMp3(result.audio));
    } catch (e) {
      setError(messageFrom(e, "Could not generate audio. Try again in a moment."));
    } finally {
      setGenerating(false);
    }
  };

  const card = "rounded-2xl border border-border bg-card/70 p-6 backdrop-blur-sm sm:p-8";

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {savedVoices.length > 0 && (
        <section className={card}>
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-lg font-semibold flex items-center gap-2">
              <Volume2 className="size-5 text-primary" /> My Saved Voices
            </h3>
            <span className="text-xs text-muted-foreground">{savedVoices.length} saved</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {savedVoices.map((v) => {
              const isSelected = cloned && voiceId === v.voice_id;
              return (
                <div
                  key={v.id}
                  className={`flex items-center justify-between rounded-xl border p-3 transition ${
                    isSelected ? "border-primary bg-primary/10" : "border-border bg-background/50 hover:border-primary/50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectSavedVoice(v)}
                    className="flex flex-1 flex-col text-left"
                  >
                    <span className="font-medium text-foreground">{v.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {v.language === "ta" ? "தமிழ் (Tamil)" : "English"} · Click to use
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${v.name}`}
                    onClick={() => deleteSavedVoice(v.id)}
                    className="ml-2 rounded-lg p-1.5 text-muted-foreground transition hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className={card}>
        <StepHeader n={1} title="Setup" done={step1Done} active />
        <div className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="space-y-2">
            <Label htmlFor="voice-name">Voice Name</Label>
            <Input id="voice-name" placeholder="e.g. Sheru Bhai's voice" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-border px-4 py-2">
            <span className={lang === "en" ? "font-medium text-foreground" : "text-muted-foreground"}>English</span>
            <Switch
              aria-label="Toggle Tamil"
              checked={lang === "ta"}
              onCheckedChange={(c) => { setLang(c ? "ta" : "en"); setScriptIdx(0); }}
            />
            <span className={`font-tamil ${lang === "ta" ? "font-medium text-foreground" : "text-muted-foreground"}`}>தமிழ்</span>
          </div>
        </div>
      </section>

      <section className={card}>
        <StepHeader n={2} title="Calibration Recording" done={!!sample && consent} active={step1Done} />
        <div className="relative mb-6 overflow-hidden rounded-xl border border-primary/40 bg-gradient-card p-5 shadow-glow">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-widest text-primary">Read This Phrase</span>
            <div className="flex gap-1">
              {SCRIPTS[lang].map((s, i) => (
                <button
                  key={s.title}
                  onClick={() => setScriptIdx(i)}
                  className={`rounded-full px-3 py-1 text-xs transition ${i === scriptIdx ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"} ${lang === "ta" ? "font-tamil" : ""}`}
                >
                  {s.title}
                </button>
              ))}
            </div>
          </div>
          <p className={`text-lg leading-relaxed ${lang === "ta" ? "font-tamil" : ""}`}>{script?.text}</p>
        </div>
        <Recorder audio={sample} onAudio={setSample} />
        <label className="mt-6 flex cursor-pointer items-start gap-3 text-sm">
          <Checkbox checked={consent} onCheckedChange={(c) => setConsent(c === true)} className="mt-0.5" />
I confirm I have permission to clone this voice.


{cloning ?  : } Create Voice Clone

{!canClone && !cloning && !cloned && (
{!step1Done ? "Add a voice name" : !sample ? "Record or upload a sample" : "Tick the permission box"} to continue.
)}
{cloning && (


{Array.from({ length: 24 }).map((_, i) => (
<div key={i} className="w-1.5 animate-wave rounded-full bg-gradient-brand" style={{ animationDelay: ${i * 60}ms }} />
))}
{STAGES[stage]}
)}
{error && !cloning && {error}}
{cloned ? (
Voice "{name}" is ready. Type in English or Tamil.
<Textarea
aria-label="Text to speak"
rows={4}
maxLength={MAX_TEXT}
placeholder="வணக்கம்! Hello, this is my cloned voice…"
className="font-tamil text-base"
value={text}
onChange={(e) => setText(e.target.value)}
/>


Speed{speed.toFixed(1)}×
<Slider aria-label="Speed" min={0.5} max={2} step={0.1} value={[speed]} onValueChange={(v) => setSpeed(v[0] ?? 1)} />


Stability{Math.round(stability * 100)}%
<Slider aria-label="Stability" min={0} max={1} step={0.05} value={[stability]} onValueChange={(v) => setStability(v[0] ?? 0.6)} />


<Button variant="glow" size="lg" className="w-full rounded-full" disabled={!text.trim() || generating} onClick={generate}>
{generating ?  : } Generate Audio

{error && {error}}
{output && <WavePlayer blob={output} filename={${name.trim() || "kural"}-speech.mp3} />}

) : (
Create your voice clone to unlock the playground.
)}

);
}
