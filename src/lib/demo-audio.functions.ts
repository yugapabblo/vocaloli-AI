import { createServerFn } from "@tanstack/react-start";
import { Buffer } from "node:buffer";
import { z } from "zod";

const DEMO_AUDIO_ASSETS = {
  "tamil-story": {
    url: "https://upload.wikimedia.org/wikipedia/commons/c/c4/Kalki_Koechlin_voice_intro_Tamil.ogg",
    mimeType: "audio/ogg",
  },
  "english-conv": {
    url: "https://upload.wikimedia.org/wikipedia/commons/f/fa/Jessamyn_west.ogg",
    mimeType: "audio/ogg",
  },
  "tamil-podcast": {
    url: "https://upload.wikimedia.org/wikipedia/commons/9/9c/Zha.ogg",
    mimeType: "audio/ogg",
  },
  "english-dramatic": {
    url: "https://upload.wikimedia.org/wikipedia/commons/4/41/Dan_Schreiber_voice_20140809.ogg",
    mimeType: "audio/ogg",
  },
} as const;

type DemoAudioId = keyof typeof DEMO_AUDIO_ASSETS;

interface CachedDemoAudio {
  audio: string;
  mimeType: string;
}

// Keep the recordings cached per server instance. The provider is contacted only
// for these fixed public files; no text is sent to a speech-generation service.
const demoAudioCache = new Map<DemoAudioId, Promise<CachedDemoAudio>>();

async function loadDemoAudio(id: DemoAudioId): Promise<CachedDemoAudio> {
  const cached = demoAudioCache.get(id);
  if (cached) return cached;

  const asset = DEMO_AUDIO_ASSETS[id];
  const request = (async () => {
    const response = await fetch(asset.url, {
      headers: { Accept: "audio/ogg, audio/*;q=0.9, */*;q=0.8" },
    });

    if (!response.ok) {
      throw new Error("The prerecorded voice sample could not be downloaded.");
    }

    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length === 0 || bytes.length > 2 * 1024 * 1024) {
      throw new Error("The prerecorded voice sample has an unexpected file size.");
    }

    return {
      audio: bytes.toString("base64"),
      mimeType: asset.mimeType,
    };
  })();

  demoAudioCache.set(id, request);
  try {
    return await request;
  } catch (error) {
    demoAudioCache.delete(id);
    throw error;
  }
}

/** Return one allowlisted, fixed recording for the public voice showcase. */
export const getDemoAudio = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z.object({ id: z.enum([
      "tamil-story",
      "english-conv",
      "tamil-podcast",
      "english-dramatic",
    ]) }).parse(data),
  )
  .handler(async ({ data }) => loadDemoAudio(data.id));
