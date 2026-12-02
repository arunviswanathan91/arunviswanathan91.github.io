// Builds the companion's page from dashboard-app (companion.html) into ./dist.
// The Supabase address and browser-safe key come from the environment, or from the repository's
// variables through the GitHub CLI (`gh variable get`), the same values the website is built with.
import { execFileSync, execSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const env = { ...process.env };
for (const name of ["VITE_SUPABASE_URL", "VITE_SUPABASE_ANON_KEY"]) {
  if (env[name]) continue;
  try { env[name] = execFileSync("gh", ["variable", "get", name], { encoding: "utf8" }).trim(); }
  catch { console.error(`Set ${name} (or sign in to the GitHub CLI) before building.`); process.exit(1); }
}
const app = fileURLToPath(new URL("../../dashboard-app/", import.meta.url));
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
// Sync tools (OneDrive) can hold a file for a moment; retry rather than fail.
try { rmSync(dist, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); }
catch { console.warn("Some old files in dist are held by another program (often OneDrive); building over them."); }
execSync("npm run build:companion", { cwd: app, env, stdio: "inherit" });
cpSync(new URL("../../dashboard-app/public/fonts/", import.meta.url), new URL("../dist/fonts/", import.meta.url), { recursive: true });
