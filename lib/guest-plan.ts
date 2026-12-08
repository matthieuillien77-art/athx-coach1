// Programme d'un profil invité : le coach écrit une semaine type et une règle par semaine (séries en plus,
// RPE visé, semaine allégée) ; l'appli en déduit chaque séance, jour après jour. Les charges suivent les
// perfs notées : le 1RM estimé de la dernière série du même exercice donne la charge du jour pour le RPE visé.

import { addDays, diffDays, mondayOf, weekday } from "./dates";
import { estimateSet, loadForTarget } from "./estimate";
import { normName } from "./exercises";
import type { Block, PlanItem, PlanSession } from "./program";
import type { AppData, CoachPlan, GuestBlockDef, GuestExercise } from "./types";

type StoredBlock = CoachPlan["blocs"][number];

export const blockEnd = (b: StoredBlock) => addDays(b.start, Math.max(1, b.progression.length) * 7 - 1);

/** Les blocs du programme, au format des blocs de l'appli (page Programme, accueil). */
export function guestBlocks(plan: CoachPlan | undefined, today: string): Block[] {
  if (!plan?.blocs.length) {
    // pas encore de programme : un bloc d'attente pour que les écrans tiennent debout
    const start = mondayOf(today);
    return [{ id: "g0", name: "Avant ton programme", type: "tests", start, end: addDays(start, 27), cycle: 1, deloadWeeks: [], goal: "Réponds au questionnaire : le coach écrit ton programme." }];
  }
  return plan.blocs.map((b, i) => ({
    id: `g${i}`, name: b.nom, type: b.type, start: b.start, end: blockEnd(b), cycle: 1,
    deloadWeeks: b.progression.map((w, k) => (w.allegee ? k + 1 : 0)).filter(Boolean),
    goal: b.objectif,
  }));
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const rest = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60}` : ""}` : `${s} s`);
const round = (kg: number) => (kg >= 20 ? Math.round(kg / 2.5) * 2.5 : Math.round(kg));

/** Dernière série notée de cet exercice avant la date (exercices libres et lifts suivis). */
function lastSet(data: AppData, name: string, date: string) {
  const k = normName(name).toLocaleLowerCase("fr-FR");
  const same = (n?: string) => !!n && normName(n).toLocaleLowerCase("fr-FR") === k;
  const ex = data.exPerfs.filter((p) => same(p.name) && p.load && p.reps && p.date < date)
    .map((p) => ({ date: p.date, load: p.load!, reps: p.reps!, rpe: p.rpe }));
  const lifts = data.perfs.filter((p) => same(p.note) && p.date < date).map((p) => ({ date: p.date, load: p.load, reps: p.reps, rpe: p.rpe }));
  const all = [...ex, ...lifts].sort((a, b) => b.date.localeCompare(a.date) || b.load - a.load);
  return all[0];
}

function item(data: AppData, e: GuestExercise, w: GuestBlockDef["progression"][number] | undefined, date: string): PlanItem {
  const counted = e.series > 0 && e.reps > 0;
  const sets = counted ? clamp(e.series + (w?.series_en_plus ?? 0), 1, 10) : undefined;
  const rpe = e.rpe > 0 ? clamp(e.rpe + (w?.rpe_en_plus ?? 0), 5, 9.5) : undefined;
  const parts: string[] = [];
  if (counted) parts.push(`${sets} × ${e.reps}`);
  if (rpe) parts.push(`RPE ${fr(rpe)}`);
  if (counted && e.repos_s > 0) parts.push(`repos ${rest(e.repos_s)}`);
  if (e.detail) parts.push(e.detail);
  const it: PlanItem = { name: e.nom, detail: parts.join(" · "), sets, reps: counted ? e.reps : undefined, rpeTarget: rpe };
  if (e.consigne) it.coachNote = e.consigne;
  // charge du jour : d'après la dernière série notée et le RPE visé
  const last = counted ? lastSet(data, e.nom, date) : undefined;
  if (last && rpe) {
    const e1 = estimateSet({ id: "", date: last.date, key: "squat", load: last.load, reps: last.reps, rpe: last.rpe, e1rm: 0, source: "manuel" }, last.date).e1rm;
    const kg = round(loadForTarget(e1, e.reps, rpe));
    if (kg > 0) {
      it.load = kg;
      const d = new Date(`${last.date}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
      it.coachNote = `${fr(kg)} kg d'après ta dernière série (${fr(last.load)} kg × ${last.reps}${last.rpe ? ` à RPE ${fr(last.rpe)}` : ""}, ${d}).${e.consigne ? ` ${e.consigne}` : ""}`;
    }
  }
  return it;
}

const restDay = (date: string, focus: string): PlanSession => ({
  date, title: "Repos", kind: "repos", durationMin: 0, focus,
  sections: [{ title: "Si tu as envie de bouger", items: [
    { name: "Marche dehors", detail: "20 à 30 min, tranquille" },
    { name: "Mobilité : hanches, dos, épaules", detail: "10 min" },
  ] }],
});

/** Séance d'un profil invité pour ce jour. */
export function guestSession(data: AppData, date: string, blocks: Block[]): PlanSession {
  const plan = data.coachPlan;
  if (!plan?.blocs.length) {
    return { ...restDay(date, "Ton programme n'existe pas encore : réponds au questionnaire, le coach l'écrit pour toi."), title: "Programme à créer" };
  }
  const i = plan.blocs.findIndex((b) => date >= b.start && date <= blockEnd(b));
  if (i < 0) {
    return date < plan.blocs[0].start
      ? restDay(date, `Ton programme commence le ${new Date(`${plan.blocs[0].start}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })}. D'ici là : marche, sommeil, et les repères à mesurer.`)
      : { ...restDay(date, "Ton bloc est terminé. Va dans Programme : le coach prépare le suivant d'après ce que tu as fait."), title: "Bloc terminé" };
  }
  const b = plan.blocs[i];
  const week = Math.floor(diffDays(b.start, date) / 7) + 1;
  const rule = b.progression[week - 1];
  const block = blocks.find((x) => x.start === b.start);
  const def = b.semaine_type.find((s) => s.jour === weekday(date));
  if (!def || def.type === "repos") {
    return { ...restDay(date, def?.objectif || "Jour de repos : la progression se fait aussi pendant la récupération."), block, week, deload: rule?.allegee };
  }
  return {
    date, title: def.titre, kind: def.type, durationMin: def.duree_min,
    // la consigne de la semaine parle des séries : seulement pour les séances qui en ont
    focus: [def.objectif, def.sections.some((x) => x.exercices.some((e) => e.series > 0)) && rule?.consigne ? `Cette semaine : ${rule.consigne}` : ""]
      .filter(Boolean).join(" "),
    sections: def.sections.map((s) => ({ title: s.titre, items: s.exercices.map((e) => item(data, e, rule, date)) })),
    block, week, deload: rule?.allegee,
  };
}
