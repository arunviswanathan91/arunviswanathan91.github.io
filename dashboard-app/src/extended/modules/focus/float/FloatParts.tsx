import { createContext, useContext, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from "react";
import { Coffee, CloudRain, Minimize2, Pause, Play, SkipForward, Volume2, VolumeX, Waves } from "lucide-react";
import { clock } from "../pomodoro.ts";
import { skip } from "../pomoStore.ts";
import { loadMix, mixerState, pause, play, unlockMixerAudio } from "../mixer.ts";
import { BUILT_IN_PRESETS } from "../sounds.ts";
import { startStopPomo } from "../focusActions.ts";
import type { FloatView, OpenKind, RestKind } from "./floatState.ts";

// ---------------------------------------------------------------------------------------------
// Resting markers. Phase is told by the ring's gaps (focus none, short break one, long break two),
// paused by a still, dimmed bead, sound by three ticks. The only colour is the grain bead.

const Eq = () => <span className="fw-eq" aria-hidden><i /><i /><i /></span>;
function Ring({ size, r }: { size: number; r: number }) {
  const c = size / 2;
  return (
    <svg className="fw-ring" viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle className="trk" cx={c} cy={c} r={r} pathLength={100} />
      <circle className="arc" cx={c} cy={c} r={r} pathLength={100} />
      <circle className="gap" cx={c} cy={c} r={r} pathLength={100} />
    </svg>
  );
}

export function markerState(v: FloatView) {
  return {
    "data-phase": v.phase,
    style: { "--p": v.p.toFixed(4) } as CSSProperties,
    className: `${v.running ? " is-running" : ""}${v.sound ? " sound-on" : ""}`,
  };
}

/** The marker as drawn; `still` turns off its motion (Settings previews, the States table). */
export function RestFace({ kind, v, still }: { kind: RestKind; v: FloatView; still?: boolean }) {
  const s = markerState(v);
  const cls = `fw-mk fw-mk-${kind}${s.className}${still ? " still" : ""}`;
  if (kind === "dot") return <span className={cls} data-phase={s["data-phase"]} style={s.style}><span className="fw-face"><Ring size={32} r={14.25} /><span className="fw-bead grain-fill" /><Eq /></span></span>;
  if (kind === "capsule") return <span className={cls} data-phase={s["data-phase"]} style={s.style}><span className="fw-face"><span className="fw-mini"><Ring size={16} r={7} /><span className="fw-bead grain-fill" /></span><span className="fw-mins">{v.mins}</span><Eq /></span></span>;
  return (
    <span className={cls} data-phase={s["data-phase"]} style={s.style}>
      <span className="fw-face">
        <span className="fw-tab-open"><span className="fw-mins">{v.mins}</span><Eq /></span>
        <span className="fw-tab-track"><span className="fw-tab-fill" /><span className="fw-bead grain-fill" /></span>
      </span>
    </span>
  );
}


/** In a preview (Settings) the widgets are pictures: their controls are drawn, not buttons. */
export const PreviewContext = createContext(false);
function Btn(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  const preview = useContext(PreviewContext);
  const className = `${props.className ?? ""} fw-btn`;
  if (!preview) return <button type="button" {...props} className={className} />;
  return <span className={className} style={props.style} aria-hidden>{props.children}</span>;
}

// ---------------------------------------------------------------------------------------------
// Widgets a click opens. All three run the real Pomodoro and the real Soundscapes mix.

/** Sound on or off: plays the current mix, or a focus mix when none is chosen yet. */
export function toggleSound() {
  unlockMixerAudio();
  const m = mixerState();
  if (m.playing) pause();
  else if (Object.keys(m.mix).length) play();
  else loadMix(BUILT_IN_PRESETS[0].mix, true);
}
/** What the widget's controls do. In the app they act on the Pomodoro and mixer here; the desktop
 *  companion swaps in actions that send the same requests to the app over its live channel. */
export interface FloatActions { toggle(): void; skip(): void; sound(): void; mix(presetId: string): void }
export const LOCAL_ACTIONS: FloatActions = {
  toggle: startStopPomo,
  skip,
  sound: toggleSound,
  mix: (id) => {
    const p = BUILT_IN_PRESETS.find((x) => x.id === id) ?? mixerState().presets.find((x) => x.id === id);
    if (!p) return;
    unlockMixerAudio();
    if (mixerState().playing && presetIdOf(mixerState().mix) === id) pause(); else loadMix(p.mix, true);
  },
};
export const ActionsContext = createContext<FloatActions>(LOCAL_ACTIONS);
const presetIdOf = (mix: Record<string, number>) => BUILT_IN_PRESETS.find((p) => JSON.stringify(Object.entries(p.mix).sort()) === JSON.stringify(Object.entries(mix).sort()))?.id ?? null;
const QUICK = ["p-monsoon", "p-deep", "p-cafe"].map((id) => BUILT_IN_PRESETS.find((p) => p.id === id)!);
const QUICK_ICON: Record<string, ReactNode> = { "p-monsoon": <CloudRain size={16} />, "p-deep": <Waves size={16} />, "p-cafe": <Coffee size={16} /> };

const PlayPause = ({ v }: { v: FloatView }) => (v.running ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />);
const verb = (v: FloatView) => (v.running ? "Pause" : v.idle ? "Start" : "Resume");
const Collapse = ({ onCollapse }: { onCollapse?: () => void }) =>
  onCollapse ? <Btn className="fw-collapse fw-press" onClick={onCollapse} aria-label="Back to the small marker"><Minimize2 size={16} /></Btn> : null;

export function WindowWidget({ v, onCollapse }: { v: FloatView; onCollapse?: () => void }) {
  const s = markerState(v);
  const act = useContext(ActionsContext);
  return (
    <div className={`fw-w fw-window${s.className}`} data-phase={s["data-phase"]} style={s.style} role="group" aria-label="Focus widget">
      <div className="fw-scene" aria-hidden /><div className="fw-shade" aria-hidden /><i className="fw-cloud" aria-hidden /><i className="fw-cloud c2" aria-hidden />
      <div className="fw-top"><span>{v.phaseWord}</span><span className="fw-dots" aria-label={`Session ${Math.min(v.done + 1, v.rounds)} of ${v.rounds}`}>{Array.from({ length: v.rounds }, (_, i) => <i key={i} className={i <= v.done ? "on" : ""} />)}</span><Collapse onCollapse={onCollapse} /></div>
      <div className="fw-time">{clock(v.leftMs)}</div>
      <div className="fw-prog"><i /></div>
      <div className="fw-row">
        <Btn className="fw-main fw-hit grain-fill fw-press" onClick={act.toggle}><PlayPause v={v} />{verb(v)}</Btn>
        <Btn className="fw-ghost fw-hit fw-press" onClick={act.skip} aria-label="Skip to the next phase"><SkipForward size={16} /></Btn>
        <Btn className="fw-mix fw-hit fw-press" onClick={act.sound} aria-pressed={v.sound} aria-label={v.sound ? `Pause sound, ${v.mixName}` : "Play sound"}><Eq /><span>{v.mixName}</span></Btn>
      </div>
    </div>
  );
}

export function OrbitWidget({ v, onCollapse }: { v: FloatView; onCollapse?: () => void }) {
  const s = markerState(v);
  const act = useContext(ActionsContext);
  return (
    <div className={`fw-w fw-orbit${s.className}`} data-phase={s["data-phase"]} style={s.style} role="group" aria-label="Focus widget">
      <Collapse onCollapse={onCollapse} />
      <Btn className="fw-dial fw-press" onClick={act.toggle} aria-label={`${verb(v)} the timer`}>
        <svg viewBox="0 0 176 176" aria-hidden><defs><linearGradient id="fw-orbit-grain" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--g-1)" /><stop offset=".5" stopColor="var(--g-2)" /><stop offset="1" stopColor="var(--g-3)" /></linearGradient></defs>
          <circle className="track" cx="88" cy="88" r="80" /><circle className="arc" cx="88" cy="88" r="80" pathLength={100} /></svg>
        <span className="fw-moon-arm" aria-hidden><span className="fw-moon grain-fill" /></span>
        <span className="fw-face-o"><span className="fw-time">{clock(v.leftMs)}</span><small>{v.phaseWord}</small></span>
      </Btn>
      <div className="fw-sounds">
        {QUICK.map((p) => {
          const on = v.sound && v.presetId === p.id;
          return <Btn key={p.id} className={`fw-press${on ? " grain-fill" : ""}`} aria-pressed={on} aria-label={p.label} title={p.label}
            onClick={() => act.mix(p.id)}>{QUICK_ICON[p.id]}</Btn>;
        })}
        <Btn className="fw-press" onClick={act.sound} aria-pressed={v.sound} aria-label={v.sound ? "Pause sound" : "Play sound"}>{v.sound ? <Volume2 size={16} /> : <VolumeX size={16} />}</Btn>
      </div>
    </div>
  );
}

export function RibbonWidget({ v, onCollapse }: { v: FloatView; onCollapse?: () => void }) {
  const s = markerState(v);
  const act = useContext(ActionsContext);
  return (
    <div className={`fw-w fw-ribbon${s.className}`} data-phase={s["data-phase"]} style={s.style} role="group" aria-label="Focus widget">
      <span className="fw-wash grain-fill" aria-hidden />
      <span className="fw-rdot grain-fill" aria-hidden />
      <span className="fw-phase">{v.phaseWord}</span>
      <span className="fw-time">{clock(v.leftMs)}</span>
      <span className="fw-rmix"><Eq /><span>{v.mixName}</span></span>
      <Btn className="fw-press" onClick={act.sound} aria-pressed={v.sound} aria-label={v.sound ? "Pause sound" : "Play sound"}>{v.sound ? <Volume2 size={16} /> : <VolumeX size={16} />}</Btn>
      <Btn className="fw-press" onClick={act.skip} aria-label="Skip to the next phase"><SkipForward size={16} /></Btn>
      <Btn className="fw-press grain-fill" onClick={act.toggle} aria-label={`${verb(v)} the timer`}><PlayPause v={v} /></Btn>
      <Collapse onCollapse={onCollapse} />
    </div>
  );
}

export function OpenWidget({ kind, v, onCollapse }: { kind: OpenKind; v: FloatView; onCollapse?: () => void }) {
  if (kind === "window") return <WindowWidget v={v} onCollapse={onCollapse} />;
  if (kind === "ribbon") return <RibbonWidget v={v} onCollapse={onCollapse} />;
  return <OrbitWidget v={v} onCollapse={onCollapse} />;
}
