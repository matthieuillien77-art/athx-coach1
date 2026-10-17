import { estimateMax, estimateSet } from "./estimate";
import { makePerf } from "./exercises";
import type { AppData, ExercisePerf, LiftPerf, MaxKey } from "./types";

/**
 * Import ponctuel de l'historique de force de Matthieu (séances Strava d'août–septembre 2026,
 * lues le 18 octobre 2026) + le 5 × 150 kg au squat qu'il a déclaré.
 * L'API publique de Strava ne donne pas les séries : cet import a été fait une fois, à la main.
 * Appliqué une seule fois (drapeau dans data.seeds), sans doublons (ids fixes).
 */
const SEED_ID = "strava-force-2026-10-18";
const SEED_DATE = "2026-10-18";

type S = [date: string, load: number, reps: number];

const SQUAT: S[] = [
  ["2026-08-09", 105, 5], ["2026-08-09", 105, 5], ["2026-08-09", 105, 5], ["2026-08-09", 105, 5], ["2026-08-09", 105, 5],
  ["2026-08-29", 110, 5], ["2026-08-29", 110, 5], ["2026-08-29", 120, 5], ["2026-08-29", 120, 5], ["2026-08-29", 120, 5],
  ["2026-09-04", 110, 5], ["2026-09-04", 120, 5], ["2026-09-04", 120, 5], ["2026-09-04", 130, 5], ["2026-09-04", 130, 5],
];
const DEADLIFT: S[] = [
  ["2026-08-09", 135, 5], ["2026-08-09", 140, 5], ["2026-08-09", 145, 5], ["2026-08-09", 145, 5], ["2026-08-09", 145, 5],
  ["2026-08-25", 120, 5], ["2026-08-25", 130, 5], ["2026-08-25", 140, 5], ["2026-08-25", 140, 5], ["2026-08-25", 140, 5],
  ["2026-08-29", 130, 3], ["2026-08-29", 140, 5], ["2026-08-29", 140, 5], ["2026-08-29", 150, 5], ["2026-08-29", 150, 5], ["2026-08-29", 150, 5],
  ["2026-09-04", 125, 5], ["2026-09-04", 145, 5], ["2026-09-04", 155, 5], ["2026-09-04", 165, 4], ["2026-09-04", 165, 3], ["2026-09-04", 165, 3],
  ["2026-09-09", 140, 3], ["2026-09-09", 150, 5], ["2026-09-09", 160, 5], ["2026-09-09", 160, 5], ["2026-09-09", 170, 3], ["2026-09-09", 170, 5],
];
/** Strict press (Strava « Overhead / Standing Barbell Press »). Le S2OH se fait en jerk : ≈ strict press ÷ 0,75. */
const STRICT: S[] = [
  ["2026-08-10", 50, 5], ["2026-08-10", 55, 3], ["2026-08-10", 55, 3], ["2026-08-10", 55, 3], ["2026-08-10", 55, 3],
  ["2026-08-24", 50, 4], ["2026-08-24", 50, 4], ["2026-08-24", 50, 3], ["2026-08-24", 50, 3],
  ["2026-09-02", 50, 5], ["2026-09-02", 60, 3], ["2026-09-02", 55, 3], ["2026-09-02", 55, 3],
];
const BENCH: S[] = [
  ["2026-08-26", 80, 5], ["2026-08-26", 90, 5], ["2026-08-26", 80, 5], ["2026-08-26", 80, 5], ["2026-08-26", 80, 5],
  ["2026-09-03", 80, 5], ["2026-09-03", 90, 5], ["2026-09-03", 80, 5],
];

const r05 = (x: number) => Math.round(x * 2) / 2;

function liftPerfs(): LiftPerf[] {
  const out: LiftPerf[] = [];
  const add = (key: MaxKey, list: S[], conv?: (s: S) => Partial<LiftPerf>) =>
    list.forEach((s, i) => {
      const p: LiftPerf = { id: `sv-${key}-${i}`, date: s[0], key, load: s[1], reps: s[2], e1rm: 0, source: "strava", ...conv?.(s) };
      p.e1rm = Math.round(estimateSet(p, SEED_DATE).e1rm * 10) / 10;
      out.push(p);
    });
  add("squat", SQUAT);
  add("deadlift", DEADLIFT);
  add("s2oh", STRICT, (s) => ({ load: r05(s[1] / 0.75), note: `strict press ${s[1]} kg × ${s[2]}, converti` }));
  out.push({ id: "decl-squat-150x5", date: "2026-10-17", key: "squat", load: 150, reps: 5, e1rm: 0, source: "manuel", note: "déclaré" });
  out[out.length - 1].e1rm = Math.round(estimateSet(out[out.length - 1], SEED_DATE).e1rm * 10) / 10;
  return out;
}

function exPerfs(): ExercisePerf[] {
  return [
    ...STRICT.map((s, i) => ({ ...makePerf("Strict press", s[0], s[1], s[2], undefined, "manuel", `sv-sp-${i}`) })),
    ...BENCH.map((s, i) => ({ ...makePerf("Bench press", s[0], s[1], s[2], undefined, "manuel", `sv-bp-${i}`) })),
  ];
}

export function applySeeds(d: AppData): AppData {
  if (d.seeds?.includes(SEED_ID)) return d;
  const ids = new Set(d.perfs.map((p) => p.id));
  const perfs = [...d.perfs, ...liftPerfs().filter((p) => !ids.has(p.id))];
  const exIds = new Set(d.exPerfs.map((p) => p.id));
  const ex = [...d.exPerfs, ...exPerfs().filter((p) => !exIds.has(p.id))];
  const maxes = { ...d.maxes };
  const maxHistory = [...d.maxHistory];
  for (const key of ["s2oh", "squat", "deadlift"] as MaxKey[]) {
    const est = estimateMax(perfs, key, SEED_DATE);
    if (est && est.value !== maxes[key]) {
      maxes[key] = est.value;
      maxHistory.push({ date: SEED_DATE, key, value: est.value });
    }
  }
  return { ...d, perfs, exPerfs: ex, maxes, maxHistory, seeds: [...(d.seeds ?? []), SEED_ID] };
}
