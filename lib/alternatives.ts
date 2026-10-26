// « Lancer une autre » : 3 séances de rechange cohérentes avec le programme, les objectifs (Paris duo, Madrid)
// et ce qui a déjà été chargé dans la semaine (on n'enchaîne pas deux jours sur le même groupe musculaire).

import { addDays, weekday } from "./dates";
import { pctLoad } from "./calc";
import { sessionFor, type PlanItem, type PlanSession } from "./program";
import type { AppData, Override, SessionKind } from "./types";
import { BENCHMARKS, FINISH_ENGINE, METCONS_X, wodItem, type Wod } from "./wods";

type Group = "jambes" | "haut" | "dos" | "course" | "moteur";

/** Groupes sollicités par une séance (prévue ou faite). */
function groupsOf(s: PlanSession): Group[] {
  const t = `${s.title} ${s.sections.map((x) => `${x.title} ${x.items.map((i) => `${i.name} ${(i.steps ?? []).map((st) => st.name).join(" ")}`).join(" ")}`).join(" ")}`.toLowerCase();
  const g = new Set<Group>();
  if (s.kind === "foot" || /squat|fente|bas du corps|wall ball|sandbag/.test(t)) g.add("jambes");
  if (/deadlift|soulevé|postérieure|hip thrust|good morning|swing/.test(t)) g.add("dos");
  if (/jerk|press|bench|haut du corps|traction|dips|pompes|ground to overhead/.test(t)) g.add("haut");
  if (s.kind === "foot" || /course|km|footing|run|brick/.test(t)) g.add("course");
  if (/zone 2|rameur|ski|metcon|wod|emom|amrap|burpee/.test(t)) g.add("moteur");
  if (/metcon x/.test(t)) { g.add("jambes"); g.add("haut"); }
  return [...g];
}

export interface Alternative {
  id: string;
  title: string;
  why: string;
  kind: SessionKind;
  durationMin: number;
  sections: { title: string; items: PlanItem[] }[];
}

const z2 = (data: AppData) => {
  const m = data.settings.fcMax;
  return m ? ` (${Math.round(m * 0.6)}–${Math.round(m * 0.7)} bpm)` : "";
};

/** Charge des jours autour : hier, demain, et le total de la semaine. */
function context(data: AppData, date: string) {
  const yest = sessionFor(data, addDays(date, -1));
  const tomo = sessionFor(data, addDays(date, 1));
  const monday = addDays(date, 1 - weekday(date));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter((d) => d !== date).map((d) => sessionFor(data, d));
  const count = (g: Group) => week.filter((s) => groupsOf(s).includes(g)).length;
  const near = new Set<Group>([...groupsOf(yest), ...groupsOf(tomo)]);
  return { yest, tomo, near, count };
}

const MOBILITY: PlanItem[] = [
  { name: "Thoracique + épaules overhead", detail: "8 min" },
  { name: "Hanches : 90/90, couch stretch", detail: "6 min" },
  { name: "Chevilles + squat profond", detail: "6 min" },
];

export function alternatives(data: AppData, date: string): Alternative[] {
  const planned = sessionFor(data, date);
  const kit = { db: data.settings.dbKg, sb: data.settings.sandbagKg };
  const { yest, tomo, near, count } = context(data, date);
  const kg = (key: "s2oh" | "squat" | "deadlift", pct: number) => pctLoad(data.maxes, key, pct);
  const lbl = (n?: number) => (n ? ` · ${String(n).replace(".", ",")} kg` : "");
  const out: Alternative[] = [];
  const nearTxt = [yest.kind !== "repos" ? `${yest.title.toLowerCase()} hier` : "", tomo.kind !== "repos" ? `${tomo.title.toLowerCase()} demain` : ""].filter(Boolean).join(", ");

  // 1) Force sur le groupe le moins chargé de la semaine et pas sollicité hier / demain
  const mine = new Set(groupsOf(planned));
  // jamais le même groupe que la séance prévue : on propose autre chose
  const legsFree = !near.has("jambes") && !near.has("dos") && !mine.has("jambes") && !mine.has("dos");
  const upperFree = !near.has("haut") && !mine.has("haut");
  if (legsFree && (count("jambes") <= count("haut") || !upperFree)) {
    out.push({ id: "force-bas", kind: "force", durationMin: 60, title: "Force bas du corps express",
      why: `Jambes au repos hier et demain${nearTxt ? ` (${nearTxt})` : ""} : bon jour pour charger le squat.`,
      sections: [
        { title: "Échauffement", items: [{ name: "Hanches et chevilles : 90/90, genou au mur", detail: "5 min" }] },
        { title: "Force", items: [
          { name: "Back squat", detail: "5 × 3 · 80 % · repos 2 min 30", load: kg("squat", 80), liftKey: "squat", sets: 5, reps: 3 },
          { name: "Soulevé de terre roumain", detail: `3 × 8${lbl(kg("deadlift", 50))} · repos 90 s`, sets: 3 },
        ] },
        { title: "WOD", items: [wodItem(METCONS_X[3], kit)] },
      ] });
  } else if (upperFree) {
    out.push({ id: "force-haut", kind: "force", durationMin: 60, title: "Force haut du corps express",
      why: `Jambes déjà sollicitées${nearTxt ? ` (${nearTxt})` : ""} : on travaille le haut, ton S2OH et le bench du Metcon X.`,
      sections: [
        { title: "Technique", items: [{ name: "Drills jerk", detail: "6 min : dip & drive, réception" }] },
        { title: "Force", items: [
          { name: "Push jerk", detail: "5 × 2 · 80 % · repos 2 min", load: kg("s2oh", 80), liftKey: "s2oh", sets: 5, reps: 2 },
          { name: "Tractions strictes", detail: "4 × 6 · repos 90 s", sets: 4 },
        ] },
        { title: "WOD", items: [wodItem({ id: "alt-up", name: "WOD · haut du corps", format: "AMRAP 10 min",
          stimulus: "Pas d'échec : 2 reps en réserve.",
          steps: (k) => [
            { name: "DB bench press", detail: `12 · ${k.db} kg` },
            { name: "DB ground to overhead", detail: `10 · ${k.db} kg` },
            { name: "Pompes", detail: "10" },
          ] }, kit)] },
      ] });
  }

  // 2) Un benchmark / metcon qui épargne les groupes chargés autour
  const legsBusy = near.has("jambes") || near.has("course") || mine.has("jambes");
  const upperBusy = near.has("haut") || mine.has("haut");
  const [benchId, why] = legsBusy && !upperBusy
    ? ["cindy", "Épargne les jambes chargées autour : endurance musculaire du haut du corps au poids du corps."]
    : upperBusy && !legsBusy
      ? ["karen", "Épargne les épaules : les jambes en endurance, le cœur du Metcon X."]
      : legsBusy && upperBusy
        ? ["", ""]
        : ["helen", "Course + kettlebell + tirage : un repère sur ton moteur hybride."];
  const bench: Wod = BENCHMARKS.find((b) => b.id === benchId) ?? BENCHMARKS[0];
  if (!benchId) {
    // tout le corps est chargé autour : récupération active plutôt qu'un WOD
    out.push({ id: "mobilite", kind: "mobilite", durationMin: 40, title: "Mobilité + gainage",
      why: "Gros jours autour : on récupère en gardant le corps actif, sans fatigue.",
      sections: [
        { title: "Mobilité (25 min)", items: [...MOBILITY, { name: "Épaules : dislocations bâton + étirement dorsaux", detail: "2 × 10 + 1 min/côté" }] },
        { title: "Gainage", items: [{ name: "Gainage : planche, hollow, side plank", detail: "3 tours de 40 s, repos 30 s" }] },
      ] });
  } else out.push({ id: "benchmark", kind: "mixte", durationMin: 45, title: bench.name.replace("Benchmark · ", "Benchmark : "),
    why,
    sections: [
      { title: "Échauffement (12 min)", items: [
        { name: "Rameur ou SkiErg facile", detail: "6 min" },
        { name: "Mouvements du WOD à vide", detail: "2 tours de 5 reps" },
      ] },
      { title: "Benchmark", items: [wodItem(bench, kit)] },
      { title: "Retour au calme", items: [{ name: "Retour au calme + mobilité", detail: "8 min" }] },
    ] });

  // 3) Moteur : course si peu de course dans la semaine, sinon zone 2 mixte + mobilité
  if (count("course") < 2 && !near.has("course")) {
    out.push({ id: "course", kind: "endurance", durationMin: 50, title: "Course : 6 × 400 m",
      why: "Peu de course cette semaine : de la vitesse pour le 3 km de l'Endurance.",
      sections: [
        { title: "Échauffement", items: [{ name: "Footing + gammes", detail: "12 min" }, { name: "Gammes + 3 lignes droites", detail: "5 min" }] },
        { title: "Intervalles", items: [{ name: "400 m allure 3 km et un peu plus vite", detail: "6 × 400 m · récup 1 min 30 trot", sets: 6 }] },
        { title: "Finisher", items: [wodItem(FINISH_ENGINE[1], kit)] },
      ] });
  } else {
    out.push({ id: "z2", kind: "endurance", durationMin: 60, title: "Zone 2 mixte + mobilité",
      why: "Semaine déjà chargée : on construit le moteur sans fatigue musculaire.",
      sections: [
        { title: "Cardio", items: [
          { name: "Rameur zone 2", detail: `15 min${z2(data)}` },
          { name: "SkiErg zone 2", detail: `10 min${z2(data)}` },
          { name: "Vélo ou course zone 2", detail: `15 min${z2(data)}` },
        ] },
        { title: "Mobilité (20 min)", items: MOBILITY },
      ] });
  }

  // jamais la même chose que la séance prévue
  return out.filter((a) => a.title !== planned.title).slice(0, 3);
}

export function toOverride(a: Alternative): Override {
  return {
    title: a.title, focus: a.why, kind: a.kind, durationMin: a.durationMin,
    items: a.sections.flatMap((s) => s.items).map((i) => ({ name: i.name, detail: i.detail })),
    sections: a.sections, reason: `Séance de rechange : ${a.why}`,
  };
}
