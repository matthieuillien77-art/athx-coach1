// Analyse des matchs de foot (Strava) : volume, intensité cardio, vitesse de pointe, charge.

import { fcMax } from "./run-profile";
import type { AppData, SessionLog } from "./types";

export const isFoot = (s: SessionLog) => !!s.strava && /soccer|football/i.test(s.strava.sport);

/** Charge d'un match : « Relative Effort » Strava, sinon minutes pondérées par la FC. */
export function footLoad(s: SessionLog, max: number): number {
  const st = s.strava!;
  if (st.effort) return st.effort;
  const min = st.movingTimeS / 60;
  const r = st.avgHr ? st.avgHr / max : 0.75;
  return Math.round(min * r * r * 1.4);
}

export interface FootStats {
  games: SessionLog[];          // du plus récent au plus ancien
  last: SessionLog;
  lastLoad: number;
  avgLoad: number;
  avgMin: number;
  avgKm: number | null;
  avgHrPct: number | null;      // FC moyenne en % de la FC max
  topSpeedKmh: number | null;
  lastTopKmh: number | null;
  loads: { date: string; load: number }[]; // 10 derniers, du plus ancien au plus récent
  perMonth: number;             // matchs par mois sur 6 mois
}

export function footStats(data: AppData, today: string): FootStats | null {
  const max = fcMax(data);
  const all = data.sessions.filter((s) => isFoot(s) && s.date <= today && s.strava!.movingTimeS >= 20 * 60)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.strava!.avgHr ? 1 : 0) - (a.strava!.avgHr ? 1 : 0));
  // un seul match par jour (doublons montre / saisie manuelle)
  const games = all.filter((g, i) => all.findIndex((x) => x.date === g.date) === i);
  if (!games.length) return null;
  const recent = games.slice(0, 8);
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const loads = games.map((g) => footLoad(g, max));
  const kms = recent.map((g) => g.strava!.distanceM / 1000).filter((k) => k >= 2);
  const hrs = recent.map((g) => g.strava!.avgHr).filter((h): h is number => !!h);
  // pointe : celle des matchs analysés (pics GPS filtrés), sinon le résumé Strava sans les valeurs aberrantes
  const analyzed = games.map((g) => g.strava!.match?.topKmh ?? 0).filter((v) => v > 0).map((v) => v / 3.6);
  const speeds = analyzed.length ? analyzed : games.map((g) => g.strava!.maxSpeed ?? 0).filter((v) => v > 0 && v <= 8);
  const sixMonths = new Date(Date.parse(today) - 182 * 864e5).toISOString().slice(0, 10);
  return {
    games,
    last: games[0],
    lastLoad: loads[0],
    avgLoad: Math.round(mean(loads.slice(1, 9)) ?? loads[0]),
    avgMin: Math.round(mean(recent.map((g) => g.strava!.movingTimeS / 60)) ?? 0),
    avgKm: mean(kms),
    avgHrPct: hrs.length ? Math.round((mean(hrs)! / max) * 100) : null,
    topSpeedKmh: speeds.length ? Math.round(Math.max(...speeds) * 3.6 * 10) / 10 : null,
    lastTopKmh: games[0].strava!.match?.topKmh ?? (games[0].strava!.maxSpeed ? Math.round(games[0].strava!.maxSpeed! * 3.6 * 10) / 10 : null),
    loads: games.slice(0, 10).map((g, i) => ({ date: g.date, load: loads[i] })).reverse(),
    perMonth: Math.round((games.filter((g) => g.date >= sixMonths).length / 6) * 10) / 10,
  };
}
