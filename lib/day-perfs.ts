// Perfs d'une journée tirées des séries cochées : enregistrées AU FIL de la séance (pas seulement à la fin),
// pour que les RM théoriques, les courbes et les charges des jours suivants soient toujours à jour.
// Identifiants stables (jour + exercice + n° de série) : la synchro ne crée pas de doublons, et une série
// supprimée est notée comme telle pour ne pas revenir.

import { liftKeyOf } from "./coach-rx";
import { estimateSet } from "./estimate";
import { makePerf, WARMUP_NAME } from "./exercises";
import { sessionFor } from "./program";
import { bestSet } from "./sets";
import type { AppData, ExercisePerf, ItemCheck, LiftPerf } from "./types";

type Logged = { load: number; reps: number; rpe?: number };

/** Séries notées d'un exercice ; le RPE de l'exo va aux séries les plus lourdes. */
export function loggedSets(c: ItemCheck | undefined): Logged[] {
  if (!c) return [];
  const list = (c.sets ?? []).filter((x) => x.load && x.reps) as { load: number; reps: number }[];
  if (!list.length) return c.done && c.load && c.reps ? [{ load: c.load, reps: c.reps, rpe: c.rpe }] : [];
  const best = bestSet(list);
  return list.map((x) => ({ ...x, rpe: best && x.load >= (best.load ?? 0) ? c.rpe : undefined }));
}

export function dayPerfs(d: AppData, date: string): { perfs: LiftPerf[]; exPerfs: ExercisePerf[] } {
  const checks = d.checks[date] ?? {};
  if (!Object.keys(checks).length) return { perfs: [], exPerfs: [] };
  const s = sessionFor(d, date);
  const perfs: LiftPerf[] = [];
  const exPerfs: ExercisePerf[] = [];
  s.sections.forEach((sec, si) => sec.items.forEach((it, ii) => {
    const key = it.key ?? `${si}-${ii}`;
    const c = checks[key];
    if (!c || it.warmup || it.testId || WARMUP_NAME.test(it.name)) return;
    const lift = it.liftKey ?? (it.rx ? undefined : liftKeyOf(it.name));
    const sets = loggedSets(c);
    if (lift) {
      sets.forEach((x, i) => {
        const p: LiftPerf = { id: `ck-${date}-${key}-${i}`, date, key: lift, load: x.load, reps: x.reps, rpe: x.rpe, e1rm: 0, source: "seance", note: it.name };
        p.e1rm = Math.round(estimateSet(p, date).e1rm * 10) / 10;
        perfs.push(p);
      });
    } else if (sets.length) {
      sets.forEach((x, i) => exPerfs.push(makePerf(it.name, date, x.load, x.reps, x.rpe, "seance", `cx-${date}-${key}-${i}`)));
    } else if (c.done && (c.load || c.reps)) {
      exPerfs.push(makePerf(it.name, date, c.load, c.reps, c.rpe, "seance", `cx-${date}-${key}-0`));
    }
  }));
  return { perfs, exPerfs };
}

/** Remplace les perfs « séance » du jour par celles des séries cochées. */
export function syncDay(d: AppData, date: string): AppData {
  const { perfs, exPerfs } = dayPerfs(d, date);
  const ids = new Set(perfs.map((p) => p.id));
  const stale = d.perfs.filter((p) => p.date === date && p.source === "seance" && !ids.has(p.id)).map((p) => `p:${p.id}`);
  return {
    ...d,
    perfs: [...d.perfs.filter((p) => !(p.date === date && p.source === "seance")), ...perfs],
    exPerfs: [...d.exPerfs.filter((p) => !(p.date === date && p.source === "seance")), ...exPerfs],
    deleted: stale.length ? [...new Set([...(d.deleted ?? []), ...stale])] : d.deleted,
  };
}
