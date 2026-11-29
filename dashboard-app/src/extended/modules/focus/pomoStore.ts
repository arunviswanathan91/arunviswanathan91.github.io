// The Pomodoro lives in this browser (like the Bench timers), so it survives a reload and
// every open tab sees the same one. Only this module reads or writes it.
import { useSyncExternalStore } from "react";
import { load, loadRaw, save } from "../../../lib/persist";
import { putReminder, removeReminder } from "../bench/timers/reminders.ts";
import { showTimerNotification } from "../bench/timers/alerts.ts";
import {
  PHASE_LABEL, advancePomo, applySettings, cleanSettings, freshState, phaseMs, skipPomo, type PhaseEnd, type PomoSettings, type PomoState,
} from "./pomodoro.ts";
import { chime } from "./mixer.ts";

const STATE = "pomodoro";
const SETTINGS = "pomodoro-settings";
const REMINDER_ID = "pomodoro";

function readSettings(): PomoSettings { return cleanSettings(load<Partial<PomoSettings>>(SETTINGS, {})); }
function readState(s: PomoSettings): PomoState {
  const raw = loadRaw<Partial<PomoState> | null>(STATE, null);
  const base = freshState(s);
  if (!raw || typeof raw !== "object") return base;
  const phase = raw.phase === "short" || raw.phase === "long" ? raw.phase : "focus";
  const status = raw.status === "running" || raw.status === "paused" ? raw.status : "idle";
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return {
    phase, status,
    endsAt: status === "running" ? num(raw.endsAt, Date.now()) : null,
    remainingMs: num(raw.remainingMs, phaseMs(phase, s)),
    totalMs: num(raw.totalMs, phaseMs(phase, s)),
    done: num(raw.done, 0),
    label: typeof raw.label === "string" ? raw.label : "",
    log: Array.isArray(raw.log) ? raw.log.filter((x) => x && typeof x.at === "number" && typeof x.minutes === "number") : [],
  };
}

interface Snapshot { pomo: PomoState; settings: PomoSettings }
let snap: Snapshot = (() => { const settings = readSettings(); return { settings, pomo: readState(settings) }; })();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
if (typeof window !== "undefined") window.addEventListener("storage", (e) => {
  if (e.key === null || e.key.endsWith(".pomodoro") || e.key.endsWith(".pomodoro-settings")) { const settings = readSettings(); snap = { settings, pomo: readState(settings) }; emit(); }
});
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const usePomodoro = () => useSyncExternalStore(subscribe, () => snap);
/** The Pomodoro as it is now, for event handlers. */
export const pomoSnapshot = () => snap.pomo;

/** Keep the Telegram backup in line: one row, due when the running phase ends. */
function syncReminder(p: PomoState, s: PomoSettings) {
  if (s.telegram && p.status === "running" && p.endsAt !== null && p.totalMs >= 120_000) {
    const what = p.phase === "focus" ? "Focus session done — take a break" : `${PHASE_LABEL[p.phase]} over — back to focus`;
    putReminder(REMINDER_ID, { at: p.endsAt, title: what, body: p.label.trim() || null });
  } else removeReminder(REMINDER_ID);
}

let lastReminderKey = "";
function commit(pomo: PomoState, settings = snap.settings) {
  save(STATE, pomo);
  snap = { pomo, settings };
  const key = `${settings.telegram}|${pomo.status}|${pomo.endsAt}|${pomo.phase}`;
  if (key !== lastReminderKey) { lastReminderKey = key; syncReminder(pomo, settings); }
  emit();
}

function announce(ended: PhaseEnd[], loud: boolean) {
  const last = ended[ended.length - 1];
  if (!last || !loud) return;
  if (snap.settings.chime) chime(last.phase === "focus" ? "break" : "focus");
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* unsupported */ }
  void showTimerNotification({ id: REMINDER_ID, name: `${PHASE_LABEL[last.phase]} done`, endedAt: last.endedAt, setTitle: "Pomodoro", next: last.started ? PHASE_LABEL[last.next] : undefined });
}

/** Change the Pomodoro: `fn` gets it with the clock already moved to now. */
export function changePomo(fn: (p: PomoState, s: PomoSettings, now: number) => PomoState) {
  const now = Date.now();
  const { state, ended } = advancePomo(snap.pomo, snap.settings, now);
  announce(ended, ended.length > 0 && now - ended[ended.length - 1].endedAt < 5 * 60_000);
  commit(fn(state, snap.settings, now));
}

/** Called every second by the host while a phase runs. */
export function tickPomo() {
  const now = Date.now();
  const { state, ended } = advancePomo(snap.pomo, snap.settings, now);
  if (!ended.length) return;
  // Phases that ended long ago (the app was closed) are counted but not rung.
  announce(ended, now - ended[ended.length - 1].endedAt < 5 * 60_000);
  commit(state);
}

export const skip = () => changePomo((p, s, now) => skipPomo(p, s, now));

export function changePomoSettings(patch: Partial<PomoSettings>) {
  const settings = cleanSettings({ ...snap.settings, ...patch });
  save(SETTINGS, settings);
  lastReminderKey = "";
  commit(applySettings(snap.pomo, settings), settings);
}
