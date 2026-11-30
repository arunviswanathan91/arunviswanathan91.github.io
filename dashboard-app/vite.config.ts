import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { fileURLToPath } from "node:url";

// Lists the build's files for the service worker (public/sw.js), which keeps them for offline use.
const precacheList = (): Plugin => ({
  name: "precache-list",
  apply: "build",
  generateBundle(_, bundle) {
    this.emitFile({ type: "asset", fileName: "precache.json", source: JSON.stringify(Object.keys(bundle).filter((f) => f.startsWith("assets/"))) });
  },
});

export default defineConfig(({ mode }) => ({
  plugins: [react(), precacheList()],
  base: "/dashboard/",
  // Saved pages (extended/lib/pageCache.ts) are tied to the build that wrote them.
  define: { __BUILD_ID__: JSON.stringify(String(Date.now())) },
  // Preview mode (npm run preview-mode) swaps in sample data. Only this dev mode points the
  // "preview-mode" import at the real code; every other build gets the empty stand-in, so
  // PGlite and its 14 MB of WebAssembly never enter the bundle or the offline cache.
  resolve: { alias: { "preview-mode": fileURLToPath(new URL(mode === "sample" ? "./src/preview/entry.ts" : "./src/preview/off.ts", import.meta.url)) } },
  // The sample database reads the migrations in ../supabase and runs PGlite, whose
  // WebAssembly must not be pre-bundled.
  ...(mode === "sample" ? { server: { fs: { allow: [".."] },
    // Transform the first screen's modules as the server starts, so a cold first load is fast.
    warmup: { clientFiles: ["./src/main.tsx", "./src/components/AuthGate.tsx", "./src/components/Workspace.tsx", "./src/extended/Extension.tsx", "./src/extended/modules/home/HomeView.tsx", "./src/preview/entry.ts"] } }, optimizeDeps: { exclude: ["@electric-sql/pglite"] } } : {}),
}));
