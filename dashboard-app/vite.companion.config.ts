import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// Builds the desktop companion's page (companion.html) into ../desktop-companion/dist, where the
// Tauri app serves it from its own root. Shares the app's code, styles, fonts and Supabase address
// (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, the same browser-safe values the site is built with).
export default defineConfig({
  plugins: [react()],
  base: "/",
  // Only the fonts are needed from public/; scripts/build-ui.mjs copies them.
  publicDir: false,
  resolve: { alias: { "preview-mode": fileURLToPath(new URL("./src/preview/off.ts", import.meta.url)) } },
  build: {
    outDir: "../desktop-companion/dist",
    emptyOutDir: false,
    rollupOptions: { input: { index: fileURLToPath(new URL("./companion.html", import.meta.url)) } },
  },
});
