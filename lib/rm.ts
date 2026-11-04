// RM théoriques : 1RM estimé de chaque mouvement à charge, recalculé à partir de toutes les séries notées,
// et la table des RM qui en découle (2RM, 3RM, 5RM…).

import { estimateMax, type MaxEstimate } from "./estimate";
import { exerciseStats, theoreticalMax } from "./exercises";
import { LIFTS } from "./progress";
import type { AppData, MaxKey } from "./types";

/** % du 1RM qu'on peut soulever pour n reps à l'échec (table RTS, RPE 10). */
const PCT = [100, 95.5, 92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9];
const r05 = (x: number) => Math.round(x * 2) / 2;

export const RM_REPS = [1, 2, 3, 5, 8, 10];

export function rmTable(oneRm: number): { reps: number; kg: number }[] {
  return RM_REPS.map((reps) => ({ reps, kg: r05((oneRm * PCT[reps - 1]) / 100) }));
}

export interface RmRow {
  id: string;
  name: string;
  athx?: MaxKey;
  est: MaxEstimate;
  /** estimation avant la dernière séance où le mouvement a été noté */
  prev?: number;
  lastDate: string;
  table: { reps: number; kg: number }[];
}

/** Tous les RM théoriques, lifts ATHX d'abord, puis les autres du plus récent au plus ancien. */
export function theoreticalRMs(data: AppData, today: string): RmRow[] {
  const rows: RmRow[] = [];
  for (const l of LIFTS) {
    const perfs = data.perfs.filter((p) => p.key === l.key && p.load > 0 && p.reps > 0 && p.reps <= 12 && p.date <= today);
    const est = estimateMax(perfs, l.key, today);
    if (!est) continue;
    const lastDate = perfs.map((p) => p.date).sort().pop()!;
    const before = estimateMax(perfs.filter((p) => p.date < lastDate), l.key, today);
    rows.push({ id: l.key, name: l.name, athx: l.key, est, prev: before?.value, lastDate, table: rmTable(est.value) });
  }
  for (const s of exerciseStats(data)) {
    if (!s.weighted) continue;
    const est = theoreticalMax(s, today);
    if (!est || est.value <= 0) continue;
    const lastDate = s.perfs.filter((p) => p.load && p.reps).map((p) => p.date).sort().pop() ?? s.last.date;
    const before = theoreticalMax({ ...s, perfs: s.perfs.filter((p) => p.date < lastDate) }, today);
    rows.push({ id: s.name.toLocaleLowerCase("fr-FR"), name: s.name, est, prev: before?.value, lastDate, table: rmTable(est.value) });
  }
  const athx = rows.filter((r) => r.athx);
  const others = rows.filter((r) => !r.athx).sort((a, b) => b.lastDate.localeCompare(a.lastDate));
  return [...athx, ...others];
}
