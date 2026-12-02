import { useEffect, useState } from "react";
import {
  Activity, Armchair, Flame, Headphones, Maximize2, Pause, Play, Plus, RotateCcw, Settings2, SkipForward, Square, Target, Timer as TimerIcon, Volume2,
} from "lucide-react";
import { href } from "../../lib/route.ts";
import { SlideToExit } from "../bench/focus/SlideToExit.tsx";
import { askNotifyPermission, notifyState } from "../bench/timers/alerts.ts";
import { describeSeconds, formatClock, pause as pauseTimer, remaining as timerLeft, start as startTimer } from "../bench/timers/logic.ts";
import { addTimer, changeTimer, changeTimers, startTimers, useNow, useTimers } from "../bench/timers/store.ts";
import { loadMix, mixerState, play, pause, setMaster, unlockMixerAudio, useMixer } from "./mixer.ts";
import {
  PHASE_LABEL, POMO_PRESETS, clock, progress, remaining, resetPomo, selectPhase, streak, todayStats, togglePomo, weekMinutes,
  type Phase, type PomoSettings,
} from "./pomodoro.ts";
import { changePomo, changePomoSettings, pomoSnapshot, skip, usePomodoro } from "./pomoStore.ts";
import { BUILT_IN_PRESETS, MOODS, SOUND_BY_ID, sameMix } from "./sounds.ts";
import { Grain } from "./Grain.tsx";
import { Scene } from "./Scene.tsx";
import { startAmbience, startStopPomo } from "./focusActions.ts";
import { canFloat, openFloat, useIsFloating } from "./float/FloatWindow.tsx";
import { floatPrefs } from "./float/floatState.ts";
import { PictureInPicture2 } from "lucide-react";
import "./focus.css";

const PHASES: Phase[] = ["focus", "short", "long"];

const onStartStop = startStopPomo;

export function FocusView() {
  const { pomo, settings } = usePomodoro();
  const [zen, setZen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const now = useNow(pomo.status === "running", 250);
  const left = remaining(pomo, now);
  const frac = progress(pomo, now);

  // Space starts or pauses, unless typing.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.code !== "Space" || t?.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      onStartStop();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  // The tab title shows the countdown while it runs.
  useEffect(() => {
    if (pomo.status === "idle") return;
    const plain = document.title;
    return () => { document.title = plain; };
  }, [pomo.status]);
  useEffect(() => { if (pomo.status !== "idle") document.title = `${clock(left)} · ${PHASE_LABEL[pomo.phase]}`; }, [left, pomo.status, pomo.phase]);

  const presetId = POMO_PRESETS.find((p) => p.focusMin === settings.focusMin && p.shortMin === settings.shortMin && p.longMin === settings.longMin && p.rounds === settings.rounds)?.id;

  return (
    <section className="fx-page" data-phase={pomo.phase}>
      <div className="fx-hero has-scene">
        <Scene name={pomo.phase} />
        <Grain />
        <header className="fx-hero-head">
          <div>
            <p className="fx-kicker">Focus</p>
            <h1>Pomodoro</h1>
          </div>
          <div className="fx-hero-tools">
            {canFloat() && <FloatButton />}
            <button type="button" className="fx-icon" onClick={() => setZen(true)} aria-label="Full screen" title="Full screen"><Maximize2 size={18} /></button>
            <button type="button" className="fx-icon" aria-expanded={showSettings} onClick={() => setShowSettings((v) => !v)} aria-label="Pomodoro settings" title="Settings"><Settings2 size={18} /></button>
          </div>
        </header>

        <div className="fx-phases" role="tablist" aria-label="Phase">
          {PHASES.map((ph) => (
            <button key={ph} type="button" role="tab" aria-selected={pomo.phase === ph} className={pomo.phase === ph ? "on" : ""}
              onClick={() => pomo.phase !== ph && changePomo((p, s) => selectPhase(p, ph, s))}>{PHASE_LABEL[ph]}</button>
          ))}
        </div>

        <PomoRing frac={frac} time={clock(left)} phase={pomo.phase} running={pomo.status === "running"} round={Math.min(settings.rounds, pomo.done + (pomo.phase === "focus" ? 1 : 0))} rounds={settings.rounds} done={pomo.done} />

        <input className="fx-intent" value={pomo.label} maxLength={80} placeholder="What are you focusing on?" aria-label="What are you focusing on"
          onChange={(e) => { const label = e.target.value; changePomo((p) => ({ ...p, label })); }} />

        <div className="fx-controls">
          <button type="button" className="fx-round-btn" onClick={() => changePomo((p, s) => resetPomo(p, s))} aria-label="Restart this phase" title="Restart"><RotateCcw size={20} /></button>
          <button type="button" className="fx-main-btn" onClick={onStartStop} aria-label={pomo.status === "running" ? "Pause" : "Start"}>
            {pomo.status === "running" ? <><Pause size={22} /> Pause</> : <><Play size={22} /> {pomo.status === "paused" ? "Resume" : "Start"}</>}
          </button>
          <button type="button" className="fx-round-btn" onClick={skip} aria-label="Skip to the next phase" title="Skip"><SkipForward size={20} /></button>
        </div>

        <div className="fx-presets" role="group" aria-label="Rhythm">
          {POMO_PRESETS.map((p) => (
            <button key={p.id} type="button" className={presetId === p.id ? "on" : ""} aria-pressed={presetId === p.id}
              onClick={() => changePomoSettings({ focusMin: p.focusMin, shortMin: p.shortMin, longMin: p.longMin, rounds: p.rounds })}>
              <strong>{p.label}</strong><small>{p.focusMin}/{p.shortMin}</small>
            </button>
          ))}
        </div>

        {showSettings && <PomoSettingsPanel settings={settings} />}
      </div>

      <div className="fx-grid">
        <Background settings={settings} />
        <Stats />
      </div>

      <PersonalTimers />

      {zen && <Zen onClose={() => setZen(false)} />}
    </section>
  );
}

function PomoRing({ frac, time, phase, running, round, rounds, done }: { frac: number; time: string; phase: Phase; running: boolean; round: number; rounds: number; done: number }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className="fx-ring" data-running={running || undefined}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle className="fx-ring-track" cx="50" cy="50" r={r} />
        <circle className="fx-ring-fill" cx="50" cy="50" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - frac)} />
      </svg>
      <div className="fx-ring-face">
        <span className="fx-ring-time" role="timer" aria-live="off">{time}</span>
        <span className="fx-ring-sub">{phase === "focus" ? `Session ${round} of ${rounds}` : phase === "long" ? "Long break · well done" : "Breathe · stretch · water"}</span>
        <span className="fx-dots" aria-label={`${done} of ${rounds} sessions done`}>
          {Array.from({ length: rounds }, (_, i) => <i key={i} data-on={i < done || undefined} />)}
        </span>
      </div>
    </div>
  );
}

function Stepper({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit?: string; onChange(v: number): void }) {
  return (
    <div className="fx-stepper">
      <span>{label}</span>
      <div>
        <button type="button" onClick={() => onChange(Math.max(min, value - 1))} aria-label={`Less ${label}`}>−</button>
        <output>{value}{unit && <small> {unit}</small>}</output>
        <button type="button" onClick={() => onChange(Math.min(max, value + 1))} aria-label={`More ${label}`}>+</button>
      </div>
    </div>
  );
}

function Toggle({ label, on, onChange, hint }: { label: string; on: boolean; onChange(v: boolean): void; hint?: string }) {
  return (
    <label className="fx-toggle">
      <span><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function PomoSettingsPanel({ settings: s }: { settings: PomoSettings }) {
  const [notify, setNotify] = useState(notifyState());
  return (
    <div className="fx-settings">
      <div className="fx-steppers">
        <Stepper label="Focus" value={s.focusMin} min={1} max={180} unit="min" onChange={(v) => changePomoSettings({ focusMin: v })} />
        <Stepper label="Short break" value={s.shortMin} min={1} max={60} unit="min" onChange={(v) => changePomoSettings({ shortMin: v })} />
        <Stepper label="Long break" value={s.longMin} min={1} max={90} unit="min" onChange={(v) => changePomoSettings({ longMin: v })} />
        <Stepper label="Sessions per round" value={s.rounds} min={1} max={12} onChange={(v) => changePomoSettings({ rounds: v })} />
        <Stepper label="Daily goal" value={s.dailyGoal} min={1} max={24} unit="sessions" onChange={(v) => changePomoSettings({ dailyGoal: v })} />
      </div>
      <div className="fx-toggles">
        <Toggle label="Start breaks automatically" on={s.autoStartBreaks} onChange={(v) => changePomoSettings({ autoStartBreaks: v })} />
        <Toggle label="Start focus automatically" hint="After a break ends" on={s.autoStartFocus} onChange={(v) => changePomoSettings({ autoStartFocus: v })} />
        <Toggle label="Bell at the end of each phase" on={s.chime} onChange={(v) => changePomoSettings({ chime: v })} />
        <Toggle label="Telegram message" hint="Reaches a locked phone" on={s.telegram} onChange={(v) => changePomoSettings({ telegram: v })} />
      </div>
      {notify === "default" && <button type="button" className="fx-chip-btn" onClick={() => void askNotifyPermission().then(setNotify)}>Allow notifications on this device</button>}
      <p className="fx-note">Space starts or pauses. The timer keeps running on other pages and after a reload.</p>
    </div>
  );
}

function Background({ settings }: { settings: PomoSettings }) {
  const mixer = useMixer();
  const choose = (id: string) => {
    changePomoSettings({ ambience: id });
    // Picked while a focus session runs: it starts now.
    const p = pomoSnapshot();
    if (p.status === "running" && p.phase === "focus") startAmbience({ ...settings, ambience: id });
    if (id === "none" && mixerState().playing && p.status !== "idle") pause();
  };
  const quick = [{ id: "none", label: "Silence" }, { id: "current", label: "My current mix" }];
  const names = Object.keys(mixer.mix).map((id) => SOUND_BY_ID.get(id)?.title).filter(Boolean);
  return (
    <div className="fx-card">
      <div className="fx-card-head">
        <h2><Headphones size={16} aria-hidden /> Background</h2>
        <a href={href("sounds")}>Soundscapes →</a>
      </div>
      <p className="fx-note">Plays when a focus session starts.</p>
      <div className="fx-chips" role="group" aria-label="Background sound">
        {quick.map((o) => (
          <button key={o.id} type="button" aria-pressed={settings.ambience === o.id} className={settings.ambience === o.id ? "on" : ""} onClick={() => choose(o.id)}>{o.label}</button>
        ))}
      </div>
      <label className="fx-inline">
        <span>Or a mix</span>
        <select value={quick.some((o) => o.id === settings.ambience) ? "" : settings.ambience} onChange={(e) => e.target.value && choose(e.target.value)}>
          <option value="">Choose a mix…</option>
          {MOODS.map((g) => (
            <optgroup key={g.id} label={g.label}>
              {BUILT_IN_PRESETS.filter((p) => p.mood === g.id).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </optgroup>
          ))}
          {mixer.presets.length > 0 && <optgroup label="My mixes">{mixer.presets.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</optgroup>}
        </select>
      </label>
      <label className="fx-inline">
        <span>On breaks</span>
        <select value={settings.onBreak} onChange={(e) => changePomoSettings({ onBreak: e.target.value as PomoSettings["onBreak"] })}>
          <option value="lower">Lower the volume</option>
          <option value="mute">Silence it</option>
          <option value="keep">Keep playing</option>
        </select>
      </label>
      <div className="fx-now">
        <button type="button" className="fx-play-sm" disabled={!names.length} onClick={() => (mixer.playing ? pause() : play())} aria-label={mixer.playing ? "Pause sound" : "Play sound"}>
          {mixer.playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <span className="fx-now-names">{names.length ? names.join(" · ") : "No sounds in your mix yet"}</span>
        <Volume2 size={15} aria-hidden />
        <input type="range" min={0} max={1} step={0.01} value={mixer.master} onChange={(e) => setMaster(Number(e.target.value))} aria-label="Master volume" />
      </div>
    </div>
  );
}
function Stats() {
  const { pomo, settings } = usePomodoro();
  const now = Date.now();
  const t = todayStats(pomo.log, now);
  const week = weekMinutes(pomo.log, now);
  const max = Math.max(30, ...week.map((d) => d.minutes));
  const days = streak(pomo.log, now);
  const goal = Math.min(1, t.sessions / settings.dailyGoal);
  return (
    <div className="fx-card">
      <div className="fx-card-head"><h2><Activity size={16} aria-hidden /> Today</h2></div>
      <div className="fx-stats">
        <div><Target size={16} aria-hidden /><strong>{t.sessions}<small>/{settings.dailyGoal}</small></strong><span>sessions</span></div>
        <div><TimerIcon size={16} aria-hidden /><strong>{t.minutes}</strong><span>focus min</span></div>
        <div><Flame size={16} aria-hidden /><strong>{days}</strong><span>day streak</span></div>
      </div>
      <div className="fx-goal" aria-label={`${Math.round(goal * 100)}% of today’s goal`}><i style={{ width: `${goal * 100}%` }} /></div>
      <div className="fx-week" aria-label="Focus minutes, last 7 days">
        {week.map((d) => (
          <div key={d.day} title={`${d.minutes} min`}>
            <i style={{ height: `${Math.max(4, (d.minutes / max) * 100)}%` }} data-on={d.minutes > 0 || undefined} />
            <small>{new Date(d.day).toLocaleDateString(undefined, { weekday: "narrow" })}</small>
          </div>
        ))}
      </div>
      {pomo.log.length > 0 && <ul className="fx-log">{pomo.log.slice(-3).reverse().map((x) => <li key={x.at}><span>{new Date(x.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>{x.label ?? "Focus"}<small>{x.minutes} min</small></li>)}</ul>}
    </div>
  );
}

const QUICK = [5, 10, 15, 30, 45, 60];

/** Personal timers: the body ones with their own rules, and quick countdowns. They run on the
 *  same engine as the Bench timers, so they ring on any page and reach Telegram. */
function PersonalTimers() {
  const { timers } = useTimers();
  const active = timers.filter((t) => t.status !== "done" || !t.acked);
  const now = useNow(active.some((t) => t.status === "running"), 500);
  return (
    <div className="fx-card fx-timers">
      <div className="fx-card-head">
        <h2><TimerIcon size={16} aria-hidden /> My timers</h2>
        <a href={href("bench/timers")}>Lab timers in Bench →</a>
      </div>
      <div className="fx-routines">
        <button type="button" className="fx-routine" data-tone="violet" onClick={() => addTimer("Sacral belt", 3600, "violet", true, true)}>
          <span className="fx-routine-ic"><Armchair size={20} /></span>
          <span><strong>Sacral belt</strong><small>1 h · repeats until you stop it</small></span><Play size={18} aria-hidden />
        </button>
        <button type="button" className="fx-routine" data-tone="amber" onClick={() => addTimer("Disc-bulge move", 1200, "amber", true)}>
          <span className="fx-routine-ic"><Activity size={20} /></span>
          <span><strong>Disc-bulge move</strong><small>20 min</small></span><Play size={18} aria-hidden />
        </button>
      </div>
      <div className="fx-quick" role="group" aria-label="Quick timer">
        {QUICK.map((m) => <button key={m} type="button" onClick={() => addTimer(`${m} min`, m * 60, "teal", true)}><Plus size={13} aria-hidden />{m} min</button>)}
      </div>
      {active.length > 0 && (
        <ul className="fx-running">
          {active.map((t) => (
            <li key={t.id} data-tone={t.color} data-status={t.status}>
              <span className="fx-running-name">{t.name}<small>{t.status === "done" ? "Finished" : t.repeat ? `Repeats · ${describeSeconds(t.seconds)}` : describeSeconds(t.seconds)}</small></span>
              <strong>{formatClock(timerLeft(t, now))}</strong>
              {t.status === "running"
                ? <button type="button" className="fx-icon" onClick={() => changeTimer(t.id, pauseTimer)} aria-label={`Pause ${t.name}`}><Pause size={16} /></button>
                : t.status !== "done" && <button type="button" className="fx-icon" onClick={() => startTimers((all, at) => all.map((x) => (x.id === t.id ? startTimer(x, at) : x)))} aria-label={`Resume ${t.name}`}><Play size={16} /></button>}
              <button type="button" className="fx-icon" onClick={() => changeTimers((all) => all.filter((x) => x.id !== t.id))} aria-label={`Remove ${t.name}`}><Square size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      {active.length === 0 && <p className="fx-note">Tap one to start. It rings on any page; with Telegram linked it also reaches your phone.</p>}
    </div>
  );
}

function Zen({ onClose }: { onClose(): void }) {
  const { pomo } = usePomodoro();
  const now = useNow(pomo.status === "running", 250);
  const frac = progress(pomo, now);
  useEffect(() => {
    const el = document.documentElement;
    void el.requestFullscreen?.().catch(() => {});
    return () => { if (document.fullscreenElement) void document.exitFullscreen().catch(() => {}); };
  }, []);
  return (
    <div className="fx-zen has-scene" data-phase={pomo.phase} role="dialog" aria-label="Focus, full screen">
      <Scene name={pomo.phase} />
      <Grain />
      <p className="fx-kicker">{PHASE_LABEL[pomo.phase]}{pomo.label ? ` · ${pomo.label}` : ""}</p>
      <div className="fx-zen-time">{clock(remaining(pomo, now))}</div>
      <div className="fx-zen-bar"><i style={{ width: `${frac * 100}%` }} /></div>
      <button type="button" className="fx-main-btn" onClick={onStartStop}>{pomo.status === "running" ? <><Pause size={22} /> Pause</> : <><Play size={22} /> {pomo.status === "paused" ? "Resume" : "Start"}</>}</button>
      <div className="fx-zen-exit"><SlideToExit onExit={onClose} label="Slide to leave" /></div>
    </div>
  );
}

/** Floats the focus widget over other apps (Chrome and Edge on a computer). */
function FloatButton() {
  const floating = useIsFloating();
  return (
    <button type="button" className="fx-icon" disabled={floating} onClick={() => void openFloat(floatPrefs().rest).catch(() => {})}
      aria-label={floating ? "The widget is floating" : "Float over other apps"} title={floating ? "The widget is floating" : "Float over other apps"}>
      <PictureInPicture2 size={18} />
    </button>
  );
}
