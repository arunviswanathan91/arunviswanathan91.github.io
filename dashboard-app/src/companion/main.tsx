// The desktop companion's window (desktop-companion/ wraps this page in a frameless, transparent,
// always-on-top Tauri window). It signs in once, then rests as the chosen marker at the edge of the
// screen and opens into the chosen widget on a click. The web app keeps the timer and plays the
// sound; this page shows their state and sends taps back over the live channel (companionSync.ts).
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { PHASE_LABEL } from "../extended/modules/focus/pomodoro.ts";
import { ActionsContext, OpenWidget, RestFace, type FloatActions } from "../extended/modules/focus/float/FloatParts.tsx";
import { OPEN, type FloatView, type RestKind } from "../extended/modules/focus/float/floatState.ts";
import { OFFLINE_AFTER_MS, openChannel, type SyncCommand, type SyncState } from "../extended/modules/focus/float/companionSync.ts";
import "../fonts.css";
import "../styles.css";
import "../grain.css";
import "../ledger.css";
import "../extended/modules/focus/float/float.css";
import "./companion.css";

const WORKSPACE_URL = "https://arunviswanathan91.github.io/dashboard/#/tools/focus";

// ---- the native window (Tauri); in a plain browser these do nothing, so the page can be tried there ----
type TauriWin = {
  setSize(s: unknown): Promise<void>; setPosition(p: unknown): Promise<void>; outerPosition(): Promise<{ x: number; y: number }>;
  scaleFactor(): Promise<number>; startDragging(): Promise<void>; onMoved(cb: () => void): Promise<() => void>; show(): Promise<void>; setFocus(): Promise<void>;
};
type Tauri = {
  window: { getCurrentWindow(): TauriWin; primaryMonitor?(): Promise<{ position: { x: number; y: number }; size: { width: number; height: number }; scaleFactor: number; workArea?: { position: { x: number; y: number }; size: { width: number; height: number } } } | null>; currentMonitor(): Promise<{ position: { x: number; y: number }; size: { width: number; height: number }; scaleFactor: number; workArea?: { position: { x: number; y: number }; size: { width: number; height: number } } } | null>; LogicalSize?: new (w: number, h: number) => unknown; LogicalPosition?: new (x: number, y: number) => unknown };
  dpi?: { LogicalSize: new (w: number, h: number) => unknown; LogicalPosition: new (x: number, y: number) => unknown };
  opener?: { openUrl(url: string): Promise<void> };
  event?: { listen(name: string, cb: () => void): Promise<() => void> };
  core?: { invoke(cmd: string, args?: Record<string, unknown>): Promise<unknown> };
};
const T = (window as unknown as { __TAURI__?: Tauri }).__TAURI__ ?? null;
const win = T?.window.getCurrentWindow() ?? null;
const Size = T ? (T.dpi?.LogicalSize ?? T.window.LogicalSize)! : null;
const Pos = T ? (T.dpi?.LogicalPosition ?? T.window.LogicalPosition)! : null;

/** The usable part of the screen the window is on, in logical pixels. */
async function workArea() {
  // A hidden window may not know its screen yet; then use the main one.
  const m = (await T?.window.currentMonitor()) ?? (await T?.window.primaryMonitor?.()) ?? null;
  if (!m) return { x: 0, y: 0, w: window.screen.availWidth, h: window.screen.availHeight };
  const a = m.workArea ?? { position: m.position, size: m.size }, sf = m.scaleFactor;
  return { x: a.position.x / sf, y: a.position.y / sf, w: a.size.width / sf, h: a.size.height / sf };
}
async function place(w: number, h: number, x: number, y: number) {
  if (!win || !Size || !Pos) return;
  await win.setSize(new Size(w, h));
  await win.setPosition(new Pos(Math.round(x), Math.round(y)));
}

/** Opens the installed workspace app (the desktop side finds its shortcut), else the website. */
const openWorkspace = () => { if (T?.core) void T.core.invoke("open_workspace"); else window.open(WORKSPACE_URL, "_blank"); };

// The window around each marker: the marker plus room for its 44px hit area and the tab's hover.
const REST_BOX: Record<RestKind, [number, number]> = { dot: [52, 52], tab: [32, 80], capsule: [64, 44] };
const WIDGET_PAD = 28;
const SPOT_KEY = "companion.spot";
type Spot = { side: "left" | "right"; y: number };
const readSpot = (): Spot => { try { const s = JSON.parse(localStorage.getItem(SPOT_KEY) ?? ""); if (s && (s.side === "left" || s.side === "right") && typeof s.y === "number") return s; } catch { /* first run */ } return { side: "right", y: 0.3 }; };

// ---- sign in once ----
function SignIn() {
  const [email, setEmail] = useState(""), [password, setPassword] = useState(""), [message, setMessage] = useState("");
  useEffect(() => { void (async () => { const a = await workArea(); await place(360, 420, a.x + (a.w - 360) / 2, a.y + (a.h - 420) / 2); await win?.show(); await win?.setFocus(); })(); }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return setMessage("This build has no workspace address.");
    setMessage("Signing in…");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setMessage(error ? error.message : "");
  };
  return (
    <form className="cp-signin" onSubmit={submit}>
      <div className="cp-drag" data-tauri-drag-region><span className="cp-mark grain-fill">AV</span><span data-tauri-drag-region>Focus companion</span></div>
      <h1>Sign in</h1>
      <p>Use your workspace account. The companion shows the Focus timer from your open workspace.</p>
      <label>Email<input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <label>Password<input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
      <button className="primary" type="submit">Sign in</button>
      <small role="status">{message}</small>
    </form>
  );
}

// ---- the marker and the widget ----
function Companion({ userId }: { userId: string }) {
  const [state, setState] = useState<SyncState | null>(null);
  const [heardAt, setHeardAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [open, setOpen] = useState(false);
  const [awake, setAwake] = useState(false);
  const chRef = useRef<ReturnType<typeof openChannel> | null>(null);
  const rest: RestKind = state?.prefs.rest ?? "dot";
  const opens = state?.prefs.opens ?? "orbit";

  // The live channel: ask for the state, then keep listening.
  useEffect(() => {
    if (!supabase) return;
    const ch = openChannel(supabase, userId);
    ch.on("broadcast", { event: "state" }, ({ payload }) => { setState(payload as SyncState); setHeardAt(Date.now()); });
    ch.subscribe((s) => { if (s === "SUBSCRIBED") void ch.send({ type: "broadcast", event: "hello", payload: {} }); });
    chRef.current = ch;
    const ask = window.setInterval(() => { void ch.send({ type: "broadcast", event: "hello", payload: {} }); }, 20_000);
    return () => { window.clearInterval(ask); void supabase?.removeChannel(ch); };
  }, [userId]);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);

  const offline = !state || now - heardAt > OFFLINE_AFTER_MS;
  const view = useMemo<FloatView>(() => {
    if (!state) return { phase: "focus", running: false, idle: true, p: 0, leftMs: 25 * 60_000, mins: 25, sound: false, mixName: "Silence", presetId: null, phaseWord: "Waiting for your workspace", done: 0, rounds: 4, offline: true };
    const running = state.status === "running" && !offline;
    const leftMs = state.status === "running" && state.endsAt !== null ? Math.max(0, state.endsAt - now) : state.remainingMs;
    const p = state.totalMs > 0 ? Math.min(1, Math.max(0, 1 - leftMs / state.totalMs)) : 0;
    const phaseWord = offline ? "Workspace closed" : state.status === "paused" ? "Paused" : state.status === "idle" ? `${PHASE_LABEL[state.phase]}, not started` : PHASE_LABEL[state.phase];
    return { phase: state.phase, running, idle: state.status === "idle", p, leftMs, mins: Math.ceil(leftMs / 60_000), sound: state.sound && !offline, mixName: offline ? "Silence" : state.sound ? state.mixName : "Silence", presetId: state.presetId, phaseWord, done: state.done, rounds: state.rounds, offline };
  }, [state, now, offline, heardAt]);

  const send = useCallback((c: SyncCommand) => { void chRef.current?.send({ type: "broadcast", event: "cmd", payload: c }); }, []);
  const actions = useMemo<FloatActions>(() => ({
    toggle: () => (offline ? openWorkspace() : send({ cmd: "toggle" })),
    skip: () => send({ cmd: "skip" }),
    sound: () => send({ cmd: "sound" }),
    mix: (presetId) => send({ cmd: "mix", presetId }),
  }), [send, offline]);

  // Rest at the edge of the screen; open next to it; come back to the same spot.
  const spot = useRef<Spot>(readSpot());
  const [side, setSide] = useState<Spot["side"]>(spot.current.side);
  const fade = useRef(0);
  const placeRest = useCallback(async (kind: RestKind) => {
    const a = await workArea(), [w, h] = REST_BOX[kind];
    const x = spot.current.side === "right" ? a.x + a.w - w : a.x;
    const y = a.y + Math.min(Math.max(spot.current.y * a.h, 0), a.h - h);
    await place(w, h, x, y);
    await win?.show();
  }, []);
  const placeOpen = useCallback(async () => {
    const a = await workArea(), size = OPEN[opens], w = Math.max(size.w, 260) + WIDGET_PAD, h = size.h + WIDGET_PAD + (offline ? 56 : 0);
    const x = spot.current.side === "right" ? a.x + a.w - w : a.x;
    const y = a.y + Math.min(Math.max(spot.current.y * a.h - h / 2 + 26, 0), a.h - h);
    await place(w, h, x, y);
    await win?.setFocus();
  }, [opens, offline]);
  useEffect(() => { void (open ? placeOpen() : placeRest(rest)); }, [open, rest, opens, placeOpen, placeRest]);

  // Drag the marker anywhere; on release it settles on the nearer side edge at that height.
  const dragging = useRef(false);
  useEffect(() => {
    if (!win) return;
    let t = 0;
    const off = win.onMoved(() => {
      if (!dragging.current) return;
      window.clearTimeout(t);
      t = window.setTimeout(async () => {
        dragging.current = false;
        const a = await workArea(), sf = await win.scaleFactor(), p = await win.outerPosition(), [w] = REST_BOX[rest];
        const x = p.x / sf, y = p.y / sf;
        spot.current = { side: x + w / 2 < a.x + a.w / 2 ? "left" : "right", y: (y - a.y) / a.h };
        localStorage.setItem(SPOT_KEY, JSON.stringify(spot.current));
        setSide(spot.current.side);
        await placeRest(rest);
      }, 250);
    });
    return () => { window.clearTimeout(t); void off.then((f) => f()); };
  }, [rest, placeRest]);
  const down = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => { if (e.button === 0) down.current = { x: e.screenX, y: e.screenY }; };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!down.current || !win) return;
    if (Math.hypot(e.screenX - down.current.x, e.screenY - down.current.y) > 4) { down.current = null; dragging.current = true; void win.startDragging(); }
  };
  const onPointerUp = () => { if (down.current) setOpen(true); down.current = null; };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { const off = T?.event?.listen("companion://sign-out", () => void supabase?.auth.signOut()); return () => { void off?.then((f) => f()); }; }, []);

  const title = `${view.phaseWord} · ${view.mins} min left · ${view.mixName}`;
  return (
    <ActionsContext.Provider value={actions}>
      {open ? (
        <div className="cp-open">
          <OpenWidget kind={opens} v={view} onCollapse={() => setOpen(false)} />
          {view.offline && <button type="button" className="cp-launch" onClick={openWorkspace}>Open your workspace to run the timer</button>}
        </div>
      ) : (
        <div className={`cp-rest cp-${rest}${awake ? " awake" : ""}${side === "left" ? " on-left" : ""}`}
          role="button" tabIndex={0} aria-label={`Focus companion: ${title}. Opens as ${OPEN[opens].name}`} title={title}
          onPointerEnter={() => { window.clearTimeout(fade.current); setAwake(true); }} onPointerLeave={() => { window.clearTimeout(fade.current); fade.current = window.setTimeout(() => setAwake(false), 3000); }}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(true); } }}>
          <span className="fw-hitbox" data-kind={rest}><RestFace kind={rest} v={view} /></span>
        </div>
      )}
    </ActionsContext.Provider>
  );
}

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    void supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  if (!ready) return null;
  if (!session) return <SignIn />;
  return <Companion userId={session.user.id} />;
}

ReactDOM.createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);
