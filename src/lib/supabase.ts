import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseKey);

export interface SavedVoice {
  id: string;
  device_id: string;
  voice_id: string;
  name: string;
  language: "en" | "ta";
  created_at: string;
}

export function getDeviceId(): string {
  if (typeof window === "undefined") return "";
  let id = localStorage.getItem("vocal_oli_device_id");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("vocal_oli_device_id", id);
  }
  return id;
}
