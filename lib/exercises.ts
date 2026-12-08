import { estimateMax, type MaxEstimate } from "./estimate";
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

/** Exercices de force à la barre et d'haltérophilie : les seuls suivis dans Progrès. */
const LIFTING = /(squat|deadlift|soulev|bench|développé couché|strict press|military|push press|jerk|clean|épaulé|snatch|arraché|thruster|good morning|rdl|romanian|sumo|lesté|weighted)/i;
/** Échauffements, montées en charge, technique légère : ce ne sont pas des perfs. */
export const WARMUP_NAME = /échauffement|montée en charge|palier|technique|léger|légère|activation|à vide|barre légère|drills?/i;
/** Variantes d'un même exercice (tempo, pause, déficit…) : pas de record à part. */
export const VARIANT_NAME = /tempo|pause|descente|\btenu|excentrique|isom[ée]trique|d[ée]ficit|\bbox\b|\bpin\b|élastique|banded|chaînes?|1\s*¼|arrêt|\blent\b/i;
export const isLifting = (name: string) => LIFTING.test(name) && !WARMUP_NAME.test(name) && !/haltère|db |dumbbell|kettlebell|sandbag|goblet|machine|poulie/i.test(name);

export interface ExerciseStat {
  name: string;
  perfs: ExercisePerf[]; // du plus récent au plus ancien
  best?: ExercisePerf; // charge la plus lourde (à égalité : le plus de reps)
  last: ExercisePerf;
  weighted: boolean;
}

export function exerciseStats(data: AppData): ExerciseStat[] {
  const groups = new Map<string, ExercisePerf[]>();
  // haltéro et force à la barre, plus ce que Matthieu ajoute lui-même avec « Ajouter une perf »
  // autre profil : tous ses exercices notés (haltères, machines, poids du corps…), pas seulement la barre
  const all = !!data.settings.guest;
  for (const p of data.exPerfs.filter((x) => (all || isLifting(x.name) || x.id.startsWith("u-")) && !WARMUP_NAME.test(x.name) && !VARIANT_NAME.test(x.name))) {
    const k = keyOf(p.name);
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  return [...groups.values()]
    .map((list) => {
      const perfs = [...list].sort((a, b) => b.date.localeCompare(a.date));
      const weighted = perfs.some((p) => p.load);
      const best = [...perfs].sort((a, b) => (b.load ?? 0) - (a.load ?? 0) || (b.reps ?? 0) - (a.reps ?? 0))[0];
      return { name: perfs[0].name, perfs, best, last: perfs[0], weighted };
    })
    .sort((a, b) => b.last.date.localeCompare(a.last.date));
}

/** Max théorique d'un exercice (mêmes formules que pour les lifts ATHX). */
export function theoreticalMax(stat: ExerciseStat, today: string): MaxEstimate | null {
  const sets = stat.perfs
    .filter((p) => p.load && p.reps)
    .map((p) => ({ id: p.id, date: p.date, key: "squat" as const, load: p.load!, reps: p.reps!, rpe: p.rpe, e1rm: 0, source: "manuel" as const }));
  return estimateMax(sets, "squat", today);
}

/** Liste déroulante de « Ajouter une perf » : force à la barre et haltérophilie. */
export const EXERCISE_GROUPS: { label: string; items: string[] }[] = [
  { label: "Haltérophilie", items: [
    "Snatch", "Power snatch", "Hang snatch", "Squat clean", "Power clean", "Hang clean",
    "Clean & jerk", "Split jerk", "Push jerk", "Overhead squat", "Snatch balance",
  ]},
  { label: "Force", items: [
    "Front squat", "Bench press", "Strict press", "Push press",
    "Romanian deadlift", "Sumo deadlift", "Good morning", "Thruster",
  ]},
  { label: "Lestés", items: ["Tractions lestées", "Dips lestés"] },
];
export const COMMON_EXERCISES = EXERCISE_GROUPS.flatMap((g) => g.items);

export function formatPerf(p: ExercisePerf): string {
  const parts: string[] = [];
  if (p.load) parts.push(`${p.load.toLocaleString("fr-FR")} kg`);
  if (p.reps) parts.push(`${p.load ? "× " : ""}${p.reps} reps`);
  if (p.rpe) parts.push(`@${p.rpe}`);
  return parts.join(" ") || "fait";
}
