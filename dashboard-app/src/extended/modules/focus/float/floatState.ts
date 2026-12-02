// The floating focus widget: which resting marker it shows, which widget a click opens (both kept
// in this browser), and the live picture of the timer and the sound that every marker and widget
// draws from. Nothing here is new data: it reads the Pomodoro and the Soundscapes mixer.
import { useSyncExternalStore } from "react";
import { load, save } from "../../../../lib/persist";
import { useNow } from "../../bench/timers/store.ts";
import { useMixer, type MixerState } from "../mixer.ts";
import { PHASE_LABEL, progress, remaining, type Phase } from "../pomodoro.ts";
import { usePomodoro } from "../pomoStore.ts";
import { BUILT_IN_PRESETS, SOUND_BY_ID, sameMix } from "../sounds.ts";

export type RestKind = "dot" | "tab" | "capsule";
export type OpenKind = "window" | "orbit" | "ribbon";
export interface FloatPrefs { rest: RestKind; opens: OpenKind }

/** The resting markers, drawn size in CSS pixels; each sits in a 44px hit area. */
export const REST: Record<RestKind, { name: string; w: number; h: number; blurb: string }> = {
  dot: { name: "Dot", w: 32, h: 32, blurb: "A bead in a ring at a corner" },
  tab: { name: "Edge tab", w: 6, h: 64, blurb: "A sliver on the side of the screen" },
  capsule: { name: "Capsule", w: 50, h: 28, blurb: "The bead and the minutes left" },
};
/** The widgets a click opens. */
export const OPEN: Record<OpenKind, { name: string; w: number; h: number; blurb: string }> = {
  window: { name: "Window", w: 340, h: 214, blurb: "The Focus scene, the clock and the sound" },
  orbit: { name: "Orbit", w: 232, h: 262, blurb: "A round dial and three sounds" },
  ribbon: { name: "Ribbon", w: 470, h: 52, blurb: "One line for the top of the screen" },
};
/** Coverage is measured against a common laptop screen. */
export const SCREEN = { w: 1440, h: 900 };
export const coverage = (k: RestKind) => (100 * REST[k].w * REST[k].h) / (SCREEN.w * SCREEN.h);
console.assert((Object.keys(REST) as RestKind[]).every((k) => coverage(k) < 0.2), "every resting marker covers under 0.2% of the screen");

const KEY = "focus-float";
const DEFAULTS: FloatPrefs = { rest: "dot", opens: "orbit" };
const clean = (p: Partial<FloatPrefs>): FloatPrefs => ({
  rest: p.rest && p.rest in REST ? p.rest : DEFAULTS.rest,
  opens: p.opens && p.opens in OPEN ? p.opens : DEFAULTS.opens,
});
let prefs = clean(load<Partial<FloatPrefs>>(KEY, {}));
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
if (typeof window !== "undefined") window.addEventListener("storage", (e) => {
  if (e.key === null || e.key.endsWith("." + KEY)) { prefs = clean(load<Partial<FloatPrefs>>(KEY, {})); listeners.forEach((fn) => fn()); }
});
export const useFloatPrefs = () => useSyncExternalStore(subscribe, () => prefs);
export const floatPrefs = () => prefs;
export function setFloatPrefs(patch: Partial<FloatPrefs>) {
  prefs = clean({ ...prefs, ...patch });
  save(KEY, prefs);
  listeners.forEach((fn) => fn());
}

/** What every marker and widget shows. */
export interface FloatView {
  phase: Phase;
  running: boolean;
  /** Not started yet. */
  idle: boolean;
  /** 0 at the start of the phase, 1 at its end. */
  p: number;
  leftMs: number;
  mins: number;
  /** Sound is playing right now. */
  sound: boolean;
  mixName: string;
  /** The built-in or saved mix playing now, if it is one. */
  presetId: string | null;
  /** The desktop companion cannot reach the app: the timer shown is the last one it heard. */
  offline?: boolean;
  phaseWord: string;
  /** Focus sessions done since the last long break, and how many make a round. */
  done: number;
  rounds: number;
}

export function presetIdOf(m: MixerState): string | null {
  return [...m.presets, ...BUILT_IN_PRESETS].find((p) => sameMix(p.mix, m.mix))?.id ?? null;
}

export function mixLabel(m: MixerState): string {
  const ids = Object.keys(m.mix);
  if (!ids.length) return "No sound chosen";
  const preset = [...m.presets, ...BUILT_IN_PRESETS].find((p) => sameMix(p.mix, m.mix));
  if (preset) return preset.label;
  const titles = ids.map((id) => SOUND_BY_ID.get(id)?.title).filter(Boolean);
  return `${titles[0]}${titles.length > 1 ? ` +${titles.length - 1}` : ""}`;
}

export function useFloatView(): FloatView {
  const { pomo, settings } = usePomodoro();
  const mixer = useMixer();
  const running = pomo.status === "running";
  const now = useNow(running, 1000);
  const leftMs = remaining(pomo, now);
  const sound = mixer.playing && Object.keys(mixer.mix).length > 0;
  return {
    phase: pomo.phase, running, idle: pomo.status === "idle", p: progress(pomo, now), leftMs,
    mins: Math.ceil(leftMs / 60_000), sound, mixName: sound ? mixLabel(mixer) : "Silence", presetId: presetIdOf(mixer),
    phaseWord: pomo.status === "paused" ? "Paused" : pomo.status === "idle" ? `${PHASE_LABEL[pomo.phase]}, not started` : PHASE_LABEL[pomo.phase],
    done: pomo.done, rounds: settings.rounds,
  };
}

/** A still picture of one state, for the Settings previews and the States table. */
export function stillView(phase: Phase, opts: { running?: boolean; sound?: boolean; p?: number; mins?: number } = {}): FloatView {
  const p = opts.p ?? 0.5;
  return {
    phase, running: opts.running ?? true, idle: false, p, leftMs: (opts.mins ?? 12) * 60_000, mins: opts.mins ?? 12,
    sound: opts.sound ?? true, mixName: opts.sound === false ? "Silence" : "Chai stop", presetId: "p-chai",
    phaseWord: opts.running === false ? "Paused" : PHASE_LABEL[phase], done: 1, rounds: 4,
  };
}
