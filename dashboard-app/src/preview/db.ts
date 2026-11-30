import type { PGlite } from "@electric-sql/pglite";
import { buildDatabase, PARSERS } from "./boot.ts";
import { MIGRATIONS } from "./schema.ts";

// The browser side of preview mode: PGlite and the migration files load on demand, so none of
// this is fetched unless the app was started with `npm run preview-mode`.
const sql = import.meta.glob("../../../supabase/*.sql", { query: "?raw", import: "default" }) as Record<string, () => Promise<string>>;

let ready: Promise<PGlite> | null = null;

/** A quiet corner label, so the sample workspace is never mistaken for the real one. */
function showLabel() {
  const el = document.createElement("div");
  el.textContent = "Preview mode · sample data";
  el.setAttribute("role", "note");
  el.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483647;padding:4px 10px;border-radius:999px;background:#141815;color:#ffffff;font:500 11px/16px 'DM Sans',system-ui,sans-serif;pointer-events:none;opacity:.85";
  document.body.append(el);
}

export function previewDb(): Promise<PGlite> {
  return (ready ??= (async () => {
    const started = performance.now();
    // Fetch the engine and every migration file at once; they are then applied in order.
    const fetchSql = (name: string) => {
      const load = sql[`../../../supabase/${name}.sql`];
      if (!load) throw new Error(`supabase/${name}.sql is missing`);
      return load();
    };
    const [{ PGlite }, texts] = await Promise.all([
      import("@electric-sql/pglite"),
      Promise.all(MIGRATIONS.map(async (name) => [name, await fetchSql(name)] as const)).then((pairs) => new Map<string, string>(pairs)),
    ]);
    const db = new PGlite({ parsers: PARSERS });
    await buildDatabase(db, (name) => texts.get(name as string) ?? fetchSql(name));
    console.info(`[preview mode] sample workspace ready in ${Math.round(performance.now() - started)} ms`);
    showLabel();
    return db;
  })());
}
