"use client";

// Séance en cours (mode focus) gardée sur le téléphone : si tu quittes l'app (Spotify, message, écran verrouillé)
// et que l'iPhone la recharge, tu retrouves l'exercice où tu étais et le repos qui continue de tourner.

const KEY = "sthenos-live";
const MAX_AGE = 4 * 3600_000; // au-delà, la séance est considérée abandonnée

export interface Live {
  date: string;
  idx: number;
  restEnd: number | null;
  restLen: number;
  setsDone: Record<string, number>;
  at: number; // dernière action
}

export function loadLive(date?: string): Live | null {
  try {
    const l = JSON.parse(localStorage.getItem(KEY) ?? "null") as Live | null;
    if (!l || Date.now() - l.at > MAX_AGE) return null;
    if (date && l.date !== date) return null;
    return l;
  } catch { return null; }
}

export function saveLive(l: Omit<Live, "at">) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...l, at: Date.now() })); } catch { /* ignore */ }
}

export function clearLive() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
