import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { useServerFn } from "@tanstack/react-start";
import {
  Check,
  Loader2,
  LogOut,
  Sparkles,
  Trash2,
  User as UserIcon,
  Volume2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
  "Training voice model…",
  "Finalizing clone…",
];

const SARVAM_LANG: Record<Lang, "en-IN" | "ta-IN"> = {
  en: "en-IN",
  ta: "ta-IN",
};

const MAX_TEXT = 1000;

function StepHeader({
  n,
  title,
  done,
  active,
}: {
  n: number;
  title: string;
  done: boolean;
  active: boolean;
}) {
  return (
    <div className="mb-5 flex items-center gap-3">
      <span
        className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
          done
            ? "bg-gradient-brand text-primary-foreground"
            : active
              ? "border-2 border-primary text-primary"
              : "border border-border text-muted-foreground"
        }`}
      >
        {done ? <Check className="size-4" /> : n}
      </span>
      <h3 className="font-display text-xl font-semibold">{title}</h3>
    </div>
  );
}

function messageFrom(error: unknown, fallback: string) {
  return error instanceof Error && error.message.trim()
    ? error.message
    : fallback;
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
