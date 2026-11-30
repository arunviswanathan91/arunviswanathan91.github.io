import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Loader2, Moon, Pause, Play, Plus, Shuffle, Timer as TimerIcon, Trash2, Volume2, X } from "lucide-react";
import { href } from "../../lib/route.ts";
import { useNow } from "../bench/timers/store.ts";
import {
  clearMix, deletePreset, loadMix, savePreset, setMaster, setSleep, setVolume, togglePlay, toggleSound, useMixer,
} from "./mixer.ts";
import { PHASE_LABEL, clock, remaining } from "./pomodoro.ts";
import { usePomodoro } from "./pomoStore.ts";
import { BUILT_IN_PRESETS, CATEGORIES, MOODS, SOUNDS, SOUND_BY_ID, sameMix, shuffleMix, type Sound } from "./sounds.ts";
import { Grain } from "./Grain.tsx";
import { Scene, sceneForMix } from "./Scene.tsx";
import "./focus.css";

const SLEEP = [15, 30, 45, 60, 90];

export function SoundsView() {
  const m = useMixer();
  const { pomo } = usePomodoro();
  const [naming, setNaming] = useState<string | null>(null);
  const count = Object.keys(m.mix).length;
  const now = useNow(m.sleepAt !== null || pomo.status === "running", 1000);
  const presets = [...BUILT_IN_PRESETS, ...m.presets];
  const current = presets.find((p) => count > 0 && sameMix(p.mix, m.mix));

  return (
    <section className="fx-page fx-sounds" data-playing={m.playing || undefined}>
      <div className="fx-hero fx-mixer-hero has-scene">
        <Scene name={sceneForMix(current?.id, current?.label, current?.mood)} />
        <Grain />
        <header className="fx-hero-head">
          <div>
            <p className="fx-kicker">Background</p>
            <h1>Soundscapes</h1>
            <p className="fx-lede">Layer rain, birds and city life. Each sound has its own volume.</p>
          </div>
          {pomo.status !== "idle" && <a className="fx-pomo-link" href={href("focus")}>{PHASE_LABEL[pomo.phase]} · {clock(remaining(pomo, now))}</a>}
        </header>

        <div className="fx-transport">
          <button type="button" className="fx-big-play" onClick={togglePlay} disabled={!count} aria-label={m.playing ? "Pause all" : "Play mix"}>
            {m.playing ? <Pause size={30} /> : <Play size={30} />}
          </button>
          <div className="fx-transport-body">
            <strong>{count ? (current?.label ?? `${count} sound${count === 1 ? "" : "s"} mixed`) : "Pick a sound to begin"}</strong>
            <div className="fx-master">
              <Volume2 size={16} aria-hidden />
              <input type="range" min={0} max={1} step={0.01} value={m.master} onChange={(e) => setMaster(Number(e.target.value))} aria-label="Master volume" />
              <span>{Math.round(m.master * 100)}</span>
            </div>
          </div>
        </div>

        <div className="fx-toolbar">
          <button type="button" className="fx-chip-btn" onClick={() => loadMix(shuffleMix(), true)}><Shuffle size={15} aria-hidden /> Shuffle</button>
          <SleepTimer sleepAt={m.sleepAt} now={now} />
          {count > 0 && naming === null && <button type="button" className="fx-chip-btn" onClick={() => setNaming("")}><Plus size={15} aria-hidden /> Save mix</button>}
          {count > 0 && <button type="button" className="fx-chip-btn" onClick={clearMix}><X size={15} aria-hidden /> Clear</button>}
        </div>
        {naming !== null && (
          <form className="fx-save" onSubmit={(e) => { e.preventDefault(); if (savePreset(naming)) setNaming(null); }}>
            <input autoFocus value={naming} maxLength={40} placeholder="Name this mix, e.g. Thesis writing" onChange={(e) => setNaming(e.target.value)} aria-label="Mix name" />
            <button type="submit" className="fx-chip-btn on" disabled={!naming.trim()}>Save</button>
            <button type="button" className="fx-chip-btn" onClick={() => setNaming(null)}>Cancel</button>
          </form>
        )}

      </div>

      <div className="fx-mixes">
        {[...MOODS.map((g) => ({ label: g.label, items: BUILT_IN_PRESETS.filter((p) => p.mood === g.id) })), { label: "My mixes", items: m.presets }]
          .filter((g) => g.items.length)
          .map((g) => (
            <div key={g.label} className="fx-mix-group">
              <h2 className="fx-cat-title">{g.label}</h2>
              <div className="fx-preset-row" role="list" aria-label={g.label}>
                {g.items.map((p) => {
                  const Icon = p.icon;
                  const names = Object.keys(p.mix).map((id) => SOUND_BY_ID.get(id)?.title).filter(Boolean).join(" · ");
                  return (
                    <span key={p.id} role="listitem" className={"fx-preset" + (current?.id === p.id ? " on" : "")}>
                      <button type="button" onClick={() => loadMix(p.mix, true)} title={names}>
                        {Icon ? <Icon size={16} aria-hidden /> : <TimerIcon size={16} aria-hidden />}
                        <span><strong>{p.label}</strong><small>{names}</small></span>
                      </button>
                      {!p.builtIn && <button type="button" className="fx-preset-x" onClick={() => deletePreset(p.id)} aria-label={`Delete ${p.label}`}><Trash2 size={13} /></button>}
                    </span>
                  );
                })}
              </div>
            </div>
          ))}
      </div>

      {CATEGORIES.map((c) => (
        <div key={c.id} className="fx-cat">
          <h2 className="fx-cat-title">{c.label}</h2>
          <div className="fx-sound-grid">
            {SOUNDS.filter((s) => s.category === c.id).map((s) => <SoundCard key={s.id} sound={s} />)}
          </div>
        </div>
      ))}
      <p className="fx-note fx-credit">Recordings from Pixabay and Freesound contributors, streamed from your private Sounds library. Noise is generated on the device.</p>
    </section>
  );
}

function SoundCard({ sound: s }: { sound: Sound }) {
  const m = useMixer();
  const on = s.id in m.mix;
  const loading = m.loading.includes(s.id);
  const failed = m.failed[s.id];
  const Icon = s.icon;
  return (
    <div className={"fx-sound" + (on ? " on" : "")} data-cat={s.category} data-live={(on && m.playing && !loading && !failed) || undefined}>
      <button type="button" className="fx-sound-tap" aria-pressed={on} onClick={() => toggleSound(s.id)}>
        <span className="fx-sound-ic">
          {loading ? <Loader2 className="fx-spin" size={22} /> : failed ? <AlertCircle size={22} /> : <Icon size={22} />}
          {on && m.playing && !loading && !failed && <span className="fx-eq" aria-hidden><i /><i /><i /></span>}
        </span>
        <strong>{s.title}</strong>
        <small>{failed ?? s.hint}</small>
      </button>
      {on && (
        <input className="fx-sound-vol" type="range" min={0} max={1} step={0.01} value={m.mix[s.id]} style={{ ["--v" as string]: m.mix[s.id] }}
          onChange={(e) => setVolume(s.id, Number(e.target.value))} aria-label={`${s.title} volume`} />
      )}
    </div>
  );
}

/** The sleep timer: a pill like Shuffle that opens a small menu on the scene (no native select).
 *  The pill shows the time left while a timer runs. Arrow keys move through the menu, Enter or
 *  Space chooses, Escape or a click outside closes it and returns focus to the pill. */
function SleepTimer({ sleepAt, now }: { sleepAt: number | null; now: number }) {
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState<number | null>(null);
  const pill = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const options: (number | null)[] = [null, ...SLEEP];
  const current = sleepAt ? chosen : null;
  useEffect(() => {
    if (!open) return;
    const items = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]") ?? [])];
    (items().find((b) => b.getAttribute("aria-checked") === "true") ?? items()[0])?.focus();
    const away = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node) && !pill.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const close = () => { setOpen(false); pill.current?.focus(); };
  const pick = (n: number | null) => { setChosen(n); setSleep(n); close(); };
  const onKey = (e: React.KeyboardEvent) => {
    const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>("[role=menuitemradio]") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "Escape") { e.preventDefault(); close(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    else if (e.key === "Home") { e.preventDefault(); items[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); items[items.length - 1]?.focus(); }
    else if (e.key === "Tab") setOpen(false);
  };
  return (
    <div className="fx-sleep">
      <button ref={pill} type="button" className={"fx-chip-btn" + (sleepAt ? " is-set" : "")} aria-haspopup="menu" aria-expanded={open}
        onClick={() => setOpen((v) => !v)} onKeyDown={(e) => { if (e.key === "ArrowDown" && !open) { e.preventDefault(); setOpen(true); } }}>
        <Moon size={15} aria-hidden /> {sleepAt ? `Stops in ${clock(sleepAt - now)}` : "Sleep timer"}
      </button>
      {open && (
        <div ref={menu} className="fx-sleep-menu" role="menu" aria-label="Sleep timer" onKeyDown={onKey}>
          {options.map((n) => (
            <button key={n ?? "off"} type="button" role="menuitemradio" aria-checked={current === n} tabIndex={-1} onClick={() => pick(n)}>
              <span>{n === null ? "Off" : `${n} min`}</span>
              {current === n && <Check size={14} aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
