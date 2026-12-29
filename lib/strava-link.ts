"use client";

// Rattachement automatique des activités Strava aux séances du programme.
//
// Pour chaque activité Strava récente (7 derniers jours, depuis le début du programme) :
//  - si une séance est déjà enregistrée ce jour-là (cochée, saisie ou dictée au coach) et que le sport
//    colle, on rattache l'activité à cette séance ;
//  - si rien n'est encore enregistré et que la séance prévue est de l'endurance (ou du repos actif)
//    et que le sport colle, on valide la séance avec l'activité ;
//  - sinon (séance de force, plusieurs activités, sport différent…), l'app te pose la question.
// Journée en double : chaque activité va à la séance (matin ou soir) dont le sport colle ; si les deux collent,
// l'heure de l'activité décide (avant 14 h : matin).

import { addDays, diffDays } from "./dates";
import { partLog, partSession } from "./parts";
import { sessionFor, type PlanSession } from "./program";
import { getData, uid, update } from "./store";
import type { AppData, ItemCheck, SessionKind, SessionLog } from "./types";

type Family = "cardio" | "muscu" | "souple" | "marche" | "foot";

function family(sport: string): Family {
  const s = sport.toLowerCase();
  if (s.includes("soccer") || s.includes("football")) return "foot";
  if (s.includes("weight") || s.includes("crossfit") || s.includes("workout") || s.includes("hiit")) return "muscu";
  if (s.includes("yoga") || s.includes("pilates") || s.includes("stretch")) return "souple";
  if (s === "walk" || s.includes("hike")) return "marche";
  return "cardio";
}

/** Le sport de l'activité est-il cohérent avec le type de séance prévu ? */
export function fits(kind: SessionKind, sport: string): boolean {
  const f = family(sport);
  switch (kind) {
    case "endurance": return f === "cardio";
    case "force": return f === "muscu";
    case "mixte": return f === "muscu" || f === "cardio";
    case "test": return f === "muscu" || f === "cardio";
    case "mobilite": return f === "souple" || f === "cardio";
    case "repos": return f === "marche" || f === "souple" || f === "cardio";
    case "foot": return f === "foot" || f === "cardio";
    default: return false;
  }
}

export interface LinkAsk {
  activity: SessionLog;
  plan: PlanSession;
  logged?: SessionLog;
}

const WINDOW_DAYS = 7;

function recent(d: AppData, today: string) {
  const linked = new Set(d.sessions.map((s) => s.stravaId).filter(Boolean));
  const dismissed = new Set(d.stravaDismissed ?? []);
  const from = addDays(today, -WINDOW_DAYS);
  return d.sessions.filter((s) =>
    s.source === "strava" && s.strava && !linked.has(s.strava.id) && !dismissed.has(s.strava.id)
    && s.date >= "2026-10-19" && s.date >= from && s.date <= today);
}

function markAllDone(d: AppData, plan: PlanSession): AppData["checks"] {
  const day: Record<string, ItemCheck> = { ...(d.checks[plan.date] ?? {}) };
  plan.sections.forEach((sec, si) => sec.items.forEach((it, ii) => {
    const k = it.key ?? `${si}-${ii}`;
    if (!day[k]?.skipped) day[k] = { ...(day[k] ?? {}), done: true }; // « ne pas faire » reste pas fait
  }));
  return { ...d.checks, [plan.date]: day };
}

/** Coche tous les exercices d'une séance (validée par une activité Strava, ou faite sans rien noter). */
export function markDone(date: string, plan: PlanSession) {
  update((d) => ({ ...d, checks: markAllDone(d, { ...plan, date }) }));
}

function logFromActivity(plan: PlanSession, a: SessionLog): SessionLog {
  return {
    id: uid(),
    date: plan.date,
    title: plan.title,
    kind: plan.kind,
    source: "plan",
    durationMin: a.durationMin,
    notes: `Validée avec l'activité Strava « ${a.title} ».`,
    stravaId: a.strava!.id,
    part: plan.part,
  };
}

/**
 * Séance du jour à laquelle cette activité revient : la journée, ou la partie (matin / soir) dont le sport colle
 * et qui n'a pas encore d'activité. `strict` : seulement si le sport colle (rattachement automatique).
 */
export function targetOf(d: AppData, a: SessionLog, strict = false): PlanSession | null {
  const full = sessionFor(d, a.date);
  if (!full.parts?.length) return full;
  const free = full.parts.filter((p) => !partLog(d, a.date, full, p.id)?.stravaId);
  const fit = free.filter((p) => fits(p.kind, a.strava!.sport));
  const pool = fit.length ? fit : strict ? [] : free;
  if (!pool.length) return null;
  const pm = (a.strava?.time ?? "12:00") >= "14:00";
  const p = pool.length === 1 ? pool[0] : pool.find((x) => (x.id === "soir") === pm) ?? pool[0];
  return partSession(full, p.id);
}

/** Rattache une activité à la séance du jour (création de la séance si besoin). */
function linkInto(d: AppData, a: SessionLog, plan: PlanSession): AppData {
  const logged = partLog(d, a.date, plan, plan.part);
  if (logged) {
    const next: SessionLog = { ...logged, stravaId: a.strava!.id, durationMin: logged.durationMin ?? a.durationMin };
    return { ...d, sessions: d.sessions.map((s) => (s.id === logged.id ? next : s)) };
  }
  const log = logFromActivity(plan, a);
  return {
    ...d,
    checks: plan.kind === "endurance" || plan.kind === "repos" || plan.kind === "foot" ? markAllDone(d, plan) : d.checks,
    sessions: [...d.sessions, log].sort((x, y) => y.date.localeCompare(x.date)),
  };
}

function todayStr() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}

/** Fait tous les rattachements évidents ; renvoie le nombre d'activités rattachées. */
export function autoLinkStrava(today = todayStr()): number {
  let n = 0;
  const d0 = getData();
  const cands = recent(d0, today);
  if (!cands.length) return 0;
  update((d) => {
    let next = d;
    const byDay = new Map<string, SessionLog[]>();
    for (const a of recent(d, today)) byDay.set(a.date, [...(byDay.get(a.date) ?? []), a]);
    for (const [date, acts] of byDay) {
      const full = sessionFor(next, date);
      // journée en double : chaque séance (matin, soir) cherche son activité
      const targets = full.parts?.length ? full.parts.map((p) => partSession(full, p.id)) : [full];
      for (const plan of targets) {
        const used = new Set(next.sessions.map((s) => s.stravaId).filter(Boolean));
        const ok = acts.filter((a) => !used.has(a.strava!.id) && fits(plan.kind, a.strava!.sport)
          && (!full.parts?.length || targetOf(next, a, true)?.part === plan.part));
        if (ok.length !== 1) continue; // plusieurs possibilités (ou aucune) : on demandera
        const logged = partLog(next, date, full, plan.part);
        if (logged?.stravaId) continue;
        if (logged || plan.kind === "endurance" || plan.kind === "repos" || plan.kind === "foot") {
          next = linkInto(next, ok[0], plan);
          n++;
        }
      }
    }
    return n ? next : d;
  });
  return n;
}

/** Activités pour lesquelles l'app doit te demander. */
export function linkQuestions(d: AppData, today: string): LinkAsk[] {
  const asks: LinkAsk[] = [];
  const sorted = recent(d, today)
    .sort((x, y) => (x.date === y.date ? (x.strava!.time ?? "").localeCompare(y.strava!.time ?? "") : y.date.localeCompare(x.date)));
  for (const a of sorted) {
    // séance (ou partie) déjà rattachée à une activité : les autres sont des activités en plus, comptées à part
    const plan = targetOf(d, a);
    if (!plan || plan.kind === "competition") continue;
    const logged = partLog(d, a.date, plan, plan.part);
    if (logged?.stravaId && logged.stravaId !== a.strava!.id) continue;
    asks.push({ activity: a, plan, logged });
  }
  return asks;
}

/** Rattache l'activité à la séance proposée (la partie choisie, un jour en double). */
export function acceptLink(activityId: number, part?: PlanSession["part"]) {
  update((d) => {
    const a = d.sessions.find((s) => s.strava?.id === activityId);
    if (!a) return d;
    const full = sessionFor(d, a.date);
    const plan = part ? partSession(full, part) : targetOf(d, a) ?? full;
    return linkInto(d, a, plan);
  });
}

export function dismissLink(activityId: number) {
  update((d) => ({ ...d, stravaDismissed: [...(d.stravaDismissed ?? []), activityId] }));
}

export const daysAgo = (date: string, today: string) => diffDays(date, today);
