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

/**
 * Import complet n°2 : tous les autres exercices des séances Strava détaillées (août–sept. 2026)
 * et les séances 2025 décrites en texte sur Strava (pas de détail série par série à l'époque).
 * Historique seulement : trop ancien (> 6 mois) pour peser sur les max actuels.
 */
const SEED2_ID = "strava-historique-complet-2026-10-18";

// [date, exercice, charge (null = poids du corps), reps, nombre de séries]
type X = [string, string, number | null, number, number];
const OTHER: X[] = [
  // 9 août — squat + deadlift (rien d'autre)
  // 10 août — strict press (déjà importé), KB swing, tractions, DB snatch
  ["2026-08-10", "KB swing", 24, 6, 8], ["2026-08-10", "KB swing", 24, 10, 1],
  ["2026-08-10", "Tractions", null, 3, 9],
  ["2026-08-10", "DB snatch", 20, 6, 8],
  // 24 août — épaules
  ["2026-08-24", "DB snatch", 25, 10, 5],
  ["2026-08-24", "Wall walk", null, 2, 5],
  ["2026-08-24", "Push press", 30, 10, 5],
  // 25 août — dos
  ["2026-08-25", "Tractions", null, 6, 4],
  ["2026-08-25", "Rowing barre", 70, 8, 4],
  // 26 août — pecs, triceps
  ["2026-08-26", "Dips anneaux", null, 5, 2], ["2026-08-26", "Dips anneaux", null, 4, 1], ["2026-08-26", "Dips anneaux", null, 3, 1],
  ["2026-08-26", "Pompes", null, 60, 1],
  ["2026-08-26", "Push press", 20, 36, 1],
  ["2026-08-26", "Triceps poulie", 60, 20, 1], ["2026-08-26", "Triceps poulie", 50, 10, 1], ["2026-08-26", "Triceps poulie", 40, 15, 1],
  // 29 août — jambes
  ["2026-08-29", "Presse à cuisses", 395, 8, 1], ["2026-08-29", "Presse à cuisses", 355, 10, 1], ["2026-08-29", "Presse à cuisses", 295, 15, 1],
  ["2026-08-29", "Presse à cuisses", 250, 15, 1], ["2026-08-29", "Presse à cuisses", 210, 10, 1], ["2026-08-29", "Presse à cuisses", 160, 30, 1],
  // 2 sept. — tractions après le strict press
  ["2026-09-02", "Tractions", null, 50, 1],
  // 3 sept. — pecs + metcon
  ["2026-09-03", "KB swing", 32, 40, 1],
  ["2026-09-03", "Écarté poulie basse", 15, 15, 2], ["2026-09-03", "Écarté poulie basse", 15, 10, 1],
  ["2026-09-03", "Pallof press", 15, 10, 2],
  ["2026-09-03", "Développé poulie unilatéral", 15, 30, 3],
  ["2026-09-03", "Burpees", null, 40, 1],
  ["2026-09-03", "Push press", 20, 40, 1],
  ["2026-09-03", "Devil press", 30, 32, 1],
  // 4 sept. — après squat et deadlift
  ["2026-09-04", "Hip thrust machine", 120, 15, 3],
  ["2026-09-04", "Box jump", null, 50, 1],
  ["2026-09-04", "Fentes sandbag", 20, 40, 1],
  ["2026-09-04", "KB swing", 28, 60, 1],
  // 9 sept.
  ["2026-09-09", "Curl haltères", 15, 20, 6],
  // 2025 — notes Strava : WOD Hyrox, rowing, SkiErg
  ["2025-11-05", "Wall ball", 9, 25, 4],
  ["2025-11-05", "Fentes chargées", 30, 25, 4],
];

const LIFTS_2025: [string, MaxKey, number, number, number][] = [
  ["2025-10-28", "deadlift", 150, 3, 6],
  ["2025-10-30", "squat", 110, 5, 5],
  ["2025-10-31", "deadlift", 170, 2, 1],
  ["2025-11-04", "deadlift", 170, 1, 1],
  ["2025-11-05", "squat", 110, 5, 5],
];

function applySeed2(d: AppData): AppData {
  if (d.seeds?.includes(SEED2_ID)) return d;
  const exIds = new Set(d.exPerfs.map((p) => p.id));
  const ex: ExercisePerf[] = [];
  OTHER.forEach(([date, name, load, reps, n], i) => {
    for (let k = 0; k < n; k++) {
      const id = `sv2-${i}-${k}`;
      if (!exIds.has(id)) ex.push(makePerf(name, date, load ?? undefined, reps, undefined, "manuel", id));
    }
  });
  const ids = new Set(d.perfs.map((p) => p.id));
  const lifts: LiftPerf[] = [];
  LIFTS_2025.forEach(([date, key, load, reps, n], i) => {
    for (let k = 0; k < n; k++) {
      const id = `sv25-${i}-${k}`;
      if (ids.has(id)) continue;
      const p: LiftPerf = { id, date, key, load, reps, e1rm: 0, source: "strava", note: "description Strava" };
      p.e1rm = Math.round(estimateSet(p, date).e1rm * 10) / 10;
      lifts.push(p);
    }
  });
  return { ...d, exPerfs: [...d.exPerfs, ...ex], perfs: [...d.perfs, ...lifts], seeds: [...(d.seeds ?? []), SEED2_ID] };
}

export function applySeeds(d: AppData): AppData {
  return applySeed2(applySeed1(d));
}

function applySeed1(d: AppData): AppData {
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
