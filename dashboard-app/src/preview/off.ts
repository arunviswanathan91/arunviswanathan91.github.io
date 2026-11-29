import type { SupabaseClient } from "@supabase/supabase-js";

// What the "preview-mode" import resolves to in every build except `npm run preview-mode`:
// no preview client, so the app talks to Supabase as usual.
export const previewClient = (): SupabaseClient<any, "public", any> | null => null;
