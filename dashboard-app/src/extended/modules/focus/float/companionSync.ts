// The link between the web app and the desktop companion (desktop-companion/, a tiny frameless
// window that floats at the screen edge). The web app keeps the Pomodoro and plays the sound; it
// sends their state over a Supabase Realtime broadcast channel tied to the signed-in account. The
// companion draws the marker and widget from that state and sends back the taps (start, pause,
// skip, sound, a mix), which the web app applies exactly as if they were made here.
import { useEffect, useRef } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { Phase, PomoStatus } from "../pomodoro.ts";
import type { FloatActions } from "./FloatParts.tsx";
import type { FloatPrefs } from "./floatState.ts";

export interface SyncState {
  phase: Phase;
  status: PomoStatus;
  endsAt: number | null;
  remainingMs: number;
  totalMs: number;
  done: number;
  rounds: number;
  sound: boolean;
  mixName: string;
  presetId: string | null;
  prefs: FloatPrefs;
  /** When the web app sent it. */
  at: number;
}
export type SyncCommand = { cmd: "toggle" | "skip" | "sound" } | { cmd: "mix"; presetId: string };

/** The web app re-sends its state this often, so the companion can tell when it has gone. */
export const HEARTBEAT_MS = 15_000;
export const OFFLINE_AFTER_MS = 40_000;

export const channelName = (userId: string) => `focus-companion:${userId}`;
export function openChannel(supabase: SupabaseClient, userId: string): RealtimeChannel {
  return supabase.channel(channelName(userId), { config: { broadcast: { self: false, ack: false } } });
}

/** The web app's side: answers the companion with the live state and applies its taps.
 *  Only one open tab does this (a Web Lock), so a tap is never applied twice. */
export function useCompanionBridge(supabase: SupabaseClient | null, userId: string | null, state: Omit<SyncState, "at">, actions: FloatActions) {
  const stateRef = useRef(state);
  stateRef.current = state;
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const channelRef = useRef<RealtimeChannel | null>(null);
  const send = () => { void channelRef.current?.send?.({ type: "broadcast", event: "state", payload: { ...stateRef.current, at: Date.now() } satisfies SyncState }); };

  useEffect(() => {
    if (!supabase || !userId) return;
    let release: (() => void) | null = null;
    let stopped = false;
    let beat = 0;
    const start = () => {
      const ch = openChannel(supabase, userId);
      ch.on("broadcast", { event: "hello" }, send);
      ch.on("broadcast", { event: "cmd" }, ({ payload }) => {
        const c = payload as SyncCommand;
        const a = actionsRef.current;
        if (c.cmd === "toggle") a.toggle(); else if (c.cmd === "skip") a.skip(); else if (c.cmd === "sound") a.sound(); else if (c.cmd === "mix") a.mix(c.presetId);
      });
      ch.subscribe((status) => { if (status === "SUBSCRIBED") send(); });
      channelRef.current = ch;
      beat = window.setInterval(send, HEARTBEAT_MS);
    };
    const stop = () => { window.clearInterval(beat); if (channelRef.current) { try { void supabase.removeChannel?.(channelRef.current); } catch { /* already gone */ } } channelRef.current = null; };
    if (navigator.locks) {
      void navigator.locks.request("focus-companion-bridge", () => new Promise<void>((resolve) => {
        if (stopped) return resolve();
        start();
        release = () => { stop(); resolve(); };
      }));
    } else start();
    return () => { stopped = true; if (release) release(); else stop(); };
  }, [supabase, userId]);

  // Send whenever something the companion shows changes (the countdown it works out itself).
  const key = JSON.stringify(state);
  useEffect(() => { send(); }, [key]);
}
