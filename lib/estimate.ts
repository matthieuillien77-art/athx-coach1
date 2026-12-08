import { diffDays } from "./dates";
import type { LiftPerf, MaxKey } from "./types";

/**
 * Max théorique (1RM) à partir des séries saisies, avec plusieurs formules.
 *
 * Pour chaque série :
 *  - si le RPE est connu : table RPE (Tuchscherer / RTS), la plus fiable pour des séries lourdes ;
 *  - sinon : moyenne d'Epley, Brzycki et Lombardi (on suppose 1 rep en réserve).
 * Puis on pondère les séries : récentes (demi-vie 6 semaines), peu de reps (≤ 5 = très fiable),
 * RPE connu. On ne garde que les séances « sérieuses » (≥ 90 % de la meilleure estimation),
 * pour qu'une séance légère ne fasse pas baisser le max.
 *
 * Plancher (08/12) : une charge vraiment soulevée prouve un 1RM minimum. 210 kg × 1 au soulevé de terre,
 * c'est un 1RM d'au moins 210 kg, quel que soit le RPE noté : la moyenne ne peut plus descendre en dessous.
 */

// % du 1RM selon reps (1 à 10) et RPE (6 à 10) — table RTS
const RPE_TABLE: Record<number, number[]> = {
  10: [100, 95.5, 92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9],
  9.5: [97.8, 93.9, 90.7, 87.8, 85.0, 82.4, 79.9, 77.4, 75.1, 72.3],
  9: [95.5, 92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9, 70.7],
  8.5: [93.9, 90.7, 87.8, 85.0, 82.4, 79.9, 77.4, 75.1, 72.3, 69.4],
  8: [92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9, 70.7, 68.0],
  7.5: [90.7, 87.8, 85.0, 82.4, 79.9, 77.4, 75.1, 72.3, 69.4, 66.7],
  7: [89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9, 70.7, 68.0, 65.3],
  6.5: [87.8, 85.0, 82.4, 79.9, 77.4, 75.1, 72.3, 69.4, 66.7, 64.0],
  6: [86.3, 83.7, 81.1, 78.6, 76.2, 73.9, 70.7, 68.0, 65.3, 62.6],
};

const epley = (w: number, r: number) => (r <= 1 ? w : w * (1 + r / 30));
const brzycki = (w: number, r: number) => (r <= 1 ? w : (w * 36) / (37 - Math.min(r, 36)));
const lombardi = (w: number, r: number) => w * Math.pow(r, 0.1);

export interface SetEstimate {
  perf: LiftPerf;
  e1rm: number;
  low: number;
  high: number;
  method: "rpe" | "formules";
  weight: number;
}

export function estimateSet(p: LiftPerf, today: string): SetEstimate {
  let e1rm: number, low: number, high: number, method: SetEstimate["method"];
  const reps = Math.max(1, p.reps);
  if (p.rpe && p.rpe >= 6 && reps <= 10) {
    // sous RPE 7, l'écart au max se devine mal : on compte 7 (prudent, et jamais moins qu'un RPE plus dur)
    const r = Math.max(7, Math.round(p.rpe * 2) / 2);
    const pct = RPE_TABLE[Math.min(10, Math.max(6, r))][reps - 1];
    e1rm = (p.load * 100) / pct;
    low = e1rm * 0.975;
    high = e1rm * 1.025;
    method = "rpe";
  } else {
    // sans RPE : 1 rep en réserve supposée
    const eff = reps + (p.rpe ? Math.max(0, 10 - p.rpe) : 1);
    const vals = [epley(p.load, eff), brzycki(p.load, eff), lombardi(p.load, eff)];
    e1rm = vals.reduce((a, b) => a + b, 0) / vals.length;
    low = Math.min(...vals);
    high = Math.max(...vals);
    method = "formules";
  }
  const ageW = Math.pow(0.5, Math.max(0, diffDays(p.date, today)) / 42);
  const repW = reps <= 3 ? 1 : reps <= 5 ? 0.9 : reps <= 8 ? 0.65 : reps <= 12 ? 0.35 : 0.12;
  const rpeW = p.rpe ? 1 : 0.75;
  return { perf: p, e1rm, low, high, method, weight: ageW * repW * rpeW };
}

/**
 * Ce qu'une série prouve à coup sûr : même faite à l'échec (RPE 10), elle vaut au moins ce 1RM.
 * Au-delà de 5 reps la table devient approximative : ces séries ne servent pas de plancher.
 */
export function provenSet(load: number, reps: number): number {
  return reps <= 1 ? load : (load * 100) / RPE_TABLE[10][Math.min(reps, 10) - 1];
}

/** Plus haut 1RM prouvé par une série de 1 à 5 reps sur les 12 dernières semaines (0 s'il n'y en a pas). */
export function provenMax(perfs: LiftPerf[], key: MaxKey, today: string, days = 84): number {
  let best = 0;
  for (const p of perfs) {
    if (p.key !== key || !(p.load > 0) || !(p.reps >= 1) || p.reps > 5 || p.date > today || diffDays(p.date, today) > days) continue;
    best = Math.max(best, provenSet(p.load, p.reps));
  }
  return Math.floor(best * 2) / 2;
}

export interface MaxEstimate {
  value: number;      // max théorique arrondi à 0,5 kg
  low: number;
  high: number;
  confidence: "faible" | "moyenne" | "bonne";
  basedOn: number;    // nombre de séries retenues
  best?: SetEstimate; // série la plus parlante
}

const r05 = (x: number) => Math.round(x * 2) / 2;

export function estimateMax(perfs: LiftPerf[], key: MaxKey, today: string): MaxEstimate | null {
  const sets = perfs
    // au-delà de 12 reps, les formules ne veulent plus rien dire (séries de metcon, endurance)
    .filter((p) => p.key === key && p.load > 0 && p.reps > 0 && p.reps <= 12 && p.date <= today && diffDays(p.date, today) <= 180)
    .map((p) => estimateSet(p, today));
  if (!sets.length) return null;
  const top = Math.max(...sets.map((s) => s.e1rm));
  const kept = sets.filter((s) => s.e1rm >= top * 0.9 && s.weight > 0);
  const wsum = kept.reduce((t, s) => t + s.weight, 0) || 1;
  const value = kept.reduce((t, s) => t + s.e1rm * s.weight, 0) / wsum;
  const low = kept.reduce((t, s) => t + s.low * s.weight, 0) / wsum;
  const high = kept.reduce((t, s) => t + s.high * s.weight, 0) / wsum;
  const best = [...kept].sort((a, b) => b.weight - a.weight)[0];
  const floor = provenMax(perfs, key, today);
  const strong = kept.filter((s) => s.perf.reps <= 5 && diffDays(s.perf.date, today) <= 42).length;
  const confidence = strong >= 3 ? "bonne" : strong >= 1 || kept.length >= 3 ? "moyenne" : "faible";
  const v = Math.max(r05(value), floor);
  return { value: v, low: Math.max(r05(low), floor), high: Math.max(r05(high), v), confidence, basedOn: kept.length, best };
}

/** Charge à prendre pour n reps à un RPE visé, d'après un 1RM estimé (table RPE ; au-delà de 10 reps, Epley). */
export function loadForTarget(e1rm: number, reps: number, rpe: number): number {
  const r = Math.min(10, Math.max(6, Math.round(rpe * 2) / 2));
  if (reps >= 1 && reps <= 10) return (e1rm * RPE_TABLE[r][reps - 1]) / 100;
  return e1rm / (1 + (reps + (10 - r)) / 30);
}
