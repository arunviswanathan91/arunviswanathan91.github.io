import type { PGlite } from "@electric-sql/pglite";
import { buildDatabase, PARSERS } from "./boot.ts";

// The browser side of preview mode: PGlite and the migration files load on demand, so none of
// this is fetched unless the app was started with `npm run preview-mode`.
const sql = import.meta.glob("../../../supabase/*.sql", { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;

let ready: Promise<PGlite> | null = null;

/** A quiet corner label, so the sample workspace is never mistaken for the real one. */
function showLabel() {
  const el = document.createElement("div");
  el.textContent = "Preview mode · sample data";
  el.setAttribute("role", "note");
  el.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483647;padding:4px 10px;border-radius:999px;background:#0b2e21;color:#e7ece9;font:600 11px/16px 'DM Sans',system-ui,sans-serif;pointer-events:none;opacity:.85";
  document.body.append(el);
}

export function previewDb(): Promise<PGlite> {
  return (ready ??= (async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const db = new PGlite({ parsers: PARSERS });
    const started = performance.now();
    await buildDatabase(db, (name) => {
      const load = sql[`../../../supabase/${name}.sql`];
      if (!load) throw new Error(`supabase/${name}.sql is missing`);
      return load();
    });
    console.info(`[preview mode] sample workspace ready in ${Math.round(performance.now() - started)} ms`);
    showLabel();
    return db;
  })());
}
