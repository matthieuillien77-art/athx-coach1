// Profil course et cardio construit à partir de l'historique Strava (et des tests).
// Sert à donner des allures et des fréquences cardiaques cibles dans le programme.

import { addDays, diffDays, mondayOf } from "./dates";
import type { AppData, SessionLog } from "./types";

const RUN = new Set(["Run", "VirtualRun", "TrailRun"]);
const FLAT_RUN = new Set(["Run", "VirtualRun"]);

export const isRun = (s: SessionLog) => !!s.strava && RUN.has(s.strava.sport);

/** FC max : réglage manuel, sinon la plus haute FC vue sur Strava, sinon 190. */
export function fcMax(data: AppData): number {
  if (data.settings.fcMax) return data.settings.fcMax;
  const m = Math.max(0, ...data.sessions.map((s) => s.strava?.maxHr ?? 0));
  return m >= 160 ? m : 190;
}

export function fmtPace(secPerKm: number): string {
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  return s === 60 ? `${m + 1}:00` : `${m}:${String(s).padStart(2, "0")}`;
}

export function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

const median = (xs: number[]) => {
  if (!xs.length) return undefined;
  const a = [...xs].sort((x, y) => x - y);
  return a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2;
};

export interface Paces {
  /** Temps estimé sur 3 km, en secondes */
  t3k: number;
  source: string;
  p3k: number; // s/km
  vo2: number;
  seuil: number;
  easyLo: number;
  easyHi: number;
}

/** Temps sur 3 km : test récent en priorité, sinon meilleure course récente ramenée à 3 km (Riegel). */
export function runPaces(data: AppData, today: string): Paces | null {
  let t3k: number | undefined;
  let source = "";
  const test = data.tests
    .filter((t) => t.testId === "run_3k" && t.date >= addDays(today, -120) && t.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (test) {
    t3k = test.value;
    source = `ton test 3 km du ${test.date.split("-").reverse().slice(0, 2).join("/")}`;
  } else {
    const from = addDays(today, -120);
    let best: { t: number; s: SessionLog } | null = null;
    for (const s of data.sessions) {
      const st = s.strava;
      if (!st || !FLAT_RUN.has(st.sport) || s.date < from || s.date > today) continue;
      if (st.distanceM < 2500 || st.distanceM > 21100 || st.movingTimeS <= 0) continue;
      const t = st.movingTimeS * Math.pow(3000 / st.distanceM, 1.06);
      if (!best || t < best.t) best = { t, s };
    }
    if (best) {
      t3k = best.t;
      const km = (best.s.strava!.distanceM / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 });
      source = `ta meilleure course récente (${km} km le ${best.s.date.split("-").reverse().slice(0, 2).join("/")})`;
    }
  }
  if (!t3k) return null;
  const p3k = t3k / 3;

  // Allure facile : médiane de tes courses à FC basse (60-75 % FC max) sur 90 jours
  const max = fcMax(data);
  const easyPaces = data.sessions
    .filter((s) => s.strava && FLAT_RUN.has(s.strava.sport) && s.date >= addDays(today, -90) && s.strava.avgHr && s.strava.avgSpeed)
    .filter((s) => s.strava!.avgHr! / max >= 0.6 && s.strava!.avgHr! / max <= 0.75)
    .map((s) => 1000 / s.strava!.avgSpeed!);
  const easy = median(easyPaces) ?? p3k * 1.33;
  return {
    t3k, source, p3k,
    vo2: p3k * 0.99,
    seuil: p3k * 1.08,
    easyLo: Math.min(easy - 10, p3k * 1.4),
    easyHi: Math.max(easy + 15, p3k * 1.25),
  };
}

export function hrZonesBpm(data: AppData) {
  const max = fcMax(data);
  const r = (x: number) => Math.round(x * max);
  return {
    max,
    z2: [r(0.6), r(0.7)] as const,
    z3: [r(0.7), r(0.8)] as const,
    z4: [r(0.8), r(0.9)] as const,
    z5: [r(0.9), max] as const,
  };
}

export interface RunWeek { monday: string; km: number; runs: number; footKm: number; matches: number; }

export function runWeeks(data: AppData, today: string, weeks = 12): RunWeek[] {
  const start = addDays(mondayOf(today), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, i) => {
    const monday = addDays(start, i * 7);
    const sunday = addDays(monday, 6);
    const inWeek = (s: SessionLog) => s.date >= monday && s.date <= sunday;
    const list = data.sessions.filter((s) => isRun(s) && inWeek(s));
    // foot : une seule activité par jour (doublons éventuels montre/téléphone)
    const foot = new Map<string, number>();
    for (const s of data.sessions) {
      if (s.strava && /soccer|football/i.test(s.strava.sport) && inWeek(s)) foot.set(s.date, Math.max(foot.get(s.date) ?? 0, s.strava.distanceM));
    }
    const footM = [...foot.values()].reduce((t, m) => t + m, 0);
    return {
      monday,
      runs: list.length,
      km: Math.round(list.reduce((t, s) => t + (s.strava?.distanceM ?? 0), 0) / 100) / 10,
      footKm: Math.round(footM / 100) / 10,
      matches: [...foot.values()].filter((m) => m > 0).length,
    };
  });
}

/**
 * Efficacité cardio : mètres parcourus par battement de cœur sur tes courses faciles, mois par mois.
 * Si ce chiffre monte, ton moteur aérobie progresse (plus vite pour le même cardio).
 */
export function aerobicEfficiency(data: AppData, today: string, months = 12) {
  const out: { month: string; value: number; n: number }[] = [];
  const max = fcMax(data);
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - i, 1);
    const month = d.toISOString().slice(0, 7);
    const vals = data.sessions
      .filter((s) => s.strava && FLAT_RUN.has(s.strava.sport) && s.date.startsWith(month) && s.strava.avgHr && s.strava.avgSpeed)
      .filter((s) => s.strava!.avgHr! / max <= 0.82 && s.strava!.distanceM >= 3000)
      .map((s) => (s.strava!.avgSpeed! * 60) / s.strava!.avgHr!);
    const m = median(vals);
    if (m) out.push({ month, value: Math.round(m * 100) / 100, n: vals.length });
  }
  return out;
}

export function runSummary(data: AppData, today: string) {
  const runs = data.sessions.filter(isRun);
  const last4 = runs.filter((s) => s.date >= addDays(today, -28) && s.date <= today);
  const longest4 = Math.max(0, ...last4.map((s) => s.strava?.distanceM ?? 0));
  const first = runs.map((s) => s.date).sort()[0];
  return {
    total: runs.length,
    since: first,
    totalKm: Math.round(runs.reduce((t, s) => t + (s.strava?.distanceM ?? 0), 0) / 1000),
    km4: Math.round(last4.reduce((t, s) => t + (s.strava?.distanceM ?? 0), 0) / 100) / 10 / 4,
    longest4Km: Math.round(longest4 / 100) / 10,
    daysSinceRun: runs.length ? diffDays(runs.map((s) => s.date).sort().pop()!, today) : null,
  };
}
