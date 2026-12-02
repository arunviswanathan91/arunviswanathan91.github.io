import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { OPEN, REST, useFloatPrefs, useFloatView, type RestKind } from "./floatState.ts";
import { OpenWidget, RestFace } from "./FloatParts.tsx";
import "./float.css";

// The floating widget lives in the browser's always-on-top window (Document Picture-in-Picture,
// Chrome and Edge on a computer). It stays above every other app, can be dragged anywhere, and
// opens only from a click. React draws into it through a portal from the app, so it shares the
// app's Pomodoro and Soundscapes state; it closes when the app closes.

interface PipApi { requestWindow(o: { width: number; height: number }): Promise<Window> }
const pipApi = (): PipApi | null => (typeof window !== "undefined" && "documentPictureInPicture" in window ? (window as unknown as { documentPictureInPicture: PipApi }).documentPictureInPicture : null);
export const canFloat = () => pipApi() !== null;

/** Window size around each resting marker (the browser adds its thin strip above). */
const REST_WINDOW: Record<RestKind, [number, number]> = { dot: [72, 72], tab: [64, 100], capsule: [96, 64] };
const PAD = 24;

let current: { win: Window; root: HTMLElement } | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
const useFloatWindow = () => useSyncExternalStore(subscribe, () => current);
export const useIsFloating = () => useFloatWindow() !== null;

/** Open the floating widget. Must be called from a click; the browser refuses it otherwise. */
export async function openFloat(rest: RestKind): Promise<void> {
  if (current) { current.win.focus(); return; }
  const api = pipApi();
  if (!api) throw new Error("This browser cannot float a window.");
  const [width, height] = REST_WINDOW[rest];
  const win = await api.requestWindow({ width, height });
  const doc = win.document;
  // The app's own styles, so the widget is drawn with the same tokens, fonts and grain.
  for (const el of document.querySelectorAll('link[rel="stylesheet"], style')) doc.head.append(el.cloneNode(true));
  doc.title = "Focus";
  doc.body.className = "fw-body";
  const root = doc.createElement("div");
  root.className = "fw-root";
  doc.body.append(root);
  current = { win, root };
  win.addEventListener("pagehide", () => { current = null; emit(); });
  emit();
}
export function closeFloat() { current?.win.close(); }

/** Mounted once in the app: draws the marker or the widget into the floating window. */
export function FloatPortal() {
  const f = useFloatWindow();
  if (!f) return null;
  return createPortal(<FloatApp win={f.win} />, f.root);
}

function FloatApp({ win }: { win: Window }) {
  const prefs = useFloatPrefs();
  const v = useFloatView();
  const [open, setOpen] = useState(false);
  const markerRef = useRef<HTMLButtonElement>(null);

  // Follow the app's light or dark choice.
  useEffect(() => {
    const copy = () => {
      const t = document.documentElement.getAttribute("data-theme");
      if (t) win.document.documentElement.setAttribute("data-theme", t); else win.document.documentElement.removeAttribute("data-theme");
    };
    copy();
    const mo = new MutationObserver(copy);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, [win]);

  // The window grows to the widget and shrinks back to the marker.
  const fit = (w: number, h: number) => { try { win.resizeBy(w - win.innerWidth, h - win.innerHeight); } catch { /* the browser keeps its size */ } };
  useEffect(() => {
    if (open) fit(OPEN[prefs.opens].w + PAD, OPEN[prefs.opens].h + PAD);
    else { const [w, h] = REST_WINDOW[prefs.rest]; fit(w, h); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, prefs.opens, prefs.rest]);

  const collapse = () => { setOpen(false); requestAnimationFrame(() => markerRef.current?.focus()); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && open) collapse(); };
    win.document.addEventListener("keydown", onKey);
    return () => win.document.removeEventListener("keydown", onKey);
  });

  if (open) return <OpenWidget kind={prefs.opens} v={v} onCollapse={collapse} />;
  return (
    <button ref={markerRef} type="button" className="fw-hitbox" data-kind={prefs.rest} onClick={() => setOpen(true)}
      aria-label={`Focus widget: ${v.phaseWord}, ${v.mins} min left, ${v.mixName}. Opens as ${OPEN[prefs.opens].name}`} title={`${v.phaseWord} · ${v.mins} min left · ${v.mixName}`}>
      <RestFace kind={prefs.rest} v={v} />
    </button>
  );
}

export const restWindowSize = (k: RestKind) => REST_WINDOW[k];
export const restName = (k: RestKind) => REST[k].name;
