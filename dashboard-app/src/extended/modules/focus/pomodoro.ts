// Pomodoro: every change is a pure function over plain data with the clock passed in.
// A running phase is stored as the moment it ends, so a sleeping phone or a throttled tab
// cannot drift, and phases that ended while the app was closed are accounted for at their
// true times when it is next opened.

export type Phase = "focus" | "short" | "long";
export type PomoStatus = "idle" | "running" | "paused";

export interface PomoSettings {
  focusMin: number;
  shortMin: number;
  longMin: number;
  /** Focus sessions before a long break. */
  rounds: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  /** Focus sessions a day to aim for. */
  dailyGoal: number;
  /** A soft bell when a phase ends. */
  chime: boolean;
  /** Also send a Telegram message when a phase ends (phases of two minutes or more). */
  telegram: boolean;
  /** What plays in the background: none, the current mix, or a preset id. */
  ambience: string;
  /** What the background does on a break. */
  onBreak: "keep" | "lower" | "mute";
}

export const DEFAULT_SETTINGS: PomoSettings = {
  focusMin: 25, shortMin: 5, longMin: 15, rounds: 4,
  autoStartBreaks: true, autoStartFocus: false, dailyGoal: 8,
  chime: true, telegram: true, ambience: "none", onBreak: "lower",
};

export interface PomoPreset { id: string; label: string; focusMin: number; shortMin: number; longMin: number; rounds: number }
export const POMO_PRESETS: PomoPreset[] = [
  { id: "classic", label: "Classic", focusMin: 25, shortMin: 5, longMin: 15, rounds: 4 },
  { id: "light", label: "Light", focusMin: 20, shortMin: 5, longMin: 15, rounds: 4 },
  { id: "deep", label: "Deep work", focusMin: 50, shortMin: 10, longMin: 30, rounds: 3 },
  { id: "sprint", label: "Sprint", focusMin: 15, shortMin: 3, longMin: 10, rounds: 4 },
];

export interface Session {
  /** When the focus session ended (ms since epoch). */
  at: number;
  minutes: number;
  label?: string;
}

export interface PomoState {
  phase: Phase;
  status: PomoStatus;
  /** Running: when the phase ends. */
  endsAt: number | null;
  /** Idle or paused: time left. */
  remainingMs: number;
  /** Length of the current phase, for the progress ring. */
  totalMs: number;
  /** Focus sessions finished since the last long break. */
  done: number;
  /** What this block of work is for. */
  label: string;
  /** Finished focus sessions, newest last (kept for two weeks). */
  log: Session[];
}

export interface PhaseEnd { phase: Phase; next: Phase; endedAt: number; started: boolean }

export const PHASE_LABEL: Record<Phase, string> = { focus: "Focus", short: "Short break", long: "Long break" };

const clampMin = (n: number, lo: number, hi: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo);

export function cleanSettings(s: Partial<PomoSettings>): PomoSettings {
  const m = { ...DEFAULT_SETTINGS, ...s };
  return {
    ...m,
    focusMin: clampMin(m.focusMin, 1, 180), shortMin: clampMin(m.shortMin, 1, 60), longMin: clampMin(m.longMin, 1, 90),
    rounds: clampMin(m.rounds, 1, 12), dailyGoal: clampMin(m.dailyGoal, 1, 24),
    onBreak: m.onBreak === "keep" || m.onBreak === "mute" ? m.onBreak : "lower",
    ambience: typeof m.ambience === "string" ? m.ambience : "none",
  };
}

export const phaseMs = (phase: Phase, s: PomoSettings) => (phase === "focus" ? s.focusMin : phase === "short" ? s.shortMin : s.longMin) * 60_000;

export function freshState(s: PomoSettings = DEFAULT_SETTINGS): PomoState {
  const ms = phaseMs("focus", s);
  return { phase: "focus", status: "idle", endsAt: null, remainingMs: ms, totalMs: ms, done: 0, label: "", log: [] };
}

export function remaining(p: PomoState, now: number): number {
  return p.status === "running" && p.endsAt !== null ? Math.max(0, p.endsAt - now) : p.remainingMs;
}

/** 0 at the start of the phase, 1 at its end. */
export function progress(p: PomoState, now: number): number {
  return p.totalMs > 0 ? Math.min(1, Math.max(0, 1 - remaining(p, now) / p.totalMs)) : 0;
}

export function startPomo(p: PomoState, now: number): PomoState {
  if (p.status === "running") return p;
  const left = p.remainingMs > 0 ? p.remainingMs : p.totalMs;
  return { ...p, status: "running", endsAt: now + left, remainingMs: left };
}

export function pausePomo(p: PomoState, now: number): PomoState {
  if (p.status !== "running" || p.endsAt === null) return p;
  return { ...p, status: "paused", endsAt: null, remainingMs: Math.max(0, p.endsAt - now) };
}

export const togglePomo = (p: PomoState, now: number) => (p.status === "running" ? pausePomo(p, now) : startPomo(p, now));

/** Back to the start of the current phase, stopped. */
export function resetPomo(p: PomoState, s: PomoSettings): PomoState {
  const ms = phaseMs(p.phase, s);
  return { ...p, status: "idle", endsAt: null, remainingMs: ms, totalMs: ms };
}

/** Jump to a phase, stopped and full length. */
export function selectPhase(p: PomoState, phase: Phase, s: PomoSettings): PomoState {
  const ms = phaseMs(phase, s);
  return { ...p, phase, status: "idle", endsAt: null, remainingMs: ms, totalMs: ms };
}

/** The phase that follows `phase`, given how many focus sessions are done (counting the one that just ended). */
export function nextPhase(phase: Phase, done: number, s: PomoSettings): Phase {
  if (phase !== "focus") return "focus";
  return done >= s.rounds ? "long" : "short";
}

const TWO_WEEKS = 14 * 86_400_000;
const trimLog = (log: Session[], now: number) => log.filter((x) => now - x.at < TWO_WEEKS);

/** Finish the current phase at `endedAt` (it ran out, or was skipped) and set up the next. */
function finish(p: PomoState, s: PomoSettings, endedAt: number, counted: boolean): { state: PomoState; end: PhaseEnd } {
  let done = p.done;
  let log = p.log;
  if (p.phase === "focus") {
    done += 1;
    if (counted) {
      const minutes = Math.max(1, Math.round((p.totalMs - (p.status === "running" && p.endsAt !== null ? Math.max(0, p.endsAt - endedAt) : p.remainingMs)) / 60_000));
      log = trimLog([...log, { at: endedAt, minutes, ...(p.label.trim() ? { label: p.label.trim() } : {}) }], endedAt);
    }
  }
  const next = nextPhase(p.phase, done, s);
  if (next === "long") done = s.rounds; // shown full until the long break ends
  if (p.phase === "long") done = 0;
  const auto = next === "focus" ? s.autoStartFocus : s.autoStartBreaks;
  const ms = phaseMs(next, s);
  const state: PomoState = { ...p, phase: next, done, log, totalMs: ms, remainingMs: ms, status: auto ? "running" : "idle", endsAt: auto ? endedAt + ms : null };
  return { state, end: { phase: p.phase, next, endedAt, started: auto } };
}

/** Skip to the next phase now. A skipped focus session still counts towards the long break but is only logged if most of it was done. */
export function skipPomo(p: PomoState, s: PomoSettings, now: number): PomoState {
  const left = remaining(p, now);
  const counted = p.phase === "focus" && left <= p.totalMs * 0.5;
  const { state } = finish({ ...p, status: "paused", endsAt: null, remainingMs: left }, s, now, counted);
  // A skip is deliberate: the next phase waits for a tap unless the timer was already running.
  return p.status === "running" ? state : { ...state, status: "idle", endsAt: null };
}

/** Move the clock to `now`, finishing every phase whose end has passed. */
export function advancePomo(p: PomoState, s: PomoSettings, now: number): { state: PomoState; ended: PhaseEnd[] } {
  let state = p;
  const ended: PhaseEnd[] = [];
  for (let i = 0; i < 200 && state.status === "running" && state.endsAt !== null && state.endsAt <= now; i++) {
    const r = finish(state, s, state.endsAt, true);
    state = r.state;
    ended.push(r.end);
  }
  return { state, ended };
}

/** New lengths from Settings: an idle timer picks them up at once; a running one keeps going. */
export function applySettings(p: PomoState, s: PomoSettings): PomoState {
  return p.status === "idle" ? resetPomo(p, s) : p;
}

export function dayStart(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function todayStats(log: Session[], now: number): { sessions: number; minutes: number } {
  const from = dayStart(now);
  const today = log.filter((x) => x.at >= from);
  return { sessions: today.length, minutes: today.reduce((a, x) => a + x.minutes, 0) };
}

/** Minutes of focus on each of the last `days` days, oldest first. */
export function weekMinutes(log: Session[], now: number, days = 7): { day: number; minutes: number }[] {
  const out: { day: number; minutes: number }[] = [];
  const today = dayStart(now);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const from = d.getTime();
    const e = new Date(from);
    e.setDate(e.getDate() + 1);
    out.push({ day: from, minutes: log.filter((x) => x.at >= from && x.at < e.getTime()).reduce((a, x) => a + x.minutes, 0) });
  }
  return out;
}

/** Consecutive days, ending today (or yesterday, if nothing yet today), with at least one session. */
export function streak(log: Session[], now: number): number {
  const days = new Set(log.map((x) => dayStart(x.at)));
  const d = new Date(dayStart(now));
  if (!days.has(d.getTime())) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(d.getTime())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

const two = (n: number) => String(n).padStart(2, "0");
export function clock(ms: number): string {
  const t = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return h ? `${h}:${two(m)}:${two(sec)}` : `${two(m)}:${two(sec)}`;
}
