"use client";

// Rattachement automatique des activités Strava aux séances du programme.
//
// Pour chaque activité Strava récente (7 derniers jours, depuis le début du programme) :
//  - si une séance est déjà enregistrée ce jour-là (cochée, saisie ou dictée au coach) et que le sport
//    colle, on rattache l'activité à cette séance ;
//  - si rien n'est encore enregistré et que la séance prévue est de l'endurance (ou du repos actif)
//    et que le sport colle, on valide la séance avec l'activité ;
//  - sinon (séance de force, plusieurs activités, sport différent…), l'app te pose la question.

import { addDays, diffDays } from "./dates";
import { sessionFor, type PlanSession } from "./program";
import { getData, uid, update } from "./store";
import type { AppData, SessionKind, SessionLog } from "./types";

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
  const day: Record<string, { done: boolean }> = { ...(d.checks[plan.date] ?? {}) };
  plan.sections.forEach((sec, si) => sec.items.forEach((it, ii) => {
    const k = it.key ?? `${si}-${ii}`;
    day[k] = { ...(day[k] ?? {}), done: true };
  }));
  return { ...d.checks, [plan.date]: day };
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
  };
}

/** Rattache une activité à la séance du jour (création de la séance si besoin). */
function linkInto(d: AppData, a: SessionLog, plan: PlanSession): AppData {
  const logged = d.sessions.find((s) => s.date === a.date && s.source !== "strava");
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
      const plan = sessionFor(next, date);
      const ok = acts.filter((a) => fits(plan.kind, a.strava!.sport));
      if (ok.length !== 1) continue; // plusieurs possibilités (ou aucune) : on demandera
      const logged = next.sessions.find((s) => s.date === date && s.source !== "strava");
      if (logged?.stravaId) continue;
      if (logged || plan.kind === "endurance" || plan.kind === "repos" || plan.kind === "foot") {
        next = linkInto(next, ok[0], plan);
        n++;
      }
    }
    return n ? next : d;
  });
  return n;
}

/** Activités pour lesquelles l'app doit te demander. */
export function linkQuestions(d: AppData, today: string): LinkAsk[] {
  return recent(d, today)
    .filter((a) => sessionFor(d, a.date).kind !== "competition")
    // séance déjà rattachée à une activité : les autres sont des activités en plus, comptées à part
    .filter((a) => !d.sessions.some((s) => s.date === a.date && s.source !== "strava" && s.stravaId && s.stravaId !== a.strava!.id))
    .sort((x, y) => (x.date === y.date ? (x.strava!.time ?? "").localeCompare(y.strava!.time ?? "") : y.date.localeCompare(x.date)))
    .map((a) => ({ activity: a, plan: sessionFor(d, a.date), logged: d.sessions.find((s) => s.date === a.date && s.source !== "strava") }));
}

export function acceptLink(activityId: number) {
  update((d) => {
    const a = d.sessions.find((s) => s.strava?.id === activityId);
    if (!a) return d;
    return linkInto(d, a, sessionFor(d, a.date));
  });
}

export function dismissLink(activityId: number) {
  update((d) => ({ ...d, stravaDismissed: [...(d.stravaDismissed ?? []), activityId] }));
}

export const daysAgo = (date: string, today: string) => diffDays(date, today);
