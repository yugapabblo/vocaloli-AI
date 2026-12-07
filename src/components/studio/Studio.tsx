import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, Loader2, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { base64ToMp3, toWav } from "@/lib/audio";
import { createVoice, generateSpeech } from "@/lib/sarvam.functions";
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

  const runCreateVoice = useServerFn(createVoice);
  const runGenerateSpeech = useServerFn(generateSpeech);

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
      {/* Step 1 */}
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

      {/* Step 2 */}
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
          <span>I confirm I have permission to clone this voice.</span>
        </label>
        <Button variant="glow" size="lg" className="mt-6 w-full rounded-full" disabled={!canClone} onClick={createClone}>
          {cloning ? <Loader2 className="animate-spin" /> : <Sparkles />} Create Voice Clone
        </Button>
        {!canClone && !cloning && !cloned && (
          <p className="mt-2 text-center text-xs text-muted-foreground">
            {!step1Done ? "Add a voice name" : !sample ? "Record or upload a sample" : "Tick the permission box"} to continue.
          </p>
        )}
        {cloning && (
          <div className="mt-6 space-y-3" role="status">
            <div className="flex h-16 items-center justify-center gap-1">
              {Array.from({ length: 24 }).map((_, i) => (
                <div key={i} className="w-1.5 animate-wave rounded-full bg-gradient-brand" style={{ animationDelay: `${i * 60}ms` }} />
              ))}
            </div>
            <p className="text-center text-sm text-muted-foreground">{STAGES[stage]}</p>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="h-full animate-fill bg-gradient-brand" />
            </div>
          </div>
        )}
        {error && !cloning && <p className="mt-3 text-center text-sm text-destructive">{error}</p>}
      </section>

      {/* Step 3 */}
      <section id="playground" className={`${card} ${cloned ? "" : "pointer-events-none opacity-40"}`} aria-disabled={!cloned}>
        <StepHeader n={3} title="Voice Playground" done={!!output} active={cloned} />
        {cloned ? (
          <div className="space-y-6">
            <p className="text-sm text-muted-foreground">
              Voice <span className="font-medium text-foreground">"{name}"</span> is ready. Type in English or Tamil.
            </p>
            <Textarea
              aria-label="Text to speak"
              rows={4}
              maxLength={MAX_TEXT}
              placeholder="வணக்கம்! Hello, this is my cloned voice…"
              className="font-tamil text-base"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="space-y-3">
                <div className="flex justify-between text-sm"><span>Speed</span><span className="text-muted-foreground">{speed.toFixed(1)}×</span></div>
                <Slider aria-label="Speed" min={0.5} max={2} step={0.1} value={[speed]} onValueChange={(v) => setSpeed(v[0] ?? 1)} />
              </div>
              <div className="space-y-3">
                <div className="flex justify-between text-sm"><span>Stability</span><span className="text-muted-foreground">{Math.round(stability * 100)}%</span></div>
                <Slider aria-label="Stability" min={0} max={1} step={0.05} value={[stability]} onValueChange={(v) => setStability(v[0] ?? 0.6)} />
              </div>
            </div>
            <Button variant="glow" size="lg" className="w-full rounded-full" disabled={!text.trim() || generating} onClick={generate}>
              {generating ? <Loader2 className="animate-spin" /> : <Wand2 />} Generate Audio
            </Button>
            {error && <p className="text-sm text-destructive">{error}</p>}
            {output && <WavePlayer blob={output} filename={`${name.trim() || "kural"}-speech.mp3`} />}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Create your voice clone to unlock the playground.</p>
        )}
      </section>
    </div>
  );
}
