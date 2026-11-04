// Max théoriques des trois lifts ATHX (S2OH, squat, deadlift) : 1RM estimé à partir de toutes les séries notées,
// sa progression dans le temps, la table des RM, et pour le S2OH le détail split jerk / push jerk / strict press.
// Les variantes (squat tempo, pause…) et les échauffements ne comptent pas : seuls les lifts eux-mêmes.

import { estimateMax, type MaxEstimate } from "./estimate";
import { diffDays } from "./dates";
import { LIFTS } from "./progress";
import { sessionFor } from "./program";
import type { AppData, LiftPerf, MaxKey, MaxPoint } from "./types";

/** % du 1RM qu'on peut soulever pour n reps à l'échec (table RTS, RPE 10). */
const PCT = [100, 95.5, 92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9];
const r05 = (x: number) => Math.round(x * 2) / 2;

export const RM_REPS = [1, 2, 3, 5, 8, 10];

export function rmTable(oneRm: number): { reps: number; kg: number }[] {
  return RM_REPS.map((reps) => ({ reps, kg: r05((oneRm * PCT[reps - 1]) / 100) }));
}

export interface RmPart { name: string; est: MaxEstimate | null; lastDate?: string }

export interface RmRow {
  id: MaxKey;
  name: string;
  short: string;
  est: MaxEstimate;
  /** estimation avant la dernière séance où le lift a été noté */
  prev?: number;
  lastDate: string;
  table: { reps: number; kg: number }[];
  /** 1RM théorique recalculé à chaque séance notée (6 derniers mois) */
  series: MaxPoint[];
  /** S2OH : split jerk, push jerk, strict press */
  parts?: RmPart[];
}

const usable = (p: { load?: number; reps?: number; date: string }, today: string) =>
  !!p.load && !!p.reps && p.reps <= 12 && p.date <= today;

/** Mouvement d'une série de S2OH : noté avec la série, sinon celui prévu ce jour-là au programme. */
function moveOf(data: AppData, p: LiftPerf): "Split jerk" | "Push jerk" | "Strict press" | undefined {
  const n = p.note ?? "";
  if (/strict press/i.test(n)) return "Strict press";
  if (/split/i.test(n)) return "Split jerk";
  if (/push jerk/i.test(n)) return "Push jerk";
  if (p.source === "seance") {
    const names = sessionFor(data, p.date).sections.flatMap((s) => s.items).filter((i) => i.liftKey === p.key).map((i) => i.name);
    if (names.some((x) => /split/i.test(x))) return "Split jerk";
    if (names.some((x) => /push jerk/i.test(x))) return "Push jerk";
  }
  return undefined;
}

function s2ohParts(data: AppData, perfs: LiftPerf[], today: string): RmPart[] {
  const asLift = (name: RegExp) => data.exPerfs
    .filter((x) => name.test(x.name) && usable(x, today))
    .map((x): LiftPerf => ({ id: x.id, date: x.date, key: "s2oh", load: x.load!, reps: x.reps!, rpe: x.rpe, e1rm: 0, source: "manuel" }));
  const part = (name: "Split jerk" | "Push jerk" | "Strict press", ex: RegExp): RmPart => {
    // le strict press converti en S2OH (÷ 0,75) n'est pas repris : on prend les vraies charges de strict press
    const sets = [...(name === "Strict press" ? [] : perfs.filter((p) => moveOf(data, p) === name)), ...asLift(ex)];
    return { name, est: estimateMax(sets, "s2oh", today), lastDate: sets.map((s) => s.date).sort().pop() };
  };
  return [part("Split jerk", /^split jerk/i), part("Push jerk", /^push jerk/i), part("Strict press", /^strict press/i)];
}

/** Les trois lifts ATHX qui ont au moins une série notée. */
export function theoreticalRMs(data: AppData, today: string): RmRow[] {
  const rows: RmRow[] = [];
  for (const l of LIFTS) {
    const perfs = data.perfs.filter((p) => p.key === l.key && p.load > 0 && usable(p, today));
    const est = estimateMax(perfs, l.key, today);
    if (!est) continue;
    const lastDate = perfs.map((p) => p.date).sort().pop()!;
    const before = estimateMax(perfs.filter((p) => p.date < lastDate), l.key, today);
    const dates = [...new Set(perfs.map((p) => p.date))].filter((d) => diffDays(d, today) <= 180).sort();
    const series: MaxPoint[] = [];
    for (const d of dates) {
      const e = estimateMax(perfs.filter((p) => p.date <= d), l.key, d);
      if (e) series.push({ date: d, key: l.key, value: e.value });
    }
    rows.push({
      id: l.key, name: l.name, short: l.short, est, prev: before?.value, lastDate, table: rmTable(est.value), series,
      parts: l.key === "s2oh" ? s2ohParts(data, perfs, today) : undefined,
    });
  }
  return rows;
}
