// Volume soulevé par semaine (tonnage) : charge × reps × séries.
//
// Pour une séance du programme cochée avec une charge : charge × reps × nombre de séries prévu.
// Pour les jours sans coches (séances dictées au coach, historique importé) : chaque perf notée = une série.

import { addDays, mondayOf } from "./dates";
import { sessionFor } from "./program";
import { setsOf } from "./timing";
import type { AppData } from "./types";

export interface VolumeWeek { monday: string; kg: number; days: number }

export function dayTonnage(data: AppData, date: string): number {
  const checks = data.checks[date] ?? {};
  const withLoad = Object.entries(checks).filter(([, c]) => c.done && c.load && c.reps);
  if (withLoad.length) {
    const plan = sessionFor(data, date);
    const byKey = new Map(plan.sections.flatMap((sec) => sec.items).map((it) => [it.key, it]));
    let kg = 0;
    for (const [key, c] of withLoad) {
      const item = byKey.get(key);
      const list = (c.sets ?? []).filter((x) => x.load && x.reps);
      kg += list.length ? list.reduce((t, x) => t + x.load! * x.reps!, 0) : c.load! * c.reps! * (item ? setsOf(item) : 1);
    }
    return kg;
  }
  const perfs = [...data.perfs, ...data.exPerfs].filter((p) => p.date === date && p.load && p.reps);
  return perfs.reduce((t, p) => t + p.load! * p.reps!, 0);
}

export function weeklyTonnage(data: AppData, today: string, weeks = 12): VolumeWeek[] {
  const days = new Set<string>([
    ...Object.keys(data.checks),
    ...data.perfs.map((p) => p.date),
    ...data.exPerfs.map((p) => p.date),
  ]);
  const start = addDays(mondayOf(today), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, i) => {
    const monday = addDays(start, i * 7);
    const sunday = addDays(monday, 6);
    let kg = 0, n = 0;
    for (const d of days) {
      if (d < monday || d > sunday || d > today) continue;
      const t = dayTonnage(data, d);
      if (t > 0) { kg += t; n++; }
    }
    return { monday, kg: Math.round(kg), days: n };
  });
}
