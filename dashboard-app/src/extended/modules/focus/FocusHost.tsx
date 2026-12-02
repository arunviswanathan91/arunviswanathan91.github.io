import { useEffect } from "react";
import { Headphones, Pause, Play } from "lucide-react";
import { href, useRoute } from "../../lib/route.ts";
import { useNow } from "../bench/timers/store.ts";
import { pause, play, setDuck, useMixer } from "./mixer.ts";
import { PHASE_LABEL, clock, remaining } from "./pomodoro.ts";
import { tickPomo, usePomodoro } from "./pomoStore.ts";
import { SOUND_BY_ID } from "./sounds.ts";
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
  if (!showPomo && !showSound) return null;
  const names = Object.keys(mixer.mix).map((id) => SOUND_BY_ID.get(id)?.title).filter(Boolean);
  return (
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
    </div>
  );
}
