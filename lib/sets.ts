// Séries d'un exercice à charge : charge prévue, meilleure série, résumé.

import type { PlanItem } from "./program";
import type { ItemCheck, SetEntry } from "./types";
import { e1rmFromSet } from "./progress";

export function plannedReps(item: PlanItem): number | undefined {
  if (item.reps) return item.reps;
  const m = item.detail.match(/\d+\s*[×x]\s*(\d+)(?!\s*(?:s|sec|min|km|m|cal)\b)/);
  return m ? Number(m[1]) || undefined : undefined;
}

export function plannedLoad(item: PlanItem): number | undefined {
  if (item.load !== undefined) return item.load;
  const m = item.detail.match(/(\d+(?:[.,]\d+)?)\s*kg/);
  return m ? Number(m[1].replace(",", ".")) || undefined : undefined;
}

/** Série la plus lourde en 1RM estimé (à défaut : la plus lourde, puis le plus de reps). */
export function bestSet(sets: SetEntry[] | undefined): SetEntry | undefined {
  const ok = (sets ?? []).filter((s) => s.load || s.reps);
  if (!ok.length) return undefined;
  return [...ok].sort((a, b) =>
    (b.load && b.reps ? e1rmFromSet(b.load, b.reps) : b.load ?? 0) - (a.load && a.reps ? e1rmFromSet(a.load, a.reps) : a.load ?? 0)
    || (b.reps ?? 0) - (a.reps ?? 0))[0];
}

const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

/** « 5 × 3 · 147,5 kg » si tout est pareil, sinon « 140×3 · 147,5×3 · 150×2 ». */
export function setsSummary(sets: SetEntry[] | undefined): string {
  const ok = (sets ?? []).filter((s) => s.load || s.reps);
  if (!ok.length) return "";
  const same = ok.every((s) => s.load === ok[0].load && s.reps === ok[0].reps);
  if (same) {
    const { load, reps } = ok[0];
    return [ok.length > 1 || reps ? `${ok.length > 1 ? `${ok.length} × ` : ""}${reps ?? "?"}` : "", load ? `${fr(load)} kg` : ""].filter(Boolean).join(" · ");
  }
  return ok.map((s) => (s.load ? `${fr(s.load)}${s.reps ? `×${s.reps}` : " kg"}` : `${s.reps} reps`)).join(" · ");
}

/** Remplace la série i et recalcule la meilleure série de l'exercice. */
export function withSet(check: ItemCheck | undefined, i: number, entry: SetEntry): ItemCheck {
  const sets = [...(check?.sets ?? [])];
  sets[i] = entry;
  for (let k = 0; k < sets.length; k++) if (!sets[k]) sets[k] = {};
  const best = bestSet(sets);
  return { ...(check ?? { done: false }), sets, load: best?.load, reps: best?.reps };
}

/** Pas d'incrément de charge : 2,5 kg à la barre, 1 kg en dessous de 20 kg. */
export const loadStep = (load?: number) => (load !== undefined && load < 20 ? 1 : 2.5);
