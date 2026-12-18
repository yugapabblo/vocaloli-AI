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
