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

test("software and repositories start from the lists on the site", () => {
  const site = normalizeSite({ bio: "x" });
  assert.ok(site.software.length >= 3);
  assert.ok(site.repos.some((r) => r.name === "StreamFlow" && r.image === ""));
});

test("untitled software and nameless repositories are not published", () => {
  const site = normalizeSite({
    software: [{ title: " ", url: "", description: "" }, { title: "Tool", url: "https://x.org", description: "d" }],
    repos: [{ name: "", url: "", description: "", language: "", image: "" }, { name: " Repo ", url: "https://github.com/a/b", description: "d", language: "R", image: "" }],
  });
  const clean = cleanSite(site);
  assert.deepEqual(clean.software.map((s) => s.title), ["Tool"]);
  assert.deepEqual(clean.repos.map((r) => r.name), ["Repo"]);
});

test("a repository image or link that is not a web address is refused", () => {
  const site = normalizeSite({ repos: [{ name: "R", url: "ftp://x", description: "", language: "", image: "data:image/png;base64,AAAA" }] });
  const problems = siteProblems(site);
  assert.ok(problems.some((p) => p.includes("link")));
  assert.ok(problems.some((p) => p.includes("image")));
});
