import type { PGlite } from "@electric-sql/pglite";
import { GRANTS, MIGRATIONS, SCAFFOLD, SIGN_IN, prepare } from "./schema.ts";
import { SEED } from "./seed.ts";

// Builds the preview database: Supabase's scaffolding, every migration in order, the sample
// data, then signs in as the preview user so row-level security applies as it does live.
// Shared by the browser (src/preview/db.ts) and the test that keeps preview mode working.

/** PostgREST returns dates and timestamps as text and numbers as numbers; PGlite's defaults
 *  differ, so these parsers make every row look the way the live API sends it. */
const iso = (v: string) => {
  const s = v.replace(" ", "T");
  return /[+-]\d\d$/.test(s) ? s + ":00" : s;
};
export const PARSERS: Record<number, (v: string) => unknown> = {
  1700: (v) => Number(v),   // numeric
  20: (v) => Number(v),     // int8
  1082: (v) => v,           // date
  1083: (v) => v,           // time
  1114: (v) => iso(v),      // timestamp
  1184: (v) => iso(v),      // timestamptz
};

export async function buildDatabase(db: PGlite, readMigration: (name: string) => Promise<string> | string, onStep?: (label: string) => void) {
  await db.exec("set timezone = 'UTC';");
  await db.exec(SCAFFOLD);
  for (const name of MIGRATIONS) {
    onStep?.(name);
    try {
      await db.exec(prepare(await readMigration(name)));
    } catch (e) {
      throw new Error(`Preview mode could not apply supabase/${name}.sql: ${(e as Error).message}`);
    }
    if (name === "schema") await db.exec(GRANTS);
  }
  await db.exec(GRANTS);
  onStep?.("sample data");
  await db.exec(`select set_config('request.jwt.claim.sub', (select id::text from auth.users limit 1), false);`);
  await db.exec(SEED);
  await db.exec(SIGN_IN);
  return db;
}
