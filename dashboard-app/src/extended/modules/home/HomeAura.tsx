import { useEffect, useState, type CSSProperties } from "react";

/** The glow above the day thread: three takes on the grain colours layered together (Aurora, broad
 *  clouds; Horizon, one band along the line; Haze, a soft wash). Every 20 to 35 seconds a new random
 *  mix is chosen: which take leads, how high the light reaches, where each cloud drifts. Long CSS
 *  transitions glide to it, so the light never jumps and never repeats exactly. It never sinks below
 *  about half height, and every take keeps some colour, so the light is always there.
 *  Holds a still mix for readers who ask for less motion, and rests while the tab is hidden. */

type Cloud = { x: number; y: number; s: number };
type Mix = { lead: number; op: [number, number, number]; rise: number; a: Cloud[]; c: Cloud[]; band: number };

const r = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const cloud = (spread: number): Cloud => ({ x: r(-spread, spread), y: r(-8, 4), s: r(0.9, 1.2) });

function nextMix(prev?: Mix): Mix {
  // a different take leads each time; the other two stay in, faintly, at their own random strength
  let lead = Math.floor(Math.random() * 3);
  if (prev && lead === prev.lead) lead = (lead + 1 + Math.floor(Math.random() * 2)) % 3;
  const op = [0, 1, 2].map((i) => (i === lead ? r(0.85, 1) : r(0.2, 0.5))) as Mix["op"];
  return {
    lead, op, rise: r(0.55, 1),
    a: Array.from({ length: 4 }, () => cloud(40)),
    c: Array.from({ length: 3 }, () => cloud(28)),
    band: r(0, 100),
  };
}

// the still mix: what reduced motion shows, and where the light starts before it first moves
const REST: Mix = {
  lead: 0, op: [1, 0.35, 0.3], rise: 0.6,
  a: [{ x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }],
  c: [{ x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }, { x: 0, y: 0, s: 1 }],
  band: 30,
};

const move = (c: Cloud): CSSProperties => ({ transform: `translate(${c.x}%, ${c.y}%) scale(${c.s})` });

export function HomeAura() {
  const [mix, setMix] = useState<Mix>(REST);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    const step = () => {
      if (!document.hidden) setMix((m) => nextMix(m));
      timer = window.setTimeout(step, r(20, 35) * 1000);
    };
    // one frame at rest first, so the first change is a slow rise rather than a cut
    const first = requestAnimationFrame(() => { timer = window.setTimeout(step, 600); });
    return () => { cancelAnimationFrame(first); window.clearTimeout(timer); };
  }, []);

  return (
    <div className="hm-aura" aria-hidden>
      <div className="hm-aura-field" style={{ transform: `scaleY(${mix.rise})` }}>
        <div className="hm-aura-take aura-a" style={{ opacity: mix.op[0] }}>
          {mix.a.map((c, i) => <i key={i} className={`cl cl${i + 1}`} style={move(c)} />)}
        </div>
        <div className="hm-aura-take aura-b" style={{ opacity: mix.op[1] }}>
          <i className="band" style={{ backgroundPosition: `${mix.band}% 0` }} />
        </div>
        <div className="hm-aura-take aura-c" style={{ opacity: mix.op[2] }}>
          {mix.c.map((c, i) => <i key={i} className={`cl cl${i + 1}`} style={move(c)} />)}
        </div>
      </div>
      <div className="hm-aura-grain" />
    </div>
  );
}
