// Options d'une séance qu'on ne fait pas comme prévu : la reporter (demain, échange avec un autre jour),
// la raccourcir (version express), la remplacer par de la récup, ou la sauter (avec la raison).

import { addDays, weekday } from "./dates";
import { PROGRAM_START, sessionFor, swapOf, type PlanItem, type PlanSession } from "./program";
import { update } from "./store";
import type { AppData, Override } from "./types";

type Group = "jambes" | "haut" | "dos" | "course";

/** Groupes très sollicités par une séance (pour éviter deux jours de suite sur les mêmes). */
export function heavyGroups(s: PlanSession): Group[] {
  if (s.kind === "repos" || s.kind === "mobilite") return [];
  const t = `${s.title} ${s.sections.map((x) => `${x.title} ${x.items.map((i) => i.name).join(" ")}`).join(" ")}`.toLowerCase();
  const g = new Set<Group>();
  if (/squat|fente|bas du corps|sandbag/.test(t) && s.kind !== "endurance") g.add("jambes");
  if (/deadlift|soulevé|postérieure|hip thrust/.test(t)) g.add("dos");
  if (/jerk|press|bench|haut du corps|traction/.test(t)) g.add("haut");
  if (s.kind === "foot" || (s.kind === "endurance" && /course|km|seuil|vo2|fartlek/.test(t))) g.add("course");
  return [...g];
}

const WD = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];
export const dayLabel = (iso: string) => { const d = new Date(`${iso}T12:00:00`); return `${WD[d.getDay()]} ${d.getDate()}`; };

const logged = (data: AppData, date: string) => data.sessions.some((s) => s.date === date && s.source !== "strava");
const started = (data: AppData, date: string) => Object.values(data.checks[date] ?? {}).some((c) => c.done || c.skipped);
const fixed = (s: PlanSession) => s.kind === "foot" || s.kind === "competition";

export interface SwapChoice { date: string; session: PlanSession; warn?: string }

/** Jours de la semaine (après aujourd'hui) avec lesquels on peut échanger la séance. */
export function swapCandidates(data: AppData, date: string): SwapChoice[] {
  const monday = addDays(date, 1 - weekday(date));
  const me = sessionFor(data, date);
  const out: SwapChoice[] = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i);
    if (d <= date || d < PROGRAM_START) continue;
    const s = sessionFor(data, d);
    if (fixed(s) || s.postponed || s.skipped || s.swappedWith || s.custom || logged(data, d) || started(data, d)) continue;
    // après l'échange : la séance d'aujourd'hui tombe le jour d, entourée de d-1 et d+1
    const around = [addDays(d, -1), addDays(d, 1)].filter((x) => x !== date).map((x) => sessionFor(data, x));
    const mine = heavyGroups(me);
    const clash = around.find((a) => heavyGroups(a).some((g) => mine.includes(g)));
    const warn = clash ? `${heavyGroups(clash).filter((g) => mine.includes(g)).join(" et ")} deux jours de suite (avec ${dayLabel(clash.date)})` : undefined;
    out.push({ date: d, session: s, warn });
  }
  return out;
}

const now = () => Date.now();

export function swapDays(a: string, b: string) {
  update((d) => ({ ...d, swaps: { ...(d.swaps ?? {}), [a]: { with: b, at: now() }, [b]: { with: a, at: now() } } }));
}

/**
 * Échange libre depuis la liste de la semaine : pourquoi ce jour ne peut pas bouger (null s'il peut).
 * Le foot et les jours de repos peuvent s'échanger ; pas une compétition, ni une séance faite, commencée ou déjà adaptée.
 */
export function swapBlocked(data: AppData, date: string, today: string): string | null {
  if (date < today || date < PROGRAM_START) return "passé";
  if (logged(data, date)) return "faite";
  if (started(data, date)) return "commencée";
  const s = sessionFor(data, date);
  if (s.kind === "competition") return "compétition";
  if (s.postponed || s.movedFrom) return "décalée";
  if (s.skipped) return "sautée";
  if (s.custom) return "adaptée";
  return null;
}

/** Ce que l'échange de a et b crée comme enchaînements lourds qui n'existaient pas avant. */
export function swapWarning(data: AppData, a: string, b: string): string | undefined {
  const sa = sessionFor(data, a), sb = sessionFor(data, b);
  const before = (d: string) => sessionFor(data, d);
  const after = (d: string) => (d === a ? sb : d === b ? sa : sessionFor(data, d));
  const pairs = [...new Set([a, b].flatMap((d) => [addDays(d, -1), d]))].sort();
  const out: string[] = [];
  for (const x of pairs) {
    const y = addDays(x, 1);
    const common = (get: (d: string) => PlanSession) => {
      const g = heavyGroups(get(y));
      return heavyGroups(get(x)).filter((v) => g.includes(v));
    };
    const old = common(before);
    const fresh = common(after).filter((g) => !old.includes(g));
    if (fresh.length) out.push(`${fresh.join(" et ")} deux jours de suite (${dayLabel(x)} et ${dayLabel(y)})`);
  }
  return out.length ? out.join(" ; ") : undefined;
}

export function unswap(data: AppData, date: string) {
  const other = swapOf(data, date);
  update((d) => {
    const swaps = { ...(d.swaps ?? {}) };
    for (const k of [date, other].filter(Boolean) as string[]) if (swaps[k]) swaps[k] = { ...swaps[k], off: true, at: now() };
    return { ...d, swaps };
  });
}

export function skipDay(date: string, reason: string) {
  update((d) => ({ ...d, skipped: { ...(d.skipped ?? {}), [date]: { reason, at: now() } } }));
}

export function unskip(date: string) {
  update((d) => {
    const cur = d.skipped?.[date];
    if (!cur) return d;
    return { ...d, skipped: { ...(d.skipped ?? {}), [date]: { ...cur, off: true, at: now() } } };
  });
}

export function setOverride(date: string, o: Override) {
  update((d) => ({ ...d, overrides: { ...d.overrides, [date]: o } }));
}

// ── Version express ────────────────────────────────────────────

const WARM = /échauffement|avant|activation/i;
const SIDE = /gainage|mobilit|finisher|accessoire|bonus|retour au calme|après|recharge|relâcher|récupérer|bouger/i;
const WOD = /wod|metcon|benchmark/i;

/** Une série de moins (jamais sous 2), cardio un peu plus court. */
function trim(it: PlanItem): PlanItem {
  let detail = it.detail.replace(/^(\d+)\s*×/, (m, n) => (Number(n) >= 3 ? `${Number(n) - 1} ×` : m));
  detail = detail.replace(/^(\d+)\s*min\b/, (m, n) => (Number(n) > 20 ? `${Math.max(20, Math.round((Number(n) * 0.6) / 5) * 5)} min` : m));
  const sets = it.sets && it.sets >= 3 ? it.sets - 1 : it.sets;
  const rx = it.rx && it.rx.sets >= 3 ? { ...it.rx, sets: it.rx.sets - 1 } : it.rx;
  return { ...it, detail, sets, rx, setPlan: undefined, key: undefined, steps: undefined, circuit: undefined, fromDetail: undefined };
}

const clean = (it: PlanItem): PlanItem => ({ ...it, key: undefined, steps: undefined, circuit: undefined, fromDetail: undefined });

/** L'essentiel de la séance en ~35 min : échauffement court, le travail principal, le WOD s'il est court. */
export function expressOf(s: PlanSession): Override | null {
  if (s.kind === "repos" || s.kind === "foot" || s.kind === "competition" || s.kind === "test") return null;
  const sections: Override["sections"] = [];
  const warm = s.sections.find((x) => WARM.test(x.title));
  if (warm?.items[0]) {
    const w = warm.items[0];
    sections.push({ title: "Échauffement court", items: [{ ...clean(w), detail: w.detail.replace(/^\d+\s*min/, (m) => (parseInt(m) > 8 ? "8 min" : m)) }] });
  }
  const main = s.sections.filter((x) => !WARM.test(x.title) && !SIDE.test(x.title) && !WOD.test(x.title));
  const first = main.find((x) => x.items.some((i) => i.priority)) ?? main[0];
  if (first) {
    const work = first.items.filter((i) => !i.warmup);
    const keep = new Set(work.slice(0, s.kind === "force" ? 2 : 1));
    // la montée en charge qui précède les exos gardés
    const items = first.items.filter((i) => keep.has(i) || (i.warmup && first.items.indexOf(i) < first.items.indexOf(work[0]))).map((i) => (i.warmup ? clean(i) : trim(i)));
    sections.push({ title: first.title, items });
  }
  const wod = s.sections.find((x) => WOD.test(x.title));
  const wodItem = wod?.items[0];
  const wodMin = Number(wodItem?.detail.match(/(?:AMRAP|EMOM|cap)\s*(\d+)\s*min/i)?.[1] ?? 99);
  if (wod && wodItem && wodMin <= 12) sections.push({ title: wod.title, items: [{ ...wodItem, key: undefined, fromDetail: undefined }] });
  if (!sections.some((x) => x.title !== "Échauffement court")) return null;
  return {
    title: `Express · ${s.title}`,
    focus: "L'essentiel de la séance en 35 minutes : échauffement court, le travail principal, une série de moins.",
    kind: s.kind,
    durationMin: Math.min(35, s.durationMin || 35),
    items: [],
    sections,
    reason: "Version express de la séance prévue (manque de temps).",
  };
}

/** Récupération active à la place de la séance : bouger doucement + mobilité. */
export function recoveryOf(s: PlanSession): Override {
  return {
    title: "Récup active",
    focus: `À la place de « ${s.title} » : on bouge sans fatigue pour être frais demain.`,
    kind: "mobilite",
    durationMin: 30,
    items: [],
    sections: [
      { title: "Bouger (15 min)", items: [{ name: "Marche, vélo ou rameur très facile", detail: "15 min · zone 1, tu peux parler sans effort" }] },
      { title: "Mobilité (15 min)", items: [
        { name: "Hanches : 90/90, couch stretch", detail: "6 min" },
        { name: "Thoracique + épaules overhead", detail: "8 min" },
      ] },
    ],
    reason: "Récup active à la place de la séance prévue.",
  };
}

/** Séance d'hier pas faite (même semaine) : on propose de la caser aujourd'hui, de la valider ou de la sauter. */
export function missedYesterday(data: AppData, today: string): PlanSession | null {
  const y = addDays(today, -1);
  if (y < PROGRAM_START) return null;
  const s = sessionFor(data, y);
  if (s.kind === "repos" || s.kind === "competition" || s.postponed || s.skipped) return null;
  if (logged(data, y) || started(data, y)) return null;
  if (data.sessions.some((x) => x.date === y && x.source === "strava")) return null; // une activité ce jour-là : sans doute faite
  return s;
}

/** Hier est dans la même semaine que aujourd'hui (on ne décale pas d'une semaine sur l'autre). */
export const sameWeek = (a: string, b: string) => addDays(a, 1 - weekday(a)) === addDays(b, 1 - weekday(b));

/** Option de la séance du jour : allégée, prévue ou en forme (les charges se recalculent tout de suite). */
export function setDayMode(date: string, mode: "leger" | "prevu" | "fort") {
  update((d) => ({ ...d, dayMode: { ...(d.dayMode ?? {}), [date]: { mode, at: Date.now() } } }));
}
