import type { MaxKey } from "./types";

/** 1RM estimé (Epley) à partir d'une charge soulevée pour n répétitions. */
export function estimate1RM(load: number, reps: number): number {
  if (reps <= 1) return load;
  return Math.round(load * (1 + reps / 30) * 10) / 10;
}

export function roundTo(load: number, step = 2.5): number {
  return Math.round(load / step) * step;
}

export function pctLoad(
  maxes: Partial<Record<MaxKey, number>>,
  key: MaxKey,
  pct: number,
  factor = 1,
): number | undefined {
  const m = maxes[key];
  if (!m) return undefined;
  return roundTo((m * factor * pct) / 100);
}

/**
 * Montée de charges pour un test court (5 min) jusqu'à une cible.
 * Renvoie les paliers en kg (le dernier est la tentative visée).
 */
export function warmupLadder(target: number, steps = [40, 60, 75, 85, 92, 97, 100]): number[] {
  const out = steps.map((p) => roundTo((target * p) / 100));
  return out.filter((v, i) => i === 0 || v !== out[i - 1]);
}

/** Distance ski attendue à partir du temps du 3 km et d'une allure ski /500 m. */
export function endurancePacing(runSeconds: number, skiPace500: number): number {
  const remaining = 24 * 60 - runSeconds;
  if (remaining <= 0 || skiPace500 <= 0) return 0;
  return Math.round((remaining / skiPace500) * 500);
}
