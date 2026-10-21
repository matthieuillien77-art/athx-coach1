import { addDays } from "./dates";
import type { AppData, SessionLog } from "./types";

/** Distances suivies pour les records et les prédictions (mètres). */
export const RACE_DISTANCES = [5000, 10000, 15000, 20000, 25000, 30000];

const ROAD = new Set(["Run", "VirtualRun"]);
const ANY_RUN = new Set(["Run", "VirtualRun", "TrailRun"]);

export interface BestEffort {
  distance: number;
  timeS: number;   // temps ramené à la distance, à l'allure moyenne de la sortie
  session: SessionLog;
  trail: boolean;
}

/**
 * Meilleure perf par distance : sorties entre 98 % et 125 % de la distance, temps ramené
 * à la distance à l'allure moyenne (Strava ne donne pas les « meilleurs efforts » dans le résumé).
 */
export function bestEfforts(data: AppData): BestEffort[] {
  const out: BestEffort[] = [];
  for (const D of RACE_DISTANCES) {
    let best: BestEffort | null = null;
    for (const s of data.sessions) {
      const st = s.strava;
      if (!st || !ANY_RUN.has(st.sport) || st.movingTimeS <= 0) continue;
      if (st.distanceM < D * 0.98 || st.distanceM > D * 1.25) continue;
      const t = st.movingTimeS * (D / st.distanceM);
      const trail = st.sport === "TrailRun";
      // une sortie route bat toujours un trail ; entre deux du même type, le plus rapide
      if (!best || (best.trail && !trail) || (best.trail === trail && t < best.timeS)) best = { distance: D, timeS: t, session: s, trail };
    }
    if (best) out.push(best);
  }
  return out;
}

export interface Prediction {
  distance: number;
  timeS: number;
  /** les courses qui ont servi au calcul (les 2 meilleures projections) */
  from: { date: string; title: string; distanceM: number; timeS: number; est: number }[];
}

/**
 * Perfs théoriques avec ta forme actuelle : formule de Riegel (T2 = T1 × (D2/D1)^1,06)
 * appliquée à tes courses route des 90 derniers jours (≥ 3 km) et à ton test 3 km,
 * moyenne des deux meilleures prédictions. Au-delà du semi, exposant 1,08 (endurance moins entraînée).
 */
export function racePredictions(data: AppData, today: string): { preds: Prediction[]; basedOn: number } | null {
  const from = addDays(today, -90);
  const refs: { d: number; t: number; date: string; title: string }[] = [];
  for (const s of data.sessions) {
    const st = s.strava;
    if (!st || !ROAD.has(st.sport) || s.date < from || s.date > today) continue;
    if (st.distanceM < 3000 || st.movingTimeS <= 0) continue;
    refs.push({ d: st.distanceM, t: st.movingTimeS, date: s.date, title: s.title });
  }
  for (const t of data.tests) {
    if (t.testId === "run_3k" && t.date >= from && t.date <= today) refs.push({ d: 3000, t: t.value, date: t.date, title: "Test 3 km" });
  }
  if (!refs.length) return null;
  const preds = RACE_DISTANCES.map((D) => {
    const k = D > 21100 ? 1.08 : 1.06;
    const all = refs.map((r) => ({ ...r, est: r.t * Math.pow(D / r.d, k) })).sort((a, b) => a.est - b.est);
    const top = all.slice(0, 2);
    return {
      distance: D,
      timeS: top.reduce((a, b) => a + b.est, 0) / top.length,
      from: top.map((r) => ({ date: r.date, title: r.title, distanceM: r.d, timeS: r.t, est: r.est })),
    };
  });
  return { preds, basedOn: refs.length };
}

export function fmtDuration(s: number): string {
  const t = Math.round(s);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  const mm = String(m).padStart(2, "0"), ss = String(sec).padStart(2, "0");
  return h ? `${h} h ${mm}` : `${m}:${ss}`;
}

export const fmtPaceKm = (timeS: number, distM: number) => {
  const p = Math.round(timeS / (distM / 1000));
  return `${Math.floor(p / 60)}:${String(p % 60).padStart(2, "0")}/km`;
};
