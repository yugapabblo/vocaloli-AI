import { supabase } from "@/integrations/supabase/client";

export { supabase };

export interface SavedVoice {
  id: string;
  user_id: string;
  voice_id: string;
  name: string;
  language: "en" | "ta";
  created_at: string;
}
