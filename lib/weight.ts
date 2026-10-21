// Suivi du poids : une pesée par semaine (le matin, à jeun, même balance).

import { addDays, diffDays, weekday } from "./dates";
import type { AppData } from "./types";

export const WEEKDAYS = ["", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

export function weighDay(data: AppData): number {
  return data.settings.weighDay ?? 1;
}

export function weighLog(data: AppData) {
  return [...data.profile.weightLog].sort((a, b) => a.date.localeCompare(b.date));
}

/** Dernier jour de pesée prévu (aujourd'hui inclus). */
export function lastWeighDay(data: AppData, today: string): string {
  const back = (weekday(today) - weighDay(data) + 7) % 7;
  return addDays(today, -back);
}

/** La pesée de la semaine est-elle à faire ? (rien noté depuis le dernier jour de pesée) */
export function weighDue(data: AppData, today: string): boolean {
  const since = lastWeighDay(data, today);
  return !data.profile.weightLog.some((w) => w.date >= since && w.date <= today);
}

/** La carte de pesée de l'accueil : seulement le jour de pesée, et tant que rien n'est noté (ni les 3 jours d'avant). */
export function weighCardDue(data: AppData, today: string): boolean {
  if (weekday(today) !== weighDay(data)) return false;
  const from = addDays(today, -3);
  return !data.profile.weightLog.some((w) => w.date >= from && w.date <= today);
}

export interface WeightStats {
  log: { date: string; kg: number }[];
  last: { date: string; kg: number };
  first: { date: string; kg: number };
  delta4w: number | null;     // évolution sur ~4 semaines
  perWeek: number | null;     // tendance kg/semaine (régression sur 8 semaines)
  min: number;
  max: number;
}

export function weightStats(data: AppData, today: string): WeightStats | null {
  const log = weighLog(data).filter((w) => w.date <= today);
  if (!log.length) return null;
  const last = log[log.length - 1];
  const ref = [...log].reverse().find((w) => diffDays(w.date, last.date) >= 21);
  const recent = log.filter((w) => diffDays(w.date, last.date) <= 56);
  let perWeek: number | null = null;
  if (recent.length >= 3) {
    const xs = recent.map((w) => diffDays(recent[0].date, w.date) / 7), ys = recent.map((w) => w.kg);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length, my = ys.reduce((a, b) => a + b, 0) / ys.length;
    const num = xs.reduce((t, x, i) => t + (x - mx) * (ys[i] - my), 0), den = xs.reduce((t, x) => t + (x - mx) ** 2, 0);
    perWeek = den ? Math.round((num / den) * 100) / 100 : null;
  }
  return {
    log, last, first: log[0],
    delta4w: ref ? Math.round((last.kg - ref.kg) * 10) / 10 : null,
    perWeek,
    min: Math.min(...log.map((w) => w.kg)),
    max: Math.max(...log.map((w) => w.kg)),
  };
}

export function addWeight(d: AppData, date: string, kg: number): AppData {
  const weightLog = [...d.profile.weightLog.filter((w) => w.date !== date), { date, kg }].sort((a, b) => a.date.localeCompare(b.date));
  const latest = weightLog[weightLog.length - 1];
  return { ...d, profile: { ...d.profile, weightLog, weightKg: latest.kg }, deleted: d.deleted?.filter((x) => x !== `w:${date}`) };
}
