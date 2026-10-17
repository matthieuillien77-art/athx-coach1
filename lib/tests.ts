import type { MaxKey } from "./types";

export type TestUnit = "kg" | "m" | "cm" | "time" | "score";

export interface TestDef {
  id: string;
  name: string;
  family: "Strength" | "Endurance" | "Metcon X" | "Mobilité";
  protocol: string;
  unit: TestUnit;
  better: "higher" | "lower";
  /** Si renseigné, le résultat met à jour le 1RM estimé de ce mouvement. */
  max?: { key: MaxKey; reps: number };
  targets?: { paris: string; madrid: string };
}

export const TESTS: TestDef[] = [
  {
    id: "s2oh_1rm",
    name: "Shoulder to overhead 1RM",
    family: "Strength",
    protocol: "1RM en 5 min, tout style (push jerk / split jerk conseillé).",
    unit: "kg",
    better: "higher",
    max: { key: "s2oh", reps: 1 },
    targets: { paris: "+5 à 10 kg", madrid: "+10 à 15 kg" },
  },
  {
    id: "squat_2rm",
    name: "Back squat 2RM",
    family: "Strength",
    protocol: "2RM en 5 min. Montée de charges préparée à l'avance.",
    unit: "kg",
    better: "higher",
    max: { key: "squat", reps: 2 },
    targets: { paris: "+5 à 10 kg", madrid: "+10 à 15 kg" },
  },
  {
    id: "deadlift_3rm",
    name: "Deadlift 3RM",
    family: "Strength",
    protocol:
      "Échauffement 2 min, puis 2 fenêtres de 1 min (1 min de repos). Note la MOYENNE des deux charges réussies.",
    unit: "kg",
    better: "higher",
    max: { key: "deadlift", reps: 3 },
    targets: { paris: "+5 à 10 kg", madrid: "+10 à 15 kg" },
  },
  {
    id: "run_3k",
    name: "Course 3 km",
    family: "Endurance",
    protocol: "Contre la montre sur terrain plat ou tapis à 1 %.",
    unit: "time",
    better: "lower",
    targets: { paris: "−45 à −60 s", madrid: "−1 min 30" },
  },
  {
    id: "ski_12",
    name: "SkiErg 12 min",
    family: "Endurance",
    protocol: "Distance maximale en 12 min, damper 5 à 7.",
    unit: "m",
    better: "higher",
    targets: { paris: "+5 %", madrid: "+10 %" },
  },
  {
    id: "endurance_sim",
    name: "Simulation Endurance",
    family: "Endurance",
    protocol: "3 km de course puis SkiErg jusqu'à 24 min. Score = mètres au ski.",
    unit: "m",
    better: "higher",
  },
  {
    id: "metconx",
    name: "Metcon X complet",
    family: "Metcon X",
    protocol:
      "45 cal rameur, 30 DB GTOH, 30 DB bench, 30 sandbag squats, 30 m carry, 30 burpees over bench, 45 cal rameur. Cap 25 min.",
    unit: "time",
    better: "lower",
    targets: { paris: "−2 min", madrid: "−3 min" },
  },
  {
    id: "row_45",
    name: "Rameur 45 cal",
    family: "Metcon X",
    protocol: "45 calories le plus vite possible.",
    unit: "time",
    better: "lower",
  },
  {
    id: "ankle",
    name: "Genou au mur",
    family: "Mobilité",
    protocol: "Distance orteil–mur (cm), genou touche le mur, talon au sol. Côté le plus faible.",
    unit: "cm",
    better: "higher",
    targets: { paris: "+2 cm", madrid: "+3 cm" },
  },
  {
    id: "ohs",
    name: "Overhead squat (bâton)",
    family: "Mobilité",
    protocol: "Note sur 5 : profondeur, bras verrouillés, buste, talons au sol.",
    unit: "score",
    better: "higher",
  },
  {
    id: "couch",
    name: "Couch stretch",
    family: "Mobilité",
    protocol: "Note sur 5 : buste vertical sans cambrer, 1 min par côté.",
    unit: "score",
    better: "higher",
  },
];

export const testById = (id: string) => TESTS.find((t) => t.id === id);

export function formatValue(value: number, unit: TestUnit): string {
  if (unit === "time") return formatTime(value);
  if (unit === "score") return `${value}/5`;
  return `${value.toLocaleString("fr-FR")} ${unit}`;
}

export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Accepte "12:34", "12.34", "12m34" ou un nombre de secondes. */
export function parseTime(input: string): number | null {
  const t = input.trim().replace(",", ".");
  const m = t.match(/^(\d{1,3})\s*[:.m'h]\s*(\d{1,2})\s*s?$/i);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}
