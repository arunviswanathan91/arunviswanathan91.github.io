// The soundscape mixer: one audio graph for the whole app, so the background keeps playing
// while you move between pages. The chosen mix, volumes and saved presets live in this
// browser; whether it is playing does not (a browser only lets sound start from a tap).
//
//   sound ─▶ its gain ─┐
//   sound ─▶ its gain ─┼─▶ duck (Pomodoro breaks) ─▶ master ─▶ speakers
//   noise ─▶ its gain ─┘
import { useSyncExternalStore } from "react";
import { supabase } from "../../../lib/supabase";
import { load, save } from "../../../lib/persist";
import { BUCKET, SOUND_BY_ID, cleanMix, type Mix, type Preset } from "./sounds.ts";

const KEY = "soundscape";
const FADE = 0.6;

interface Saved { mix: Mix; master: number; presets: Preset[] }
export interface MixerState extends Saved {
  playing: boolean;
  /** A mix was playing before the last reload: the browser won't auto-start it, so the dock
   *  stays visible for one-tap resume until the next play/pause clears this. */
  resumable: boolean;
  /** Multiplier set by the Pomodoro on breaks (1 = full). */
  duck: number;
  /** When the sleep timer stops the sound (ms since epoch). */
  sleepAt: number | null;
  /** Sounds still buffering, and ones that could not load (with why). */
  loading: string[];
  failed: Record<string, string>;
}

function readSaved(): Saved {
  const raw = load<Partial<Saved>>(KEY, {});
  const presets = Array.isArray(raw.presets)
    ? raw.presets.flatMap((p) => (p && typeof p.id === "string" && typeof p.label === "string" ? [{ id: p.id, label: p.label, mix: cleanMix(p.mix) }] : []))
    : [];
  const master = Number(raw.master);
  return { mix: cleanMix(raw.mix), master: Number.isFinite(master) ? Math.min(1, Math.max(0, master)) : 0.8, presets };
}

const saved0 = readSaved();
let state: MixerState = {
  ...saved0, playing: false,
  resumable: load<{ playing?: boolean }>(KEY, {}).playing === true && Object.keys(saved0.mix).length > 0,
  duck: 1, sleepAt: null, loading: [], failed: {},
};
const listeners = new Set<() => void>();
function set(patch: Partial<MixerState>, persist = false) {
  // Any explicit play/pause ends the "resume after reload" hint.
  if ("playing" in patch) patch = { resumable: false, ...patch };
  state = { ...state, ...patch };
  if (persist) save(KEY, { mix: state.mix, master: state.master, presets: state.presets, playing: state.playing });
  listeners.forEach((fn) => fn());
  sync();
}
/** Change what the page shows only (spinners, errors): the audio is left alone, so this can
 *  never feed back into sync(). */
function show(patch: Partial<MixerState>) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const useMixer = () => useSyncExternalStore(subscribe, () => state);
export const mixerState = () => state;

// ── Audio graph ──────────────────────────────────────────────────────────────

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let duckGain: GainNode | null = null;

function audio(): AudioContext | null {
  if (ctx) return ctx;
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    masterGain = ctx.createGain();
    duckGain = ctx.createGain();
    duckGain.connect(masterGain).connect(ctx.destination);
    return ctx;
  } catch { return null; }
}

interface Channel {
  gain: GainNode | null;
  el?: HTMLAudioElement;
  /** The element plays straight to the speakers (no Web Audio): volume set on it. */
  direct?: boolean;
  noise?: AudioBufferSourceNode;
  stopTimer?: number;
}
const channels = new Map<string, Channel>();

// Signed links to the private bucket, renewed before they expire.
const urls = new Map<string, { url: string; until: number }>();
async function signedUrl(file: string): Promise<string> {
  const hit = urls.get(file);
  if (hit && hit.until > Date.now() + 60_000) return hit.url;
  if (!supabase) throw new Error("Sign in to stream this sound");
  const files = [...new Set([file, ...Object.keys(state.mix).flatMap((id) => SOUND_BY_ID.get(id)?.file ?? [])])];
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(files, 6 * 3600);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) if (row.signedUrl && row.path) urls.set(row.path, { url: row.signedUrl, until: Date.now() + 6 * 3600_000 });
  const got = urls.get(file);
  if (!got) throw new Error("Not found in the Sounds bucket");
  return got.url;
}

function noiseBuffer(a: AudioContext, kind: "white" | "pink" | "brown"): AudioBuffer {
  const seconds = 8;
  const buf = a.createBuffer(2, a.sampleRate * seconds, a.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "white") d[i] = w * 0.35;
      else if (kind === "pink") {
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09; b6 = w * 0.115926;
      } else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    }
    // Cross-fade the ends so the loop has no click.
    const fade = Math.floor(a.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) { const t = i / fade; d[i] = d[i] * t + d[d.length - fade + i] * (1 - t); }
  }
  return buf;
}

function target(id: string): number {
  if (!state.playing || !(id in state.mix)) return 0;
  return state.mix[id] * state.duck * state.master;
}

function ramp(g: AudioParam, value: number, a: AudioContext, seconds = FADE) {
  const now = a.currentTime;
  g.cancelScheduledValues(now);
  g.setValueAtTime(g.value, now);
  g.linearRampToValueAtTime(value, now + seconds);
}

async function open(id: string): Promise<Channel | null> {
  const a = audio();
  const sound = SOUND_BY_ID.get(id);
  if (!sound) return null;
  if (sound.noise) {
    if (!a || !duckGain) return null;
    const gain = a.createGain();
    gain.gain.value = 0;
    gain.connect(duckGain);
    const src = a.createBufferSource();
    src.buffer = noiseBuffer(a, sound.noise);
    src.loop = true;
    src.connect(gain);
    src.start();
    return { gain, noise: src };
  }
  const el = new Audio();
  elements.add(el);
  el.loop = true;
  el.preload = "auto";
  el.crossOrigin = "anonymous";
  (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
  let gain: GainNode | null = null;
  let direct = true;
  if (a && duckGain) {
    try {
      const src = a.createMediaElementSource(el);
      gain = a.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(duckGain);
      direct = false;
    } catch { gain = null; }
  }
  el.volume = direct ? 0 : 1;
  el.addEventListener("waiting", () => { if (!el.paused) setLoading(id, true); });
  el.addEventListener("playing", () => setLoading(id, false));
  el.addEventListener("pause", () => setLoading(id, false));
  el.addEventListener("error", () => { setLoading(id, false); if (elements.has(el)) show({ failed: { ...state.failed, [id]: "Could not play this file" } }); });
  el.src = await signedUrl(sound.file!);
  return { gain, el, direct };
}

const opening = new Map<string, Promise<void>>();

function setLoading(id: string, on: boolean) {
  const has = state.loading.includes(id);
  if (on !== has) show({ loading: on ? [...state.loading, id] : state.loading.filter((x) => x !== id) });
}

/** Every audio element ever made, so a stray one can always be silenced. */
const elements = new Set<HTMLAudioElement>();

function dispose(ch: Channel) {
  if (ch.stopTimer) window.clearTimeout(ch.stopTimer);
  if (ch.el) { ch.el.pause(); ch.el.removeAttribute("src"); ch.el.load(); elements.delete(ch.el); }
  try { ch.noise?.stop(); } catch { /* already stopped */ }
  ch.gain?.disconnect();
}

// sync() changes state (loading flags), which calls sync() again. Instead of running inside
// itself, a nested call just asks the running one to go round once more.
let syncing = false;
let again = false;
function sync() {
  if (syncing) { again = true; return; }
  syncing = true;
  try {
    do { again = false; syncOnce(); } while (again);
  } finally { syncing = false; }
  updateMediaSession();
  scheduleSleep();
  sweep();
}

/** After a fade, pause any element that is not meant to be heard (belt and braces). */
let sweepTimer: number | null = null;
function sweep() {
  if (sweepTimer !== null) window.clearTimeout(sweepTimer);
  sweepTimer = window.setTimeout(() => {
    sweepTimer = null;
    const wanted = new Set<HTMLAudioElement>();
    for (const [id, ch] of channels) if (ch.el && target(id) > 0) wanted.add(ch.el);
    for (const el of elements) if (!wanted.has(el) && !el.paused) el.pause();
  }, FADE * 1000 + 200);
}

/** Bring every channel in line with the state: open what is wanted, fade the rest out. */
function syncOnce() {
  const a = ctx;
  for (const id of new Set([...channels.keys(), ...Object.keys(state.mix)])) {
    const want = target(id);
    const ch = channels.get(id);
    if (!ch) {
      if (want > 0 && !opening.has(id) && !state.failed[id]) {
        // Claim it before anything else can run, so it is only ever opened once.
        opening.set(id, open(id).then((c) => {
          if (!c) return;
          if (channels.has(id)) dispose(c); // a copy already exists: never keep two
          else channels.set(id, c);
        }).catch((e: unknown) => {
          show({ failed: { ...state.failed, [id]: e instanceof Error ? e.message : "Could not load" } });
        }).finally(() => {
          opening.delete(id);
          setLoading(id, false);
          sync();
        }));
        setLoading(id, true);
      }
      continue;
    }
    if (ch.stopTimer) { window.clearTimeout(ch.stopTimer); ch.stopTimer = undefined; }
    if (ch.gain && a) ramp(ch.gain.gain, want, a);
    else if (ch.el && ch.direct) ch.el.volume = Math.min(1, want);
    if (ch.el) {
      if (want > 0 && ch.el.paused) {
        // play() first: it marks the element as playing at once, so the update below
        // (which runs sync again) does not start it twice.
        const el = ch.el;
        if (el.readyState < 3) setLoading(id, true);
        el.play().catch((e: unknown) => {
          setLoading(id, false);
          // The browser wants a tap first: show the mix as paused, so Play is one tap away.
          if (e instanceof DOMException && e.name === "NotAllowedError") set({ playing: false });
          else if (!(e instanceof DOMException && e.name === "AbortError")) show({ failed: { ...state.failed, [id]: "Could not play this file" } });
        });
      } else if (want === 0 && !ch.el.paused) {
        // Pause once faded, so nothing streams in the background.
        ch.stopTimer = window.setTimeout(() => ch.el?.pause(), FADE * 1000 + 80);
      }
    }
    // Dropped from the mix: let the fade finish, then free it.
    if (!(id in state.mix)) {
      if (ch.stopTimer) window.clearTimeout(ch.stopTimer);
      ch.stopTimer = window.setTimeout(() => {
        if (id in state.mix || channels.get(id) !== ch) return;
        dispose(ch);
        channels.delete(id);
      }, FADE * 1000 + 120);
    }
  }
}

// ── Lock screen / headphone controls ─────────────────────────────────────────

let sessionWired = false;
function updateMediaSession() {
  const ms = typeof navigator !== "undefined" ? navigator.mediaSession : undefined;
  if (!ms) return;
  try {
    if (!sessionWired) {
      ms.setActionHandler("play", () => play());
      ms.setActionHandler("pause", () => pause());
      sessionWired = true;
    }
    const names = Object.keys(state.mix).map((id) => SOUND_BY_ID.get(id)?.title).filter(Boolean).join(" · ");
    if (typeof MediaMetadata !== "undefined") ms.metadata = new MediaMetadata({ title: names || "Soundscape", artist: "Arun’s workspace" });
    ms.playbackState = state.playing && Object.keys(state.mix).length ? "playing" : "paused";
  } catch { /* partial support */ }
}

let sleepTimer: number | null = null;
function scheduleSleep() {
  if (sleepTimer !== null) { window.clearTimeout(sleepTimer); sleepTimer = null; }
  if (state.sleepAt === null || !state.playing) return;
  sleepTimer = window.setTimeout(() => { sleepTimer = null; set({ playing: false, sleepAt: null }); }, Math.max(0, state.sleepAt - Date.now()));
}

// ── Actions (call from a tap: starting sound needs one) ──────────────────────

function wake() {
  const a = audio();
  if (a && a.state !== "running") void a.resume().catch(() => {});
  if (masterGain) masterGain.gain.value = 1;
}

export function play() {
  if (!Object.keys(state.mix).length) return;
  wake();
  set({ playing: true, failed: {} }, true);
}
export function pause() { set({ playing: false }, true); }
export function togglePlay() { if (state.playing) pause(); else play(); }

/** Add a sound to the mix (and start playing), or take it out. */
export function toggleSound(id: string) {
  const mix = { ...state.mix };
  if (id in mix) delete mix[id];
  else { mix[id] = 0.5; wake(); }
  const failed = { ...state.failed };
  delete failed[id];
  set({ mix, failed, playing: id in mix ? true : state.playing && Object.keys(mix).length > 0 }, true);
}

export function setVolume(id: string, v: number) {
  if (!(id in state.mix)) return;
  set({ mix: { ...state.mix, [id]: Math.min(1, Math.max(0, v)) } }, true);
}
export function setMaster(v: number) { set({ master: Math.min(1, Math.max(0, v)) }, true); }

/** Replace the mix; `start` plays it at once. */
export function loadMix(mix: Mix, start = true) {
  if (start) wake();
  set({ mix: cleanMix(mix), failed: {}, playing: start ? Object.keys(mix).length > 0 : state.playing }, true);
}
export function clearMix() { set({ mix: {}, playing: false }, true); }

export function savePreset(label: string): Preset | null {
  if (!Object.keys(state.mix).length || !label.trim()) return null;
  const p: Preset = { id: `u-${Date.now().toString(36)}`, label: label.trim().slice(0, 40), mix: { ...state.mix } };
  set({ presets: [...state.presets, p] }, true);
  return p;
}
export function deletePreset(id: string) { set({ presets: state.presets.filter((p) => p.id !== id) }, true); }

/** Pomodoro breaks lower or mute the background; 1 restores it. */
export function setDuck(v: number) { if (Math.abs(state.duck - v) > 0.001) set({ duck: v }); }

export function setSleep(minutes: number | null) { set({ sleepAt: minutes ? Date.now() + minutes * 60_000 : null }); }

// ── Bell ─────────────────────────────────────────────────────────────────────

/** A soft bell, straight to the speakers (not lowered by a break): two notes falling
 *  into a break, two rising back into focus. */
export function chime(kind: "break" | "focus") {
  const a = audio();
  if (!a) return;
  if (a.state !== "running") void a.resume().catch(() => {});
  const notes = kind === "break" ? [784, 523.25] : [523.25, 784];
  notes.forEach((hz, i) => {
    const at = a.currentTime + 0.05 + i * 0.45;
    for (const [mult, level] of [[1, 0.28], [2.01, 0.08], [3.98, 0.03]] as const) {
      const osc = a.createOscillator();
      const g = a.createGain();
      osc.type = "sine";
      osc.frequency.value = hz * mult;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(level, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 2.4 / mult);
      osc.connect(g).connect(a.destination);
      osc.start(at);
      osc.stop(at + 2.5);
    }
  });
}

/** Unlock audio from a tap (the Pomodoro start button), so the bell may ring later. */
export function unlockMixerAudio() { wake(); }
