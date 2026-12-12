import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanSite, normalizeSite, siteProblems } from "../src/extended/modules/website/model.ts";

const pub = { year: "2026", authors: "**Viswanathan A**", title: "A paper", venue: "J", url: "", badge: "" };

test("a publication image survives loading and publishing", () => {
  const site = normalizeSite({ publications: [{ ...pub, image: " https://x.supabase.co/storage/v1/object/public/site/u/figure-1.png " }] });
  assert.equal(cleanSite(site).publications[0].image, "https://x.supabase.co/storage/v1/object/public/site/u/figure-1.png");
});

test("documents saved before images existed load with no image", () => {
  assert.equal(normalizeSite({ publications: [pub] }).publications[0].image, "");
});

test("an image that is not a web address is refused", () => {
  const site = normalizeSite({ publications: [{ ...pub, image: "javascript:alert(1)" }] });
  assert.ok(siteProblems(site).some((p) => p.includes("image")));
});
