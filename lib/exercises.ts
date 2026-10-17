import { e1rmFromSet } from "./progress";
import type { AppData, ExercisePerf } from "./types";

/** Nom d'exercice normalisé (sans les mentions ajoutées par le programme). */
export function normName(name: string): string {
  return name.replace(/\s*·\s*séries bonus objectif.*$/i, "").replace(/\s+/g, " ").trim();
}

const keyOf = (name: string) => normName(name).toLocaleLowerCase("fr-FR");

export function makePerf(
  name: string, date: string, load: number | undefined, reps: number | undefined, rpe: number | undefined,
  source: ExercisePerf["source"], id: string,
): ExercisePerf {
  return {
    id, date, name: normName(name), load, reps, rpe, source,
    e1rm: load && reps ? e1rmFromSet(load, reps, rpe) : undefined,
  };
}

export interface ExerciseStat {
  name: string;
  perfs: ExercisePerf[]; // du plus récent au plus ancien
  best?: ExercisePerf; // meilleur 1RM estimé (ou meilleur nombre de reps au poids du corps)
  last: ExercisePerf;
  weighted: boolean;
}

export function exerciseStats(data: AppData): ExerciseStat[] {
  const groups = new Map<string, ExercisePerf[]>();
  for (const p of data.exPerfs) {
    const k = keyOf(p.name);
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  return [...groups.values()]
    .map((list) => {
      const perfs = [...list].sort((a, b) => b.date.localeCompare(a.date));
      const weighted = perfs.some((p) => p.e1rm);
      const best = weighted
        ? [...perfs].filter((p) => p.e1rm).sort((a, b) => (b.e1rm ?? 0) - (a.e1rm ?? 0))[0]
        : [...perfs].sort((a, b) => (b.reps ?? 0) - (a.reps ?? 0))[0];
      return { name: perfs[0].name, perfs, best, last: perfs[0], weighted };
    })
    .sort((a, b) => b.last.date.localeCompare(a.last.date));
}

export const COMMON_EXERCISES = [
  "Front squat", "Strict press", "Push jerk", "Split jerk", "Bench press", "DB bench", "DB ground to overhead",
  "Tractions", "Tractions lestées", "Dips", "Hip thrust", "Fentes marchées haltères", "Rowing haltère",
  "Sandbag squats", "Power clean", "Snatch", "Romanian deadlift", "Farmer carry", "Pompes", "Burpees",
];

export function formatPerf(p: ExercisePerf): string {
  const parts: string[] = [];
  if (p.load) parts.push(`${p.load.toLocaleString("fr-FR")} kg`);
  if (p.reps) parts.push(`${p.load ? "× " : ""}${p.reps} reps`);
  if (p.rpe) parts.push(`@${p.rpe}`);
  return parts.join(" ") || "fait";
}
