import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SETTINGS, advancePomo, cleanSettings, freshState, nextPhase, pausePomo, remaining, skipPomo, startPomo, streak, todayStats,
} from "../src/extended/modules/focus/pomodoro.ts";
import { SOUNDS, cleanMix, sameMix, shuffleMix } from "../src/extended/modules/focus/sounds.ts";

const S = cleanSettings({ focusMin: 25, shortMin: 5, longMin: 15, rounds: 4, autoStartBreaks: true, autoStartFocus: false });
const MIN = 60_000;

test("start, pause and resume keep the time left", () => {
  let p = startPomo(freshState(S), 0);
  assert.equal(remaining(p, 10 * MIN), 15 * MIN);
  p = pausePomo(p, 10 * MIN);
  assert.equal(remaining(p, 99 * MIN), 15 * MIN);
  p = startPomo(p, 100 * MIN);
  assert.equal(p.endsAt, 115 * MIN);
});

test("focus ends into an auto-started short break, logged, then waits before focus", () => {
  const p = startPomo(freshState(S), 0);
  const a = advancePomo(p, S, 25 * MIN);
  assert.equal(a.state.phase, "short");
  assert.equal(a.state.status, "running");
  assert.equal(a.state.endsAt, 30 * MIN);
  assert.equal(a.state.log.length, 1);
  assert.equal(a.state.log[0].minutes, 25);
  const b = advancePomo(a.state, S, 31 * MIN);
  assert.equal(b.state.phase, "focus");
  assert.equal(b.state.status, "idle");
  assert.equal(b.ended.length, 1);
});

test("after the set number of sessions comes a long break, then the count restarts", () => {
  assert.equal(nextPhase("focus", 3, S), "short");
  assert.equal(nextPhase("focus", 4, S), "long");
  const all = cleanSettings({ ...S, autoStartFocus: true });
  const { state, ended } = advancePomo(startPomo(freshState(all), 0), all, (4 * 25 + 3 * 5) * MIN);
  assert.equal(ended.length, 7);
  assert.equal(state.phase, "long");
  assert.equal(state.log.length, 4);
  const after = advancePomo(state, all, (4 * 25 + 3 * 5 + 15) * MIN);
  assert.equal(after.state.phase, "focus");
  assert.equal(after.state.done, 0);
});

test("skipping early does not log the session; skipping late does", () => {
  const early = skipPomo(startPomo(freshState(S), 0), S, 5 * MIN);
  assert.equal(early.phase, "short");
  assert.equal(early.log.length, 0);
  const late = skipPomo(startPomo(freshState(S), 0), S, 20 * MIN);
  assert.equal(late.log.length, 1);
  assert.equal(late.log[0].minutes, 20);
});

test("today and streak", () => {
  const now = new Date(2026, 10, 29, 15).getTime();
  const day = 86_400_000;
  const log = [{ at: now - 2 * day, minutes: 25 }, { at: now - day, minutes: 25 }, { at: now - 3600_000, minutes: 25 }, { at: now - 60_000, minutes: 20 }];
  assert.deepEqual(todayStats(log, now), { sessions: 2, minutes: 45 });
  assert.equal(streak(log, now), 3);
  assert.equal(streak([], now), 0);
});

test("settings are clamped", () => {
  const s = cleanSettings({ focusMin: 0, rounds: 99, onBreak: "nonsense" as never });
  assert.equal(s.focusMin, 1);
  assert.equal(s.rounds, 12);
  assert.equal(s.onBreak, "lower");
  assert.equal(cleanSettings({}).focusMin, DEFAULT_SETTINGS.focusMin);
});

test("mixes keep known sounds only, and shuffle picks two to four", () => {
  assert.deepEqual(cleanMix({ "soft-rain": 2, nope: 0.5, "brown-noise": -1 }), { "soft-rain": 1, "brown-noise": 0 });
  for (let i = 0; i < 50; i++) {
    const m = shuffleMix();
    const ids = Object.keys(m);
    assert.ok(ids.length >= 2 && ids.length <= 4);
    assert.ok(ids.some((id) => SOUNDS.find((s) => s.id === id)?.file));
  }
  assert.ok(sameMix({ a: 0.5 }, { a: 0.501 }));
});

test("every built-in mix uses real sounds, has a mood, and ids are unique", async () => {
  const { BUILT_IN_PRESETS, SOUND_BY_ID, MOODS } = await import("../src/extended/modules/focus/sounds.ts");
  const ids = new Set<string>();
  for (const p of BUILT_IN_PRESETS) {
    assert.ok(!ids.has(p.id), p.id); ids.add(p.id);
    assert.ok(MOODS.some((m) => m.id === p.mood), p.id);
    for (const id of Object.keys(p.mix)) assert.ok(SOUND_BY_ID.has(id), `${p.id}: ${id}`);
  }
  assert.ok(BUILT_IN_PRESETS.length >= 24);
  for (const m of MOODS) assert.equal(BUILT_IN_PRESETS.filter((p) => p.mood === m.id).length, 6, m.id);
});
