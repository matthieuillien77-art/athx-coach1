"use client";

// Profil invité : demande au coach le programme (après le questionnaire) puis chaque bloc suivant.

import { addDays, weekday } from "./dates";
import type { BlocResult, ProgrammeResult } from "./coach-schemas";
import { blockEnd } from "./guest-plan";
import { daysOf, forCoach, type Answers } from "./questionnaire";
import { getData, update } from "./store";
import type { AppData, CoachPlan, GuestBlockDef } from "./types";

/** Le programme commence le lundi qui vient (aujourd'hui si on est lundi). */
export function programmeStart(today: string): string {
  const wd = weekday(today);
  return wd === 1 ? today : addDays(today, 8 - wd);
}

/** Garde le bloc dans les clous : jours cochés seulement, 4 règles de progression. */
function tidy(b: GuestBlockDef, days: number[]): GuestBlockDef {
  const seen = new Set<number>();
  const semaine_type = b.semaine_type
    .filter((s) => (!days.length || days.includes(s.jour)) && !seen.has(s.jour) && seen.add(s.jour))
    .sort((x, y) => x.jour - y.jour);
  const base = b.progression.length ? b.progression : [{ theme: "Prise en main", allegee: false, series_en_plus: 0, rpe_en_plus: 0, consigne: "" }];
  const progression = Array.from({ length: 4 }, (_, i) => base[Math.min(i, base.length - 1)]);
  return { ...b, semaine_type, progression };
}

async function ask<T>(mode: "programme" | "bloc", text: string, context: unknown): Promise<T> {
  const res = await fetch("/api/coach", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode, text, context }),
  }).catch(() => null);
  if (!res) throw new Error("Pas de réseau : tes réponses sont gardées, réessaie quand la connexion revient.");
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 401 ? "Session expirée : reconnecte-toi avec ton code." : (j.error ?? "Le coach n'a pas pu répondre, réessaie."));
  return j.result as T;
}

/** Envoie le questionnaire au coach et enregistre le programme. */
export async function createProgramme(answers: Answers, today: string): Promise<CoachPlan> {
  const start = programmeStart(today);
  const r = await ask<ProgrammeResult>("programme", "Voici mes réponses au questionnaire : écris mon programme.", {
    aujourd_hui: today,
    debut: start,
    athlete: { prenom: String(answers.prenom ?? "") },
    jours_disponibles: daysOf(answers),
    questionnaire: forCoach(answers),
  });
  const plan: CoachPlan = {
    createdAt: Date.now(),
    start,
    resume: r.resume,
    objectif_reformule: r.objectif_reformule,
    echeance: /^\d{4}-\d{2}-\d{2}$/.test(r.echeance) ? r.echeance : undefined,
    points_de_vigilance: r.points_de_vigilance,
    principes: r.principes,
    phases: r.phases,
    reperes: r.reperes,
    blocs: [{ ...tidy(r.bloc, daysOf(answers)), start }],
  };
  const num = (v: unknown) => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : undefined; };
  update((d) => ({
    ...d,
    coachPlan: plan,
    questionnaire: { at: Date.now(), answers },
    profile: {
      ...d.profile,
      firstName: String(answers.prenom ?? d.profile.firstName),
      heightCm: num(answers.taille) ?? d.profile.heightCm,
      weightKg: num(answers.poids) ?? d.profile.weightKg,
    },
  }));
  return plan;
}

/** Ce qui a été fait pendant un bloc, pour le bilan du coach. */
function blockLog(d: AppData, from: string, to: string) {
  return {
    seances_notees: d.sessions.filter((s) => s.date >= from && s.date <= to).map((s) => ({
      date: s.date, titre: s.title, rpe: s.rpe, duree_min: s.durationMin,
      fait: s.items?.filter((i) => i.done && i.done !== "non fait").map((i) => `${i.name} : ${i.done}`),
      notes: s.notes,
    })),
    series: d.exPerfs.filter((p) => p.date >= from && p.date <= to)
      .map((p) => `${p.date} ${p.name} ${p.load ? `${p.load} kg × ` : ""}${p.reps ?? ""}${p.rpe ? ` @${p.rpe}` : ""}`),
    lifts: d.perfs.filter((p) => p.date >= from && p.date <= to).map((p) => `${p.date} ${p.note ?? p.key} ${p.load} kg × ${p.reps}${p.rpe ? ` @${p.rpe}` : ""}`),
    seances_sautees: Object.entries(d.skipped ?? {}).filter(([k, v]) => k >= from && k <= to && !v.off).map(([k, v]) => `${k} : ${v.reason}`),
  };
}

/** Le coach fait le bilan du dernier bloc et écrit le suivant. */
export async function createNextBlock(today: string): Promise<BlocResult> {
  const d = getData();
  const plan = d.coachPlan;
  if (!plan) throw new Error("Pas encore de programme.");
  const last = plan.blocs[plan.blocs.length - 1];
  const end = blockEnd(last);
  const answers = d.questionnaire?.answers ?? {};
  const r = await ask<BlocResult>("bloc", "Fais le bilan de mon dernier bloc et écris le suivant.", {
    aujourd_hui: today,
    athlete: { prenom: d.profile.firstName },
    jours_disponibles: daysOf(answers),
    questionnaire: forCoach(answers),
    programme: { objectif: plan.objectif_reformule, echeance: plan.echeance, phases: plan.phases, principes: plan.principes, blocs_faits: plan.blocs.map((b) => b.nom) },
    dernier_bloc: { nom: last.nom, objectif: last.objectif, du: last.start, au: end, semaine_type: last.semaine_type, progression: last.progression },
    ce_qui_a_ete_fait: blockLog(d, last.start, end < today ? end : today),
  });
  const start = end < today ? programmeStart(today) : addDays(end, 1);
  update((x) => x.coachPlan ? {
    ...x,
    coachPlan: { ...x.coachPlan, blocs: [...x.coachPlan.blocs, { ...tidy(r.bloc, daysOf(answers)), start, bilan: r.bilan }] },
  } : x);
  return r;
}
