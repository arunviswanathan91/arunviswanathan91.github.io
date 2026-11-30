import type { SupabaseClient } from "@supabase/supabase-js";
import { createPreviewClient } from "./client.ts";
import { previewDb } from "./db.ts";

// Reached through the "preview-mode" import only when the dev server runs in sample mode
// (vite.config.ts); every other build gets ./off.ts instead, so PGlite never enters the bundle.
export const previewClient = (): SupabaseClient<any, "public", any> | null =>
  createPreviewClient(previewDb) as unknown as SupabaseClient<any, "public", any>;

// Start opening the sample database as soon as preview mode loads, not on the first query.
void previewDb();
