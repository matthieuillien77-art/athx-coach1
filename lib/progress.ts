import { addDays, diffDays, mondayOf } from "./dates";
import type { AppData, LiftPerf, MaxKey, MaxPoint } from "./types";
import { estimateSet, provenMax } from "./estimate";

export const LIFTS: { key: MaxKey; name: string; short: string }[] = [
  { key: "s2oh", name: "Shoulder to overhead", short: "S2OH" },
  { key: "squat", name: "Back squat", short: "Squat" },
  { key: "deadlift", name: "Deadlift", short: "Deadlift" },
];

const round05 = (x: number) => Math.round(x * 2) / 2;

/**
 * 1RM estimé d'une série avec son RPE : on ajoute les reps « en réserve » (10 − RPE)
 * puis on applique Epley. Une seule rep à RPE 10 = la charge elle-même.
 */
export function e1rmFromSet(load: number, reps: number, rpe?: number): number {
  const rir = rpe ? Math.max(0, 10 - rpe) : 1; // sans RPE : on suppose 1 rep en réserve
  const eff = reps + rir;
  if (eff <= 1) return load;
  return Math.round(load * (1 + eff / 30) * 10) / 10;
}

export interface MaxChange {
  key: MaxKey;
  from: number;
  to: number;
  e1rm: number;
}

/**
 * Ajuste le max d'entraînement à partir des perfs d'une séance.
 * - Meilleure série du jour avec un RPE noté (6 à 10, table RPE) au-dessus du max : on monte de la moitié de l'écart.
 * - Une charge vraiment soulevée (1 à 5 reps) prouve un 1RM minimum : le max ne reste jamais en dessous,
 *   quel que soit le RPE (210 × 1 facile = au moins 210, voir provenMax).
 * - En dessous : on ne touche à rien. Une séance de volume à RPE modéré sous-estime toujours le 1RM,
 *   et un jour sans ne veut pas dire que tu as perdu de la force : seul un test fait baisser le max.
 *   (Les charges du jour suivant s'adaptent quand même au RPE, voir coach-rx.)
 */
export function applyPerfs(data: AppData, perfs: LiftPerf[], date: string) {
  const maxes = { ...data.maxes };
  const history: MaxPoint[] = [...data.maxHistory];
  const changes: MaxChange[] = [];
  for (const { key } of LIFTS) {
    const mine = perfs.filter((p) => p.key === key && p.load > 0 && p.reps <= 10);
    const best = mine.filter((p) => p.rpe !== undefined && p.rpe >= 6)
      .map((p) => ({ p, e: Math.round(estimateSet(p, date).e1rm * 2) / 2 }))
      .sort((a, b) => b.e - a.e)[0];
    const proven = provenMax(mine, key, date);
    if (!best && !proven) continue;
    const cur = maxes[key];
    let next = cur;
    if (best) next = !cur ? best.e : best.e > cur ? round05(cur + 0.5 * (best.e - cur)) : cur;
    if (proven > (next ?? 0)) next = proven;
    if (next !== undefined && next !== cur) {
      maxes[key] = next;
      history.push({ date, key, value: next });
      changes.push({ key, from: cur ?? 0, to: next, e1rm: Math.max(best?.e ?? 0, proven) });
    }
  }
  return { maxes, maxHistory: history, changes };
}

/**
 * Le max d'entraînement ne reste jamais sous ce que tes séries des 12 dernières semaines prouvent
 * (séries saisies avant cette règle, à la page Tests, au coach…). Sans effet si rien ne le dépasse.
 */
export function floorMaxes(data: AppData, today: string): AppData {
  let maxes = data.maxes;
  let maxHistory = data.maxHistory;
  for (const { key } of LIFTS) {
    const proven = provenMax(data.perfs, key, today);
    if (proven > (maxes[key] ?? 0)) {
      maxes = { ...maxes, [key]: proven };
      maxHistory = [...maxHistory, { date: today, key, value: proven }];
    }
  }
  return maxes === data.maxes ? data : { ...data, maxes, maxHistory };
}

/** Série temporelle du max d'entraînement d'un lift (historique + valeur courante). */
export function maxSeries(data: AppData, key: MaxKey): MaxPoint[] {
  const pts = data.maxHistory.filter((p) => p.key === key).sort((a, b) => a.date.localeCompare(b.date));
  // une seule valeur par jour : la dernière
  const byDay = new Map<string, MaxPoint>();
  for (const p of pts) byDay.set(p.date, p);
  return [...byDay.values()];
}

/** Tendance en kg/semaine sur les 8 dernières semaines (régression linéaire). */
export function trendPerWeek(series: MaxPoint[], today: string): number | null {
  const from = addDays(today, -56);
  const pts = series.filter((p) => p.date >= from);
  if (pts.length < 2) return null;
  const xs = pts.map((p) => diffDays(from, p.date) / 7);
  const ys = pts.map((p) => p.value);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  const num = xs.reduce((t, x, i) => t + (x - mx) * (ys[i] - my), 0);
  const den = xs.reduce((t, x) => t + (x - mx) ** 2, 0);
  return den === 0 ? null : num / den;
}

export type GoalState = "atteint" | "en-avance" | "dans-les-temps" | "en-retard" | "a-mesurer";

export interface GoalStatus {
  key: MaxKey;
  current?: number;
  target: number;
  date: string;
  weeksLeft: number;
  neededPerWeek: number; // kg/semaine pour atteindre l'objectif
  neededPct: number; // % du max par semaine
  trend: number | null;
  state: GoalState;
}

export function goalStatus(data: AppData, key: MaxKey, today: string): GoalStatus | null {
  const g = data.goals[key];
  if (!g) return null;
  const current = data.maxes[key];
  const weeksLeft = Math.max(1, diffDays(today, g.date) / 7);
  const gap = current ? g.target - current : g.target;
  const neededPerWeek = gap / weeksLeft;
  const neededPct = current ? (neededPerWeek / current) * 100 : 0;
  const series = maxSeries(data, key);
  if (current && (!series.length || series[series.length - 1].value !== current)) {
    series.push({ date: today, key, value: current });
  }
  const trend = trendPerWeek(series, today);
  let state: GoalState;
  if (!current) state = "a-mesurer";
  else if (current >= g.target) state = "atteint";
  else if (trend === null) state = neededPct <= 0.6 ? "dans-les-temps" : "en-retard";
  else if (trend >= neededPerWeek * 1.15) state = "en-avance";
  else if (trend >= neededPerWeek * 0.8) state = "dans-les-temps";
  else state = "en-retard";
  return { key, current, target: g.target, date: g.date, weeksLeft, neededPerWeek, neededPct, trend, state };
}

/**
 * Lift prioritaire : celui dont l'objectif demande la plus forte progression relative
 * par semaine (objectif non atteint). Il reçoit du volume en plus dans le programme.
 */
export function priorityLift(data: AppData, date: string): MaxKey | null {
  const candidates = LIFTS.map(({ key }) => goalStatus(data, key, date))
    .filter((s): s is GoalStatus => !!s && s.state !== "atteint" && s.state !== "a-mesurer" && s.neededPct > 0.15)
    .sort((a, b) => b.neededPct - a.neededPct);
  return candidates[0]?.key ?? null;
}

export interface WeekStat {
  monday: string;
  sessions: number;
  minutes: number;
  avgRpe: number | null;
  hard: number; // séances à RPE ≥ 8
}

export function weeklyStats(data: AppData, today: string, weeks = 12): WeekStat[] {
  const start = addDays(mondayOf(today), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, i) => {
    const monday = addDays(start, i * 7);
    const sunday = addDays(monday, 6);
    const linked = new Set(data.sessions.map((s) => s.stravaId).filter(Boolean));
    const list = data.sessions.filter((s) => s.date >= monday && s.date <= sunday && s.kind !== "repos"
      && !(s.source === "strava" && linked.has(s.strava?.id)));
    const rpes = list.map((s) => s.rpe).filter((r): r is number => typeof r === "number");
    return {
      monday,
      sessions: list.length,
      minutes: list.reduce((t, s) => t + (s.durationMin ?? 0), 0),
      avgRpe: rpes.length ? Math.round((rpes.reduce((a, b) => a + b, 0) / rpes.length) * 10) / 10 : null,
      hard: rpes.filter((r) => r >= 8).length,
    };
  });
}
