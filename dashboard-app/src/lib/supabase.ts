import { createClient } from "@supabase/supabase-js";
import { previewClient } from "preview-mode";
import { retryFetch } from "./retryFetch";
const url=import.meta.env.VITE_SUPABASE_URL as string|undefined;
const key=import.meta.env.VITE_SUPABASE_ANON_KEY as string|undefined;
// Preview mode (npm run preview-mode) answers from sample data in an in-browser copy of the real
// schema, signed in as a sample user. Outside that dev mode "preview-mode" resolves to
// src/preview/off.ts (see vite.config.ts), so production builds never contain it.
export const supabase=previewClient()??(url&&key?createClient(url,key,{global:{fetch:retryFetch()}}):null);
export const isDemo=!supabase;
