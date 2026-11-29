// Regenerates the app icons in public/icons from the AV grain tile in scripts/icon-tile.svg:
// the AV monogram (DM Sans 700 outlines) in dark ink on the Home grain field, as in the redesign.
// Run from dashboard-app: NODE_PATH=$(npm root -g) node scripts/make-icons.mjs
// Playwright is not a dependency of this app; the script uses whichever copy the machine has.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";

const { chromium } = createRequire(import.meta.url)("playwright");
const out = new URL("../public/icons/", import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const tile = readFileSync(new URL("./icon-tile.svg", import.meta.url), "utf8").replace(/<title>[^<]*<\/title>/, "");
// rounded: a rounded square on a transparent corner (launcher and tab icon).
// full: the grain to the edge, the mark inside the safe zone (maskable icon and the iOS icon, which is never transparent).
const page = (size, full) => `<html><body style="margin:0;width:${size}px;height:${size}px;background:transparent">
<div style="width:${size}px;height:${size}px;border-radius:${full ? 0 : size * 0.2}px;overflow:hidden">${tile.replace('width="64" height="64"', `width="${size}" height="${size}" style="display:block"`)}</div></body></html>`;

const browser = await chromium.launch();
for (const [name, size, full] of [["icon-192.png", 192, false], ["icon-512.png", 512, false], ["icon-maskable-512.png", 512, true], ["apple-touch-icon.png", 180, true]]) {
  const p = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await p.setContent(page(size, full));
  await p.screenshot({ path: out + name, omitBackground: !full });
  await p.close();
}
await browser.close();
