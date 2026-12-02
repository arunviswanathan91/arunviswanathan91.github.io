import { useEffect } from "react";
import { Headphones, Pause, Play, PictureInPicture2 } from "lucide-react";
import { href, useRoute } from "../../lib/route.ts";
import { useNow } from "../bench/timers/store.ts";
import { pause, play, setDuck, useMixer } from "./mixer.ts";
import { PHASE_LABEL, clock, remaining } from "./pomodoro.ts";
import { tickPomo, usePomodoro } from "./pomoStore.ts";
import { SOUND_BY_ID } from "./sounds.ts";
import { FloatPortal, canFloat, openFloat, useIsFloating } from "./float/FloatWindow.tsx";
import { floatPrefs, mixLabel, presetIdOf, useFloatPrefs } from "./float/floatState.ts";
import { LOCAL_ACTIONS } from "./float/FloatParts.tsx";
import { useCompanionBridge } from "./float/companionSync.ts";
import { supabase } from "../../../lib/supabase";
import { useData } from "../../../lib/store";
import "./focus.css";

/**
 * Mounted once for the whole app: runs the Pomodoro clock, lowers the background sound on
 * breaks, and shows a small dock (time left, play/pause) on every other page.
 */
export function FocusHost() {
  const { pomo, settings } = usePomodoro();
  const mixer = useMixer();
  const route = useRoute();
  const running = pomo.status === "running";
  const now = useNow(running, 1000);
  const floating = useIsFloating();

  // The desktop companion (desktop-companion/) shows this timer and sound and sends its taps here.
  const { userId } = useData();
  const prefs = useFloatPrefs();
  const realtime = supabase && typeof (supabase as { channel?: unknown }).channel === "function" ? supabase : null;
  useCompanionBridge(realtime, userId, {
    phase: pomo.phase, status: pomo.status, endsAt: pomo.endsAt, remainingMs: pomo.remainingMs, totalMs: pomo.totalMs,
    done: pomo.done, rounds: settings.rounds, sound: mixer.playing && Object.keys(mixer.mix).length > 0,
    mixName: mixLabel(mixer), presetId: presetIdOf(mixer), prefs,
  }, LOCAL_ACTIONS);

  useEffect(() => {
    if (!running) return;
    tickPomo();
    const id = window.setInterval(tickPomo, 1000);
    const wake = () => tickPomo();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", wake); window.removeEventListener("focus", wake); };
  }, [running]);
  useEffect(() => {
    if (!running || pomo.endsAt === null) return;
    const id = window.setTimeout(tickPomo, Math.max(0, pomo.endsAt - Date.now()) + 20);
    return () => window.clearTimeout(id);
  }, [running, pomo.endsAt]);

  // On a break the background drops (or stops), and comes back with the next focus block.
  const onBreak = pomo.phase !== "focus" && pomo.status !== "idle";
  const duck = onBreak && settings.ambience !== "none" ? (settings.onBreak === "mute" ? 0 : settings.onBreak === "lower" ? 0.3 : 1) : 1;
  useEffect(() => { setDuck(duck); }, [duck]);

  const here = route.path[0];
  const showPomo = pomo.status !== "idle" && here !== "focus" && here !== "sounds";
  const mixCount = Object.keys(mixer.mix).length;
  const showSound = mixCount > 0 && (mixer.playing || mixer.resumable || pomo.status !== "idle") && here !== "sounds" && here !== "focus";
  if (!showPomo && !showSound) return <FloatPortal />;
  const names = Object.keys(mixer.mix).map((id) => SOUND_BY_ID.get(id)?.title).filter(Boolean);
  return (
    <>
    <FloatPortal />
    <div className="fx-dock" role="region" aria-label="Focus and sound">
      {showPomo && (
        <a className="fx-dock-pomo" href={href("focus")} data-phase={pomo.phase} aria-label={`${PHASE_LABEL[pomo.phase]}: ${clock(remaining(pomo, now))} left. Open Focus`}>
          <span className="fx-dock-dot" data-paused={pomo.status === "paused" || undefined} aria-hidden />
          <span className="fx-dock-label">{PHASE_LABEL[pomo.phase]}</span>
          <strong>{clock(remaining(pomo, now))}</strong>
        </a>
      )}
      {showSound && (
        <span className="fx-dock-sound">
          <a href={href("sounds")} className="fx-dock-mix" title={names.join(" · ")}><Headphones size={15} aria-hidden /><span>{names[0]}{names.length > 1 ? ` +${names.length - 1}` : ""}</span></a>
          <button type="button" onClick={() => (mixer.playing ? pause() : play())} aria-label={mixer.playing ? "Pause sound" : "Play sound"}>
            {mixer.playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
        </span>
      )}
      {canFloat() && !floating && (
        <span className="fx-dock-sound">
          <button type="button" onClick={() => void openFloat(floatPrefs().rest).catch(() => {})} aria-label="Float the focus widget over other apps" title="Float over other apps"><PictureInPicture2 size={16} /></button>
        </span>
      )}
    </div>
    </>
  );
}
