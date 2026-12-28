// Journées en double : une séance le matin, une le soir. Chacune se lance, se termine et se relie à Strava à part.
// La journée reste UN plan (mêmes coches, mêmes clés d'exercices) ; une « partie » en est une vue filtrée.

import type { PartId, PlanSession } from "./program";
import type { AppData, SessionLog } from "./types";

export const PART_LABEL: Record<PartId, string> = { matin: "Matin", soir: "Soir" };

export const isPart = (v: unknown): v is PartId => v === "matin" || v === "soir";

/** La séance d'une partie (matin ou soir). Sans partie, ou un jour simple : la journée entière. */
export function partSession(plan: PlanSession, id?: PartId | null): PlanSession {
  if (!plan.parts?.length || !id) return plan;
  const meta = plan.parts.find((p) => p.id === id) ?? plan.parts[0];
  const last = plan.parts[plan.parts.length - 1].id;
  return {
    ...plan,
    title: meta.title,
    kind: meta.kind,
    durationMin: meta.durationMin,
    focus: meta.focus ?? plan.focus,
    // une partie ajoutée en cours de route (sans étiquette) va à la dernière séance
    // « Matin · force » devient « Force » : la carte dit déjà Matin
    sections: plan.sections.filter((sec) => (sec.part ?? last) === meta.id)
      .map((sec) => ({ ...sec, title: sec.title.replace(/^(matin|soir) · (.)/i, (_, _w, c: string) => c.toUpperCase()) })),
    // le soir a sa propre option (durée) ; celle du matin règle les charges
    ...(meta.id === "soir" ? { mode: meta.mode ?? "prevu", suggest: undefined, rxCount: undefined } : {}),
    part: meta.id,
  };
}

const isLog = (s: SessionLog, date: string) => s.date === date && s.source !== "strava";

/**
 * Séance enregistrée pour cette partie. Une séance enregistrée sans partie (dictée au coach, saisie avant)
 * compte pour la première. Un jour simple : la séance du jour.
 */
export function partLog(d: AppData, date: string, plan: PlanSession, id?: PartId | null): SessionLog | undefined {
  const logs = d.sessions.filter((s) => isLog(s, date));
  if (!plan.parts?.length || !id) return logs[0];
  const mine = logs.find((s) => s.part === id);
  if (mine) return mine;
  return id === plan.parts[0].id ? logs.find((s) => !s.part) : undefined;
}

/** La partie à montrer d'abord : la première pas encore faite (sinon la dernière). */
export function nextPart(d: AppData, date: string, plan: PlanSession): PartId | undefined {
  if (!plan.parts?.length) return undefined;
  return (plan.parts.find((p) => !partLog(d, date, plan, p.id)) ?? plan.parts[plan.parts.length - 1]).id;
}

/** Journée faite : toutes ses séances enregistrées. */
export function dayDone(d: AppData, date: string, plan: PlanSession): boolean {
  if (!plan.parts?.length) return d.sessions.some((s) => isLog(s, date));
  return plan.parts.every((p) => !!partLog(d, date, plan, p.id));
}

/** Clés d'exercices de cette séance (pour ne compter que ses séries). */
export const itemKeys = (s: PlanSession): Set<string> =>
  new Set(s.sections.flatMap((sec, si) => sec.items.map((it, ii) => it.key ?? `${si}-${ii}`)));
