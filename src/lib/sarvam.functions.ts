import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

// Sarvam Instant Voice Cloning (beta).
//   create a voice: https://docs.sarvam.ai/api-reference/voice-cloning/create-voice
//   speak in it:    https://docs.sarvam.ai/api-reference/voice-cloning/clone
const CREATE_VOICE_URL = "https://api.sarvam.ai/voices/create";
const GENERATE_SPEECH_URL = "https://api.sarvam.ai/voices/clone";

const Lang = z.enum(["en-IN", "ta-IN"]);

// POST /voices/clone rejects text over 1000 characters with a 400.
export const MAX_TEXT = 1000;

function apiKey() {
  const key = process.env["SARVAM_API_KEY"];
  if (!key) throw new Error("Voice service is not configured.");
  return key;
}

async function readJson(res: Response, label: string): Promise<Record<string, unknown>> {
  const body = await res.text();
  if (!res.ok) {
    console.error(`${label} failed`, res.status, body.slice(0, 500));
    throw new Error(`${label} failed (${res.status}).`);
  }
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    console.error(`${label} returned non-JSON`, body.slice(0, 500));
    throw new Error(`${label} returned an unexpected response.`);
  }
}

/** Sarvam wraps some responses in `{ status, data: { ... } }`; others are flat. */
export function unwrap(json: Record<string, unknown>): Record<string, unknown> {
  const data = json["data"];
  return data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : json;
}

/** Keep the requested words intact and ask Sarvam to verify the spoken output. */
export function speechForm(data: {
  voice_id: string;
  text: string;
  language_code: z.infer<typeof Lang>;
  pace?: number | undefined;
}): FormData {
  const fd = new FormData();
  fd.append("voice_id", data.voice_id);
  fd.append("text", data.text);
  fd.append("language_code", data.language_code);
  fd.append("output_audio_codec", "mp3");
  fd.append("enable_text_normalization", "true");
  // Off by default: QC transcribes and verifies the generated speech before returning it.
  fd.append("enable_qc", "true");
  if (data.pace !== undefined) fd.append("pace", String(data.pace));
  return fd;
}

export const createVoice = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => {
    if (!(d instanceof FormData)) throw new Error("Expected form data");
    const file = d.get("file");
    if (!(file instanceof File)) throw new Error("Missing audio file");
    const rest = z.object({ name: z.string().trim().min(1).max(100), language: Lang }).parse({
      name: d.get("name"),
      language: d.get("language"),
    });
    return { file, ...rest };
  })
  .handler(async ({ data }) => {
    const fd = new FormData();
    fd.append("file", data.file, data.file.name || "sample.wav");
    fd.append("name", data.name);
    fd.append("language", data.language);
    fd.append("remove_background_noise", "true");
    const res = await fetch(CREATE_VOICE_URL, {
      method: "POST",
      headers: { "api-subscription-key": apiKey() },
      body: fd,
    });
    const json = await readJson(res, "Voice cloning");
    const voiceId = unwrap(json)["voice_id"];
    if (typeof voiceId !== "string" || !voiceId) throw new Error("No voice ID was returned.");
    return { voice_id: voiceId };
  });

export const generateSpeech = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        voice_id: z.string().min(1),
        text: z.string().trim().min(1).max(MAX_TEXT),
        language_code: Lang,
        pace: z.number().min(0.5).max(2).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const res = await fetch(GENERATE_SPEECH_URL, {
      method: "POST",
      headers: { "api-subscription-key": apiKey() },
      body: speechForm(data),
    });
    const json = await readJson(res, "Speech generation");
    const body = unwrap(json);
    const audios = body["audios"];
    const audio =
      typeof body["audio_b64"] === "string"
        ? body["audio_b64"]
        : typeof body["audio"] === "string"
          ? body["audio"]
          : Array.isArray(audios) && typeof audios[0] === "string"
            ? audios[0]
            : undefined;
    if (typeof audio !== "string" || !audio) throw new Error("No audio was returned.");
    return { audio };
  });

const DEMO_TTS_URL = CREATE_VOICE_URL.replace("/voices/create", "/text-to-speech");
const demoCache = new Map<string, string>();

export const previewDemoVoice = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().min(1),
        text: z.string().trim().min(1).max(300),
        language_code: Lang,
        speaker: z.enum(["anushka", "karun", "manisha", "abhilash"]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const cached = demoCache.get(data.id);
    if (cached) return { audio: cached };

    const res = await fetch(DEMO_TTS_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": apiKey(),
      },
      body: JSON.stringify({
        inputs: [data.text],
        target_language_code: data.language_code,
        speaker: data.speaker,
        model: "bulbul:v2",
      }),
    });

    const rawText = await res.text();
    if (!res.ok) {
      throw new Error("Sarvam TTS (" + res.status + "): " + rawText.slice(0, 200));
    }

    const json = JSON.parse(rawText) as Record<string, unknown>;
    const body = unwrap(json);
    const audios = body["audios"];
    const audio =
      Array.isArray(audios) && typeof audios[0] === "string"
        ? audios[0]
        : typeof body["audio"] === "string"
          ? body["audio"]
          : undefined;

    if (typeof audio !== "string" || !audio) {
      throw new Error("No demo audio was returned.");
    }

    demoCache.set(data.id, audio);
    return { audio };
  });
