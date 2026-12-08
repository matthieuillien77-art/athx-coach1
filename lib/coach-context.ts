import { addDays, dayName, mondayOf } from "./dates";
import { daysUntil, sessionFor, testComp, type PlanSession } from "./program";
import { footStats } from "./foot";
import { goalStatus, LIFTS, priorityLift } from "./progress";
import { fmtPace, fmtTime, hrZonesBpm, runPaces, runSummary } from "./run-profile";
import { exerciseStats, formatPerf } from "./exercises";
import { TESTS, formatValue } from "./tests";
import type { AppData } from "./types";
import { forCoach } from "./questionnaire";

const compact = (s: PlanSession) => ({
  date: s.date,
  jour: dayName(s.date),
  titre: s.title,
  type: s.kind,
  duree_min: s.durationMin,
  semaine_allegee: s.deload || undefined,
  modifiee: s.custom || undefined,
  contenu: s.sections.flatMap((sec) =>
    sec.items.map((i) => `${i.name} : ${i.detail}${i.load ? ` → ${i.load} kg` : ""}`),
  ),
});

/** Autre profil : son questionnaire, son programme, ses séances. Rien de la préparation ATHX. */
function guestContext(data: AppData, today: string, date: string) {
  const plan = sessionFor(data, date);
  const monday = mondayOf(date);
  const from = addDays(today, -14);
  const cp = data.coachPlan;
  return {
    aujourd_hui: `${today} (${dayName(today)})`,
    date_concernee: `${date} (${dayName(date)})`,
    athlete: { prenom: data.profile.firstName, taille_cm: data.profile.heightCm, poids_kg: data.profile.weightKg },
    questionnaire: data.questionnaire ? forCoach(data.questionnaire.answers) : "pas encore rempli",
    programme: cp ? { objectif: cp.objectif_reformule, echeance: cp.echeance, principes: cp.principes, vigilance: cp.points_de_vigilance } : "pas encore écrit",
    bloc: plan.block ? { nom: plan.block.name, semaine: plan.week, objectif: plan.block.goal } : "hors programme",
    seance_prevue_ce_jour: compact(plan),
    semaine_programme: Array.from({ length: 7 }, (_, i) => compact(sessionFor(data, addDays(monday, i)))),
    seances_14_derniers_jours: data.sessions.filter((s) => s.date >= from && s.date <= today).slice(0, 25).map((s) => ({
      date: s.date, titre: s.title, type: s.kind, duree_min: s.durationMin, rpe: s.rpe,
      fait: s.items?.filter((i) => i.done).map((i) => `${i.name} : ${i.done}`), notes: s.notes,
    })),
    exercices: exerciseStats(data).slice(0, 15).map((s) => ({ exercice: s.name, derniere: `${s.last.date} ${formatPerf(s.last)}` })),
  };
}

/** Contexte envoyé au coach : programme autour de la date, 14 derniers jours, tests, maxima. */
export function buildCoachContext(data: AppData, today: string, date: string) {
  if (data.settings.guest) return guestContext(data, today, date);
  const plan = sessionFor(data, date);
  const monday = mondayOf(date);
  const semaine = Array.from({ length: 7 }, (_, i) => compact(sessionFor(data, addDays(monday, i))));
  const prochains = Array.from({ length: 7 }, (_, i) => addDays(date, i + 1))
    .filter((d) => d < monday || d > addDays(monday, 6))
    .map((d) => compact(sessionFor(data, d)));

  const from = addDays(today, -14);
  const recentes = data.sessions
    .filter((s) => s.date >= from && s.date <= today)
    .slice(0, 25)
    .map((s) => ({
      date: s.date,
      titre: s.title,
      type: s.kind,
      source: s.source,
      duree_min: s.durationMin,
      rpe: s.rpe,
      distance_km: s.strava?.distanceM ? Math.round(s.strava.distanceM / 100) / 10 : undefined,
      fc_moy: s.strava?.avgHr,
      fait: s.items?.filter((i) => i.done).map((i) => `${i.name} : ${i.done}`),
      notes: s.notes,
    }));

  const tests = TESTS.map((t) => {
    const r = data.tests.filter((x) => x.testId === t.id).sort((a, b) => b.date.localeCompare(a.date));
    return r.length ? { test: t.name, dernier: formatValue(r[0].value, t.unit), date: r[0].date, nb: r.length } : null;
  }).filter(Boolean);

  return {
    aujourd_hui: `${today} (${dayName(today)})`,
    date_concernee: `${date} (${dayName(date)})`,
    athlete: { prenom: data.profile.firstName, taille_cm: data.profile.heightCm, poids_kg: data.profile.weightKg },
    categorie: `Individual ${data.settings.category}`,
    materiel: { halteres_kg: data.settings.dbKg, sandbag_kg: data.settings.sandbagKg },
    competitions: {
      ...(testComp(data) ? { test: { nom: `ATHX ${testComp(data)!.name}`, date: testComp(data)!.date, dans_jours: daysUntil(today, testComp(data)!.date), role: "compétition test / préparation" } } : { test: "aucune : tout est construit vers Madrid" }),
      madrid: { nom: "ATHX Madrid", date: data.settings.madridDate, dans_jours: daysUntil(today, data.settings.madridDate), role: "objectif principal" },
      note: "Paris complet en solo : pas de Paris sauf changement.",
    },
    bloc: plan.block ? { nom: plan.block.name, semaine: plan.week, objectif: plan.block.goal } : "hors programme",
    maxima_1rm_estimes_kg: data.maxes,
    objectifs_lifts: LIFTS.map(({ key, name }) => {
      const st = goalStatus(data, key, today);
      return st ? {
        lift: name, objectif_kg: st.target, echeance: st.date, max_actuel: st.current,
        statut: st.state, kg_par_semaine_necessaires: Math.round(st.neededPerWeek * 10) / 10,
        tendance_kg_par_semaine: st.trend === null ? null : Math.round(st.trend * 10) / 10,
      } : null;
    }).filter(Boolean),
    lift_prioritaire: priorityLift(data, today),
    perfs_recentes: data.perfs.filter((p) => p.date >= addDays(today, -28))
      .map((p) => `${p.date} ${p.key} ${p.load}kg×${p.reps}${p.rpe ? ` @${p.rpe}` : ""} (1RM est. ${p.e1rm})`),
    ce_que_matthieu_veut_travailler: data.ambitions || undefined,
    autres_exercices: exerciseStats(data).slice(0, 15).map((s) => ({
      exercice: s.name,
      record: s.weighted ? `1RM estimé ${s.best?.e1rm} kg` : `${s.best?.reps} reps`,
      derniere: `${s.last.date} ${formatPerf(s.last)}`,
    })),
    foot: (() => {
      const f = footStats(data, today);
      return f ? {
        habitude: "foot tous les lundis soir (match ou entraînement), compté comme la séance d'intensité du lundi",
        dernier_match: { date: f.last.date, minutes: Math.round(f.last.strava!.movingTimeS / 60), charge: f.lastLoad, charge_moyenne: f.avgLoad, fc_moy: f.last.strava!.avgHr, fc_max: f.last.strava!.maxHr },
        matchs_par_mois: f.perMonth, intensite_moy_pct_fcmax: f.avgHrPct,
      } : { habitude: "foot tous les lundis soir" };
    })(),
    course_et_cardio: (() => {
      const p = runPaces(data, today);
      const s = runSummary(data, today);
      return {
        courses_importees: s.total, km_par_semaine_4sem: s.km4, plus_longue_4sem_km: s.longest4Km,
        temps_3km_estime: p ? fmtTime(p.t3k) : null, source_estimation: p?.source,
        allures_min_km: p ? { zone2: `${fmtPace(p.easyLo)}-${fmtPace(p.easyHi)}`, seuil: fmtPace(p.seuil), allure_3km: fmtPace(p.p3k), vo2: fmtPace(p.vo2) } : null,
        zones_fc_bpm: hrZonesBpm(data),
      };
    })(),
    seance_prevue_ce_jour: compact(plan),
    semaine_programme: semaine,
    jours_suivants: prochains,
    seances_14_derniers_jours: recentes,
    tests,
  };
}
