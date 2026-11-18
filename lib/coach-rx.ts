// Prescription « comme un coach » : chaque exercice à charge a une prescription (% d'un max de référence,
// séries × reps), et les charges série par série se calculent au moment d'afficher la séance :
//  - selon l'option du jour choisie par Matthieu (allégée / prévue / en forme) ;
//  - selon ses dernières perfs et ses RPE sur le même mouvement (séances du programme, séances ajoutées,
//    séances dictées au coach) : si c'est passé plus facilement que prévu, la charge monte ; nettement
//    plus dur, elle baisse un peu. Le max d'entraînement, lui, ne baisse jamais tout seul (seul un test le fait).

import { addDays, diffDays, formatShort } from "./dates";
import { estimateMax } from "./estimate";
import { normName } from "./exercises";
import type { AppData, LiftPerf, MaxKey } from "./types";

export type DayMode = "leger" | "prevu" | "fort";

export const MODE_LABEL: Record<DayMode, { label: string; hint: string }> = {
  leger: { label: "Allégée", hint: "−7,5 % et une série de moins : pas le jour pour charger" },
  prevu: { label: "Prévue", hint: "Le programme, ajusté à tes dernières perfs" },
  fort: { label: "En forme", hint: "Charges qui montent série après série, + une série si ça passe" },
};

/** Prescription d'un exercice à charge. */
export interface Rx {
  /** max ATHX de référence (s2oh, squat, deadlift) */
  key: MaxKey;
  /** exercice qui a son propre max estimé (strict press, front squat…) ; sinon on prend key × factor */
  own?: string;
  factor?: number;
  pct: number;
  sets: number;
  reps: number;
  rest: string;
}

export interface SetRx { load?: number; reps: number }

const roundTo = (x: number, step = 2.5) => Math.round(x / step) * step;
const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

// % du 1RM selon reps (1 à 10) et RPE — table RTS
const RPE_TABLE: [number, number[]][] = [
  [10, [100, 95.5, 92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9]],
  [9.5, [97.8, 93.9, 90.7, 87.8, 85.0, 82.4, 79.9, 77.4, 75.1, 72.3]],
  [9, [95.5, 92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9, 70.7]],
  [8.5, [93.9, 90.7, 87.8, 85.0, 82.4, 79.9, 77.4, 75.1, 72.3, 69.4]],
  [8, [92.2, 89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9, 70.7, 68.0]],
  [7.5, [90.7, 87.8, 85.0, 82.4, 79.9, 77.4, 75.1, 72.3, 69.4, 66.7]],
  [7, [89.2, 86.3, 83.7, 81.1, 78.6, 76.2, 73.9, 70.7, 68.0, 65.3]],
  [6.5, [87.8, 85.0, 82.4, 79.9, 77.4, 75.1, 72.3, 69.4, 66.7, 64.0]],
  [6, [86.3, 83.7, 81.1, 78.6, 76.2, 73.9, 70.7, 68.0, 65.3, 62.6]],
];

/** RPE attendu pour une série à pct % du max, pour n reps (≤ 6 si c'est plus léger que la table). */
export function rpeFor(pct: number, reps: number): number {
  const r = Math.min(10, Math.max(1, Math.round(reps)));
  for (let i = RPE_TABLE.length - 1; i >= 0; i--) {
    const [rpe, row] = RPE_TABLE[i];
    if (row[r - 1] >= pct) return rpe;
  }
  return 10;
}

/** RPE visé en fin d'exercice : la série seule + la fatigue des séries qui s'enchaînent. */
export function targetRpe(pct: number, reps: number, sets: number): number {
  const single = rpeFor(pct, reps);
  return Math.min(10, Math.max(6, single + (sets >= 4 ? 1 : sets >= 2 ? 0.5 : 0)));
}

/** Nom d'un exercice → lift ATHX suivi (pour les exos ajoutés, les séances dictées). */
export function liftKeyOf(name: string): MaxKey | undefined {
  const n = normName(name).toLowerCase();
  if (/technique|tempo|pause|léger|légère|à vide|drill|montée|palier|front|goblet|sandbag|bulgar|fente|box|overhead squat/.test(n)) return undefined;
  if (/^(back )?squat\b/.test(n)) return "squat";
  if (/^(deadlift|soulevé de terre)\b/.test(n) && !/roumain|romanian|rdl|sumo|jambes tendues/.test(n)) return "deadlift";
  if (/^(split jerk|push jerk|shoulder to overhead|s2oh|jerk)\b/.test(n)) return "s2oh";
  return undefined;
}

/** Séries récentes d'un exercice à son propre max (strict press, front squat…), au format LiftPerf. */
function ownSets(data: AppData, own: string, before: string): LiftPerf[] {
  const k = own.toLowerCase();
  return data.exPerfs
    .filter((p) => normName(p.name).toLowerCase().startsWith(k) && p.load && p.reps && p.date < before)
    .map((p) => ({ id: p.id, date: p.date, key: "squat" as const, load: p.load!, reps: p.reps!, rpe: p.rpe, e1rm: 0, source: "manuel" as const }));
}

/** Max de référence de la prescription (kg). */
export function refMax(data: AppData, rx: Rx, date: string): { kg: number; own: boolean } | undefined {
  if (rx.own) {
    const est = estimateMax(ownSets(data, rx.own, addDays(date, 1)), "squat", date);
    if (est) {
      // jamais en dessous de la référence par défaut moins 10 % (une séance ratée ne fait pas tout baisser)
      const fallback = data.maxes[rx.key] ? data.maxes[rx.key]! * (rx.factor ?? 1) : undefined;
      return { kg: fallback ? Math.max(est.value, fallback * 0.9) : est.value, own: true };
    }
  }
  const m = data.maxes[rx.key];
  return m ? { kg: m * (rx.factor ?? 1), own: false } : undefined;
}

export interface Readiness {
  /** kg ajoutés (ou retirés) à toutes les séries */
  adj: number;
  note?: string;
  /** le coach conseille cette option pour la séance */
  suggest?: DayMode;
}

/**
 * Lecture des dernières perfs sur ce mouvement (14 jours, avant la séance) : RPE réel vs RPE attendu
 * pour la charge soulevée. Plus facile que prévu → ça monte ; nettement plus dur → ça baisse un peu.
 */
export function readiness(data: AppData, rx: Rx, name: string, date: string, ref: number): Readiness {
  const from = addDays(date, -14);
  type S = { date: string; load: number; reps: number; rpe: number; label: string };
  let sets: S[];
  if (rx.own) {
    const k = rx.own.toLowerCase();
    sets = data.exPerfs
      .filter((p) => normName(p.name).toLowerCase().startsWith(k) && p.load && p.reps && p.rpe && p.date >= from && p.date < date)
      .map((p) => ({ date: p.date, load: p.load!, reps: p.reps!, rpe: p.rpe!, label: normName(p.name) }));
  } else {
    const jerk = /jerk/i.test(name) ? (/split/i.test(name) ? /split/i : /push jerk/i) : null;
    sets = data.perfs
      .filter((p) => p.key === rx.key && p.rpe && p.load > 0 && p.reps > 0 && p.reps <= 10 && p.date >= from && p.date < date)
      .filter((p) => !jerk || !p.note || jerk.test(p.note) || !/jerk|press/i.test(p.note))
      .map((p) => ({ date: p.date, load: p.load, reps: p.reps, rpe: p.rpe!, label: p.note && !/converti|déclaré/.test(p.note) ? normName(p.note) : name }));
  }
  if (!sets.length) return { adj: 0 };
  const last = sets.map((s) => s.date).sort().pop()!;
  const day = sets.filter((s) => s.date === last);
  const n = day.length;
  // la série la plus lourde du jour, avec son RPE
  const top = [...day].sort((a, b) => b.load - a.load || b.reps - a.reps)[0];
  const expected = targetRpe((top.load / ref) * 100, top.reps, n);
  const delta = top.rpe - expected;
  const when = diffDays(last, date) === 1 ? "hier" : `le ${formatShort(last)}`;
  const seen = `${top.label} ${when} : ${fr(top.load)} kg × ${top.reps} à RPE ${fr(top.rpe)} (attendu ≈ ${fr(expected)})`;
  const step = ref >= 60 ? 2.5 : 1;
  if (delta <= -2.5) return { adj: step * 2, note: `${seen}. Large marge : +${fr(step * 2)} kg sur tes séries.`, suggest: "fort" };
  if (delta <= -1.5) return { adj: step, note: `${seen}. Ça passe facilement : +${fr(step)} kg.`, suggest: "fort" };
  if (delta >= 2) return { adj: -step, note: `${seen}. Plus dur que prévu : −${fr(step)} kg, on consolide.`, suggest: "leger" };
  if (delta >= 1) return { adj: 0, note: `${seen}. Un peu dur : on garde les charges.` };
  return { adj: 0, note: `${seen}. Pile dans la cible : charges prévues.` };
}

/** Séries d'un exercice selon l'option du jour. */
export function buildSets(rx: Rx, ref: number, adj: number, mode: DayMode): { sets: SetRx[]; pcts: number[]; extra?: string } {
  const step = ref * rx.pct / 100 < 20 ? 1 : 2.5;
  const kg = (pct: number) => Math.max(step, roundTo((ref * pct) / 100 + adj, step));
  if (mode === "leger") {
    const n = Math.max(2, rx.sets - 1);
    const pct = Math.max(50, rx.pct - 7.5);
    return { sets: Array.from({ length: n }, () => ({ load: kg(pct), reps: rx.reps })), pcts: Array(n).fill(pct) };
  }
  if (mode === "fort") {
    // les charges montent série après série ; plafond : RPE 9 en fin d'exercice (on ne va pas à l'échec)
    const heavy = rx.pct >= 82;
    const bumps = heavy ? [0, 2.5, 2.5, 5, 5, 5] : rx.reps >= 5 ? [0, 2.5, 2.5, 5, 5, 5] : [0, 2.5, 5, 5, 7.5, 7.5];
    let top = rx.pct + bumps[Math.min(rx.sets - 1, bumps.length - 1)];
    while (top > rx.pct && targetRpe(top, rx.reps, rx.sets) > 9) top -= 2.5;
    const pcts = Array.from({ length: rx.sets }, (_, i) => Math.min(top, rx.pct + bumps[Math.min(i, bumps.length - 1)]));
    return {
      sets: pcts.map((p) => ({ load: kg(p), reps: rx.reps })),
      pcts,
      extra: `si la dernière passe à RPE ≤ 8 : une série de plus à ${fr(kg(pcts[pcts.length - 1]))} kg`,
    };
  }
  return { sets: Array.from({ length: rx.sets }, () => ({ load: kg(rx.pct), reps: rx.reps })), pcts: Array(rx.sets).fill(rx.pct) };
}

/** « 130 kg » si toutes pareilles, sinon « 130 → 140 kg ». */
export function loadsLabel(sets: SetRx[]): string {
  const loads = sets.map((s) => s.load).filter((x): x is number => !!x);
  if (!loads.length) return "";
  const lo = Math.min(...loads), hi = Math.max(...loads);
  return lo === hi ? `${fr(lo)} kg` : `${fr(lo)} → ${fr(hi)} kg`;
}

export const fmtRpe = (r: number) => (r >= 10 ? "10" : `${fr(r)}–${fr(Math.min(10, r + 1))}`);

/** Montée en charge vers la première série de travail (kg). */
export function warmupLadder(firstLoad: number, pct: number): { load: number; reps: number }[] {
  const steps: [number, number][] = pct >= 80
    ? [[0.5, 5], [0.65, 3], [0.8, 2], [0.9, 1]]
    : pct >= 65 ? [[0.55, 5], [0.7, 3], [0.85, 2]] : [[0.6, 5], [0.8, 3]];
  const out = steps.map(([f, reps]) => ({ load: Math.max(20, roundTo(firstLoad * f)), reps }));
  return out.filter((x, i) => x.load < firstLoad && (i === 0 || x.load !== out[i - 1].load));
}
