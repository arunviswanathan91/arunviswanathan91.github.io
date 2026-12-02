import { useState } from "react";
import { PictureInPicture2 } from "lucide-react";
import { OpenWidget, PreviewContext, RestFace } from "./FloatParts.tsx";
import { OPEN, REST, SCREEN, coverage, setFloatPrefs, stillView, useFloatPrefs, useFloatView, type OpenKind, type RestKind } from "./floatState.ts";
import { canFloat, closeFloat, openFloat, useIsFloating } from "./FloatWindow.tsx";
import "./float.css";

const RESTS = Object.keys(REST) as RestKind[];
const OPENS = Object.keys(OPEN) as OpenKind[];
const STATES = [
  { label: "Focus", v: stillView("focus") },
  { label: "Short break", v: stillView("short", { p: 0.35, mins: 3 }) },
  { label: "Long break", v: stillView("long", { p: 0.6, mins: 6 }) },
  { label: "Paused", v: stillView("focus", { running: false }) },
  { label: "Silence", v: stillView("focus", { sound: false }) },
];
const pct = (v: number) => v.toFixed(2) + "%";

/** Settings → Focus widget: pick the resting marker and the widget a click opens. */
export function FloatSettingsPanel() {
  const prefs = useFloatPrefs();
  const live = useFloatView();
  const floating = useIsFloating();
  const [error, setError] = useState("");
  const supported = canFloat();
  const float = async () => {
    setError("");
    try { await openFloat(prefs.rest); } catch { setError("Couldn't open the floating window. Try again from a click."); }
  };

  return (
    <section className="panel fw-set" aria-labelledby="fw-set-h">
      <header className="panel-head">
        <h2 id="fw-set-h">Focus widget</h2>
        {supported
          ? floating
            ? <button type="button" className="secondary" onClick={closeFloat}>Close the widget</button>
            : <button type="button" className="primary" onClick={() => void float()}><PictureInPicture2 aria-hidden />Float now</button>
          : <button type="button" className="secondary" disabled>Needs Chrome or Edge</button>}
      </header>
      <p className="muted-note">A small marker floats above your other apps while you work. Click it to open the full widget; it shows the Focus timer and your Soundscapes mix.</p>

      <h3 className="fw-set-label" id="fw-rest-h">At rest</h3>
      <div className="fw-choices" role="radiogroup" aria-labelledby="fw-rest-h">
        {RESTS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={prefs.rest === k} className="fw-choice" onClick={() => setFloatPrefs({ rest: k })}>
            <span className="fw-desk" data-kind={k} aria-hidden><RestFace kind={k} v={live} /></span>
            <span className="fw-choice-name">{REST[k].name}{prefs.rest === k && <span className="fw-pick grain-fill">In use</span>}</span>
            <span className="fw-choice-meta">{REST[k].w} × {REST[k].h} px · {pct(coverage(k))} of a {SCREEN.w} × {SCREEN.h} screen</span>
          </button>
        ))}
      </div>

      <h3 className="fw-set-label" id="fw-open-h">Opens as</h3>
      <div className="fw-choices" role="radiogroup" aria-labelledby="fw-open-h">
        {OPENS.map((k) => {
          const scale = Math.min(0.6, 260 / OPEN[k].w, 120 / OPEN[k].h);
          return (
            <button key={k} type="button" role="radio" aria-checked={prefs.opens === k} className="fw-choice" onClick={() => setFloatPrefs({ opens: k })}>
              <span className="fw-desk widget" aria-hidden><span className="fw-scale" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}><PreviewContext.Provider value={true}><OpenWidget kind={k} v={live} /></PreviewContext.Provider></span></span>
              <span className="fw-choice-name">{OPEN[k].name}{prefs.opens === k && <span className="fw-pick grain-fill">Opens on click</span>}</span>
              <span className="fw-choice-meta">{OPEN[k].blurb} · {OPEN[k].w} × {OPEN[k].h} px</span>
            </button>
          );
        })}
      </div>

      <h3 className="fw-set-label">States</h3>
      <table className="fw-states">
        <thead><tr><th scope="col">Marker</th>{STATES.map((s) => <th key={s.label} scope="col">{s.label}</th>)}</tr></thead>
        <tbody>
          {RESTS.map((k) => (
            <tr key={k}>
              <th scope="row">{REST[k].name}</th>
              {STATES.map((s) => <td key={s.label}><span className="lbl">{s.label}</span><span role="img" aria-label={`${REST[k].name}, ${s.label}`}><RestFace kind={k} v={s.v} still /></span></td>)}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="fw-set-foot">
        <small className="muted-note">Works in Chrome or Edge on a computer, best from the installed app. The floating window keeps a thin browser strip, and closes when the app closes.</small>
        {error && <p className="data-notice" role="alert">{error}</p>}
      </div>
    </section>
  );
}
