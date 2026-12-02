// The Start / Pause tap, shared by the Focus page, its full-screen view and the floating widget:
// it starts the background sound the Pomodoro is set to play, then starts or pauses the timer.
import { loadMix, mixerState, play, unlockMixerAudio } from "./mixer.ts";
import { togglePomo, type PomoSettings } from "./pomodoro.ts";
import { changePomo } from "./pomoStore.ts";
import { BUILT_IN_PRESETS, sameMix } from "./sounds.ts";

/** Start the background the Pomodoro is set to play. Called from the Start tap. */
export function startAmbience(s: PomoSettings) {
  if (s.ambience === "none") return;
  const m = mixerState();
  if (s.ambience === "current") { if (!m.playing) play(); return; }
  const preset = [...BUILT_IN_PRESETS, ...m.presets].find((p) => p.id === s.ambience);
  if (!preset) return;
  if (!sameMix(m.mix, preset.mix)) loadMix(preset.mix, true);
  else if (!m.playing) play();
}

export function startStopPomo() {
  unlockMixerAudio();
  changePomo((p, s, now) => {
    if (p.status !== "running" && p.phase === "focus") startAmbience(s);
    return togglePomo(p, now);
  });
}
