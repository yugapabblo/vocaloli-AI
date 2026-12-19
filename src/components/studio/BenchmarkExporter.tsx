import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Download, Loader2, PlaySquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { base64ToWav, enhanceGeneratedVoice, joinWavChunks, normalizeGeneratedAudioLevel } from "@/lib/audio";
import { generateSpeech, rewriteScript } from "@/lib/sarvam.functions";
import { normalizeSpeechText, splitTextIntoChunks } from "@/lib/text-front-end";
import { BENCHMARK_PACK_FORMAT, type BenchmarkAudioPack } from "@/lib/benchmark-pack";
import { VOICE_BENCHMARK_CASES } from "@/lib/voice-benchmark";
import type { BenchmarkSettingName } from "@/lib/benchmark-settings";

type CloneStyle = "conversational" | "audiobooks" | "entertainment" | "sales";
type DeliveryStyle = "natural" | "storytelling" | "warm" | "energetic" | "calm";
type TamilRegister = "neutral" | "chennai";

type Props = {
  voiceId: string;
  pace: number;
  cloneStyle: CloneStyle;
  deliveryStyle: DeliveryStyle;
  tamilRegister: TamilRegister;
  enableQc: boolean;
  textNormalization: boolean;
  studioMaster: boolean;
  normalizeLevel: boolean;
  smoothChunkJoins: boolean;
  disabled?: boolean;
};

const MAX_CHUNK_CHARACTERS = 900;

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const blockSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += blockSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + blockSize));
  }
  return btoa(binary);
}

function downloadJson(value: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(value)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function BenchmarkExporter({
  voiceId,
  pace,
  cloneStyle,
  deliveryStyle,
  tamilRegister,
  enableQc,
  textNormalization,
  studioMaster,
  normalizeLevel,
  smoothChunkJoins,
  disabled = false,
}: Props) {
  const runGenerateSpeech = useServerFn(generateSpeech);
  const runRewriteScript = useServerFn(rewriteScript);
  const [setting, setSetting] = useState<BenchmarkSettingName>("baseline");
  const [cloneStyleLabel, setCloneStyleLabel] = useState<CloneStyle>(cloneStyle);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setCloneStyleLabel(cloneStyle);
  }, [cloneStyle]);

  const settingValue = (): string | number | boolean => {
    switch (setting) {
      case "baseline": return "default";
      case "pace": return pace;
      case "clone_style": return cloneStyleLabel;
      case "delivery_style": return deliveryStyle;
      case "enable_qc": return enableQc;
      case "text_normalization": return textNormalization;
      case "postprocess":
        if ([studioMaster, normalizeLevel, smoothChunkJoins].filter(Boolean).length > 1) {
          throw new Error("For a post-processing comparison, enable only one processing option at a time.");
        }
        if (studioMaster) return "studio-master";
        if (normalizeLevel) return "rms-normalized";
        if (smoothChunkJoins) return "crossfaded";
        return "original";
    }
  };

  const generatePack = async () => {
    if (!voiceId || busy) return;
    setBusy(true);
    setError("");
    setProgress("Preparing benchmark prompts…");

    try {
      const variant = settingValue();
      const requestPace = setting === "pace" ? pace : 1;
      const requestQc = setting === "enable_qc" ? enableQc : true;
      const requestTextNormalization = setting === "text_normalization" ? textNormalization : true;
      const useStudioMaster = setting === "postprocess" && studioMaster;
      const useRmsNormalization = setting === "postprocess" && normalizeLevel;
      const useCrossfade = setting === "postprocess" && smoothChunkJoins;
      const samples: BenchmarkAudioPack["samples"] = [];
      const orderedCases = [...VOICE_BENCHMARK_CASES];

      for (let caseIndex = 0; caseIndex < orderedCases.length; caseIndex++) {
        const benchmarkCase = orderedCases[caseIndex]!;
        setProgress(`Generating ${caseIndex + 1}/${orderedCases.length}: ${benchmarkCase.id}`);

        let expectedText = benchmarkCase.text;
        if (setting === "delivery_style") {
          const rewriteChunks = splitTextIntoChunks(expectedText, MAX_CHUNK_CHARACTERS);
          const rewritten: string[] = [];
          for (const chunk of rewriteChunks) {
            const result = await runRewriteScript({
              data: {
                text: chunk,
                language_code: benchmarkCase.language,
                delivery_style: deliveryStyle,
                tamil_register: benchmarkCase.language === "ta-IN" ? tamilRegister : "neutral",
              },
            });
            if (!result?.text?.trim()) throw new Error(`Script polish returned no text for ${benchmarkCase.id}.`);
            rewritten.push(result.text.trim());
          }
          expectedText = rewritten.join(" ");
        }

        const normalized = normalizeSpeechText(expectedText, benchmarkCase.language);
        const textChunks = splitTextIntoChunks(normalized, MAX_CHUNK_CHARACTERS);
        const generatedChunks: Blob[] = [];

        for (const textChunk of textChunks) {
          const generated = await runGenerateSpeech({
            data: {
              voice_id: voiceId,
              text: textChunk,
              language_code: benchmarkCase.language,
              pace: requestPace,
              enable_qc: requestQc,
              enable_text_normalization: requestTextNormalization,
            },
          });
          if (!generated?.audio) throw new Error(`Speech generation returned no audio for ${benchmarkCase.id}.`);
          generatedChunks.push(base64ToWav(generated.audio));
        }

        if (!generatedChunks.length) throw new Error(`No chunks were generated for ${benchmarkCase.id}.`);
        let output = generatedChunks.length === 1
          ? generatedChunks[0]!
          : await joinWavChunks(generatedChunks, useCrossfade ? 12 : 0);

        if (useStudioMaster) output = await enhanceGeneratedVoice(output);
        if (useRmsNormalization) output = await normalizeGeneratedAudioLevel(output);

        samples.push({
          caseId: benchmarkCase.id,
          language: benchmarkCase.language,
          expectedText: normalized,
          audioBase64: await blobToBase64(output),
          mimeType: "audio/wav",
        });
      }

      const pack: BenchmarkAudioPack = {
        format: BENCHMARK_PACK_FORMAT,
        createdAt: new Date().toISOString(),
        settingName: setting,
        settingValue: variant,
        samples,
      } as BenchmarkAudioPack;
      const timestamp = new Date().toISOString().replace(/[:.]/gu, "-");
      downloadJson(pack, `vocal-oli-benchmark-${setting}-${String(variant)}-${timestamp}.json`);
      setProgress(`Exported ${samples.length} benchmark clips. Move the JSON file into benchmark-packs/ before running the offline benchmark.`);
    } catch (generationError) {
      setError(generationError instanceof Error ? generationError.message : "Could not generate the benchmark pack.");
      setProgress("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-primary/20 bg-primary/5 p-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">Quality benchmark</p>
        <p className="mt-1 text-sm font-medium">Generate all benchmark clips</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Uses your selected saved voice and the existing authenticated Studio speech-generation path. It sends benchmark text to Sarvam and downloads the returned WAVs in one JSON pack; no reference audio is uploaded by this tool. This generates 13 clips and may consume API credits.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="benchmark-setting" className="text-xs uppercase tracking-wider text-muted-foreground">Setting being compared</Label>
        <select
          id="benchmark-setting"
          value={setting}
          disabled={busy || disabled}
          onChange={(event) => setSetting(event.target.value as BenchmarkSettingName)}
          className="h-10 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-sm text-foreground outline-none focus:border-primary disabled:opacity-60"
        >
          <option value="baseline">Baseline</option>
          <option value="pace">Speaking pace (current slider value)</option>
          <option value="clone_style">Clone style label (current voice profile)</option>
          <option value="delivery_style">Delivery style (rewrites benchmark text)</option>
          <option value="enable_qc">Provider quality check</option>
          <option value="text_normalization">Provider text normalization</option>
          <option value="postprocess">Post-processing (only one option enabled)</option>
        </select>
      </div>
      {setting === "clone_style" && (
        <div className="space-y-2">
          <Label htmlFor="benchmark-clone-style" className="text-xs text-muted-foreground">Style used when this voice was cloned</Label>
          <select
            id="benchmark-clone-style"
            value={cloneStyleLabel}
            disabled={busy || disabled}
            onChange={(event) => setCloneStyleLabel(event.target.value as CloneStyle)}
            className="h-10 w-full rounded-xl border border-white/10 bg-black/40 px-3 text-sm text-foreground outline-none focus:border-primary disabled:opacity-60"
          >
            <option value="conversational">Conversational</option>
            <option value="audiobooks">Audiobooks</option>
            <option value="entertainment">Entertainment</option>
            <option value="sales">Sales</option>
          </select>
          <p className="text-[11px] text-muted-foreground">This labels the selected saved profile; it does not retrain or change its clone style.</p>
        </div>
      )}
      <Button
        type="button"
        variant="outline"
        className="w-full rounded-xl"
        disabled={disabled || busy || !voiceId}
        onClick={() => void generatePack()}
      >
        {busy ? <Loader2 className="mr-2 size-4 animate-spin" /> : <PlaySquare className="mr-2 size-4" />}
        {busy ? "Generating benchmark…" : "Generate & download benchmark pack"}
        {!busy && <Download className="ml-2 size-4" />}
      </Button>
      {progress && <p className="text-xs leading-relaxed text-muted-foreground" role="status">{progress}</p>}
      {error && <p className="text-xs leading-relaxed text-destructive" role="alert">{error}</p>}
    </div>
  );
}
