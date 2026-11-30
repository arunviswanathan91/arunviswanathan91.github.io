import { useEffect, useId, useState, type CSSProperties } from "react";

// The grainy colour field behind Pomodoro, the full-screen timer and Soundscapes (from the
// redesign demo): five soft fields blurred into each other under film grain, drifting very
// slowly. Each Pomodoro phase and each mood has its own five colours; a change of phase or mood
// moves the same field (fill, position and size transition over a slow, settling curve), so it
// reads as the light moving rather than a new picture.
type Palette = { sky0: string; sky1: string; cloud: string; hill0: string; hill1: string };
const PALETTES: Record<string, Palette> = {
  focus: { sky0: "#0c1f3a", sky1: "#2f6fb0", cloud: "#e8a87c", hill0: "#6fae5a", hill1: "#173a2c" },
  short: { sky0: "#1f5f9a", sky1: "#7fc4e8", cloud: "#f6e7b0", hill0: "#9fd08a", hill1: "#2f6f6a" },
  long: { sky0: "#1b2a44", sky1: "#d9824e", cloud: "#f2c58a", hill0: "#c0607a", hill1: "#2a3f3a" },
  monsoon: { sky0: "#172531", sky1: "#4f6f86", cloud: "#a9bcc4", hill0: "#4f8a6a", hill1: "#1d3a3a" },
  night: { sky0: "#050b16", sky1: "#16355a", cloud: "#3d6e8a", hill0: "#1f4a3a", hill1: "#0b1a14" },
  dawn: { sky0: "#2e4f86", sky1: "#f0a37a", cloud: "#f7d9b0", hill0: "#e07a8a", hill1: "#6aa08a" },
  cafe: { sky0: "#241a16", sky1: "#a0613a", cloud: "#e3b47c", hill0: "#6f7a3a", hill1: "#3a2418" },
  forest: { sky0: "#0d2a26", sky1: "#3f8a6e", cloud: "#c9d98a", hill0: "#2f6a3a", hill1: "#0f1f14" },
};

/** Which field a Soundscapes mix gets: by its name first, then by its mood. */
export function sceneForMix(presetId: string | undefined, label: string | undefined, mood: string | undefined): string {
  const t = `${presetId ?? ""} ${label ?? ""}`.toLowerCase();
  if (/caf|chai|market|street|bengaluru/.test(t)) return "cafe";
  if (/dawn|morning|garden|ghats/.test(t)) return "dawn";
  if (/night|owl|sleep|lullaby|static|nightingale/.test(t)) return "night";
  if (/forest|canopy|birds/.test(t)) return "forest";
  if (/monsoon|rain|kerala|library|deep|train|platform|express/.test(t)) return "monsoon";
  return mood === "calm" ? "dawn" : mood === "sleep" ? "night" : mood === "travel" ? "cafe" : "forest";
}

function geometry(name: string) {
  const p = PALETTES[name] ?? PALETTES.focus;
  const seed = [...name].reduce((n, c) => n + c.charCodeAt(0), 0);
  const j = (i: number, r: number) => ((seed * (i + 3) * 37) % (2 * r)) - r;
  return {
    base: p.sky0,
    blobs: [
      [200 + j(1, 80), 60 + j(2, 50), 420, p.sky1, 0.95],
      [960 + j(3, 90), 40 + j(4, 40), 360, p.cloud, 0.8],
      [820 + j(5, 80), 420 + j(6, 40), 400, p.hill0, 0.85],
      [120 + j(7, 60), 440 + j(8, 30), 340, p.hill1, 0.9],
      [600 + j(9, 120), 220 + j(10, 50), 220, p.sky1, 0.55],
    ] as [number, number, number, string, number][],
  };
}

export function Scene({ name }: { name: string }) {
  // the first paint lands in place; only later changes of phase or mood glide
  const [still, setStill] = useState(true);
  useEffect(() => { let b = 0; const a = requestAnimationFrame(() => { b = requestAnimationFrame(() => setStill(false)); }); return () => { cancelAnimationFrame(a); cancelAnimationFrame(b); }; }, []);
  const blur = "fx-blur" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const g = geometry(name);
  return (
    <div className={`fx-scene${still ? " still" : ""}`} aria-hidden>
      <div className="fx-scene-drift">
        <svg className="fx-scene-art" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" focusable="false">
          <defs><filter id={blur} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="90" /></filter></defs>
          <rect className="base" width="1200" height="420" style={{ fill: g.base }} />
          <g filter={`url(#${blur})`}>
            {g.blobs.map(([cx, cy, r, fill, opacity], i) => (
              <circle key={i} style={{ cx: `${cx}px`, cy: `${cy}px`, r: `${r}px`, fill, opacity } as CSSProperties} />
            ))}
          </g>
        </svg>
      </div>
      <span className="fx-scene-shade" />
    </div>
  );
}
