import { addDays, diffDays, toDate, weekday } from "./dates";
import { pctLoad } from "./calc";
import { priorityLift } from "./progress";
import { fmtPace, hrZonesBpm, runPaces } from "./run-profile";
import type { AppData, MaxKey, SessionKind } from "./types";

// ─────────────────────────────────────────────────────────────
// Périodisation : Paris (14 février 2027) puis Madrid (mi-mai 2027)
// ─────────────────────────────────────────────────────────────

export type BlockType =
  | "tests"
  | "accumulation"
  | "intensification"
  | "specifique"
  | "affutage"
  | "recuperation";

export interface Block {
  id: string;
  name: string;
  type: BlockType;
  start: string;
  end: string;
  cycle: 1 | 2;
  deloadWeeks: number[];
  goal: string;
}

export const BLOCKS: Block[] = [
  {
    id: "b0", name: "Tests et remise en route", type: "tests", cycle: 1,
    start: "2026-10-19", end: "2026-11-01", deloadWeeks: [],
    goal: "Mesurer tes vrais chiffres sur les trois épreuves, technique jerk et SkiErg.",
  },
  {
    id: "b1", name: "Accumulation", type: "accumulation", cycle: 1,
    start: "2026-11-02", end: "2026-12-06", deloadWeeks: [5],
    goal: "Volume : force à 70-77,5 %, beaucoup de zone 2, séries longues.",
  },
  {
    id: "b2", name: "Intensification", type: "intensification", cycle: 1,
    start: "2026-12-07", end: "2027-01-17", deloadWeeks: [3],
    goal: "Intensité : force à 82,5-92,5 %, seuil et VO2max, morceaux de Metcon X.",
  },
  {
    id: "b3", name: "Spécifique Paris", type: "specifique", cycle: 1,
    start: "2027-01-18", end: "2027-02-07", deloadWeeks: [],
    goal: "Une simulation complète par semaine, montées de charges, pacing.",
  },
  {
    id: "b4", name: "Affûtage Paris", type: "affutage", cycle: 1,
    start: "2027-02-08", end: "2027-02-14", deloadWeeks: [1],
    goal: "Volume divisé par deux, intensité conservée. Compétition dimanche.",
  },
  {
    id: "b5", name: "Récupération", type: "recuperation", cycle: 2,
    start: "2027-02-15", end: "2027-02-28", deloadWeeks: [1, 2],
    goal: "Actif léger, débrief chiffré de Paris.",
  },
  {
    id: "b6", name: "Accumulation 2", type: "accumulation", cycle: 2,
    start: "2027-03-01", end: "2027-03-28", deloadWeeks: [4],
    goal: "Priorité aux deux points faibles révélés à Paris.",
  },
  {
    id: "b7", name: "Intensification 2", type: "intensification", cycle: 2,
    start: "2027-03-29", end: "2027-04-25", deloadWeeks: [],
    goal: "Charges lourdes, intervalles durs, simulations partielles.",
  },
  {
    id: "b8", name: "Spécifique + affûtage Madrid", type: "specifique", cycle: 2,
    start: "2027-04-26", end: "2027-05-16", deloadWeeks: [3],
    goal: "Deux semaines de simulations puis affûtage.",
  },
];

export function blockFor(date: string): Block | undefined {
  return BLOCKS.find((b) => date >= b.start && date <= b.end);
}

export function weekInBlock(block: Block, date: string): number {
  return Math.floor(diffDays(block.start, date) / 7) + 1;
}

export function blockWeeks(block: Block): number {
  return Math.round((diffDays(block.start, block.end) + 1) / 7);
}

// ─────────────────────────────────────────────────────────────
// Séances
// ─────────────────────────────────────────────────────────────

export interface PlanItem {
  name: string;
  detail: string;
  load?: number;
  testId?: string;
  /** Lift de compétition suivi : la saisie charge/reps/RPE ajuste le max. */
  liftKey?: MaxKey;
  sets?: number;
  reps?: number;
  priority?: boolean;
}

export interface PlanSection {
  title: string;
  items: PlanItem[];
}

export interface PlanSession {
  date: string;
  title: string;
  focus: string;
  kind: SessionKind;
  durationMin: number;
  sections: PlanSection[];
  block?: Block;
  week?: number;
  deload?: boolean;
  custom?: boolean;
  reason?: string;
}

type Ctx = {
  data: AppData;
  block: Block;
  week: number;
  deload: boolean;
  wd: number;
  date: string;
};

const MOBILITE_QUOTIDIENNE: PlanSection = {
  title: "Mobilité quotidienne (10 min)",
  items: [
    { name: "Ouverture thoracique sur rouleau", detail: "2 min" },
    { name: "Épaules : dislocations bâton + étirement dorsaux", detail: "2 × 10 + 1 min/côté" },
    { name: "Couch stretch", detail: "1 min/côté" },
    { name: "Cheville genou au mur", detail: "2 × 10/côté" },
    { name: "Squat profond tenu", detail: "2 × 45 s" },
  ],
};

function lift(ctx: Ctx, name: string, key: MaxKey, pct: number, scheme: string, factor = 1): PlanItem {
  const load = pctLoad(ctx.data.maxes, key, pct, factor);
  const pctLabel = factor === 1 ? `${pct} %` : `${pct} % (réf. ${Math.round(factor * 100)} % du max)`;
  const m = scheme.match(/^(\d+)\s*×\s*(\d+)/);
  const tracked = factor === 1 && !name.startsWith("Front");
  return {
    name,
    detail: load ? `${scheme} · ${pctLabel}` : `${scheme} · ${pctLabel} — renseigne ton max dans Progrès`,
    load,
    liftKey: tracked ? key : undefined,
    sets: m ? Number(m[1]) : undefined,
    reps: m ? Number(m[2]) : key === "deadlift" && scheme.includes("3 reps") ? 3 : undefined,
  };
}

/** Série bonus pour le lift prioritaire (celui dont l'objectif est le plus exigeant). */
function bonus(ctx: Ctx, key: MaxKey, name: string): PlanItem[] {
  if (ctx.deload || !["accumulation", "intensification", "specifique"].includes(ctx.block.type)) return [];
  if (priorityLift(ctx.data, ctx.date) !== key) return [];
  const pct = ctx.block.type === "accumulation" ? 75 : 80;
  const item = lift(ctx, `${name} · séries bonus objectif`, key, pct, "2 × 5");
  return [{ ...item, detail: `${item.detail} · lift prioritaire pour ton objectif`, priority: true }];
}

// Paramètres de force selon le bloc et la semaine
function strengthParams(ctx: Ctx): { pct: number; scheme: string; heavy: string } {
  const { block, week, deload } = ctx;
  if (deload) return { pct: 60, scheme: "3 × 5", heavy: "léger, technique" };
  if (block.type === "accumulation") {
    const pcts = block.cycle === 1 ? [70, 72.5, 75, 77.5] : [72.5, 75, 77.5];
    return { pct: pcts[Math.min(week - 1, pcts.length - 1)], scheme: "4 × 6", heavy: "volume" };
  }
  if (block.type === "intensification") {
    const plan = block.cycle === 1
      ? [[82.5, "5 × 3"], [85, "5 × 3"], [0, ""], [87.5, "4 × 2"], [90, "4 × 2"], [92.5, "3 × 1"]]
      : [[85, "5 × 3"], [87.5, "4 × 2"], [90, "4 × 2"], [92.5, "3 × 1"]];
    const [pct, scheme] = plan[Math.min(week - 1, plan.length - 1)] as [number, string];
    return { pct, scheme, heavy: "lourd" };
  }
  if (block.type === "specifique") return { pct: 90, scheme: "3 × 2", heavy: "spécifique" };
  return { pct: 65, scheme: "3 × 5", heavy: "entretien" };
}

const REST: (ctx: Ctx) => PlanSession = (ctx) => ({
  date: ctx.date,
  title: "Repos",
  focus: "Marche, sommeil, mobilité douce. C'est ici que tu progresses.",
  kind: "repos",
  durationMin: 15,
  sections: [MOBILITE_QUOTIDIENNE],
});

// ── Bloc 0 : tests ───────────────────────────────────────────
function testsSession(ctx: Ctx): PlanSession {
  const base = { date: ctx.date, kind: "test" as SessionKind };
  const key = `${ctx.week}-${ctx.wd}`;
  const s2oh = ctx.data.maxes.s2oh;
  switch (key) {
    case "1-1":
      return {
        ...base, title: "Test Strength", durationMin: 75,
        focus: "Format compétition : 5 min S2OH, 5 min squat, puis deadlift en 2 fenêtres.",
        sections: [
          { title: "Échauffement (15 min)", items: [
            { name: "Rameur facile", detail: "5 min" },
            { name: "Mobilité épaules, hanches", detail: "5 min" },
            { name: "Barre à vide : press, push press, jerk, squat", detail: "2 tours" },
          ]},
          { title: "Tests", items: [
            { name: "1RM Shoulder to overhead", detail: "5 min, tout style", testId: "s2oh_1rm" },
            { name: "2RM Back squat", detail: "5 min", testId: "squat_2rm" },
            { name: "3RM Deadlift", detail: "2 min d'échauffement, 2 fenêtres de 1 min", testId: "deadlift_3rm" },
          ]},
        ],
      };
    case "1-2":
      return {
        ...base, kind: "mobilite", title: "Zone 2 + tests mobilité", durationMin: 60,
        focus: "Cardio facile, puis on mesure ta mobilité de départ.",
        sections: [
          { title: "Cardio", items: [{ name: "Course ou vélo zone 2", detail: "40 min, conversationnel" }] },
          { title: "Tests mobilité", items: [
            { name: "Genou au mur", detail: "cm, côté le plus faible", testId: "ankle" },
            { name: "Overhead squat au bâton", detail: "note /5", testId: "ohs" },
            { name: "Couch stretch", detail: "note /5", testId: "couch" },
          ]},
        ],
      };
    case "1-3":
      return {
        ...base, title: "Test 3 km", durationMin: 50,
        focus: "Pars à une allure que tu tiens, accélère sur le dernier kilomètre.",
        sections: [
          { title: "Échauffement", items: [
            { name: "Footing", detail: "12 min" },
            { name: "Gammes + 3 lignes droites", detail: "5 min" },
          ]},
          { title: "Test", items: [{ name: "3 km contre la montre", detail: "chrono", testId: "run_3k" }] },
          { title: "Retour au calme", items: [{ name: "Footing très lent", detail: "10 min" }] },
        ],
      };
    case "1-4":
      return {
        ...base, kind: "mobilite", title: "Technique jerk + mobilité", durationMin: 45,
        focus: "Séance légère : on installe le jerk comme une compétence.",
        sections: [
          { title: "Jerk", items: [
            { name: "Drills : dip & drive, réception split", detail: "10 min, bâton puis barre" },
            { name: "Push jerk", detail: "5 × 3 léger, réception stable", load: s2oh ? Math.round(s2oh * 0.5 / 2.5) * 2.5 : undefined },
          ]},
          MOBILITE_QUOTIDIENNE,
        ],
      };
    case "1-5":
      return {
        ...base, title: "Test SkiErg 12 min", durationMin: 50,
        focus: "Damper 5-7. Pars 2 s/500 m plus lent que ton allure cible, puis accélère.",
        sections: [
          { title: "Échauffement", items: [
            { name: "SkiErg progressif", detail: "6 min + 3 × 15 s vite" },
          ]},
          { title: "Test", items: [{ name: "SkiErg 12 min distance max", detail: "mètres", testId: "ski_12" }] },
          { title: "Jerk", items: [{ name: "Push jerk technique", detail: "10 min léger" }] },
        ],
      };
    case "1-6":
      return {
        ...base, kind: "endurance", title: "Zone 2 longue", durationMin: 60,
        focus: "Mixte, sans forcer.",
        sections: [{ title: "Cardio", items: [
          { name: "Course zone 2", detail: "30 min" },
          { name: "Rameur zone 2", detail: "15 min" },
          { name: "SkiErg zone 2", detail: "15 min" },
        ]}],
      };
    case "2-1":
      return {
        ...base, kind: "force", title: "Force modérée", durationMin: 60,
        focus: "Reprise des charges calculées sur tes tests.",
        sections: [{ title: "Force", items: [
          lift(ctx, "Back squat", "squat", 70, "4 × 5"),
          lift(ctx, "Deadlift", "deadlift", 70, "3 × 5"),
          { name: "Sandbag squats", detail: `3 × 12 · ${ctx.data.settings.sandbagKg} kg` },
          { name: "Gainage planche + hollow", detail: "3 × 45 s" },
        ]}],
      };
    case "2-2":
      return {
        ...base, title: "Test rameur + zone 2", durationMin: 55,
        focus: "Test court puis cardio facile.",
        sections: [
          { title: "Test", items: [{ name: "45 cal rameur", detail: "chrono", testId: "row_45" }] },
          { title: "Cardio", items: [{ name: "Course zone 2", detail: "30 min" }] },
        ],
      };
    case "2-3":
      return {
        ...base, kind: "force", title: "Haut du corps technique", durationMin: 60,
        focus: "Jerk, press, poussée en séries longues.",
        sections: [{ title: "Force", items: [
          lift(ctx, "Push jerk", "s2oh", 65, "5 × 3"),
          lift(ctx, "Strict press", "s2oh", 70, "4 × 6", 0.75),
          { name: "DB bench", detail: `3 × 15 · ${ctx.data.settings.dbKg} kg` },
          { name: "Tractions", detail: "4 × max − 2" },
          { name: "Rowing haltère", detail: "3 × 12/côté" },
        ]}],
      };
    case "2-4":
      return {
        ...base, kind: "endurance", title: "Zone 2", durationMin: 60,
        focus: "Récupération active avant le test Metcon X.",
        sections: [
          { title: "Cardio", items: [{ name: "Course zone 2", detail: "45 min" }] },
          MOBILITE_QUOTIDIENNE,
        ],
      };
    case "2-5":
      return {
        ...base, title: "Test Metcon X", durationMin: 60,
        focus: "Version individuelle complète, cap 25 min. Note ton chrono et tes passages.",
        sections: [
          { title: "Échauffement (15 min)", items: [
            { name: "Rameur + mouvements à vide", detail: "1 tour de chaque à 50 %" },
          ]},
          { title: "Test", items: [{ name: "Metcon X complet", detail: "chrono", testId: "metconx" }] },
        ],
      };
    case "2-6":
      return {
        ...base, title: "Test simulation Endurance", durationMin: 50,
        focus: "Si tu es encore cuit du Metcon X, fais-le dimanche et repose-toi samedi.",
        sections: [{ title: "Test", items: [
          { name: "3 km + SkiErg jusqu'à 24 min", detail: "mètres au ski", testId: "endurance_sim" },
        ]}],
      };
    default:
      return REST(ctx);
  }
}

// ── Blocs généraux ───────────────────────────────────────────
function lowerBody(ctx: Ctx): PlanSession {
  const p = strengthParams(ctx);
  const sb = ctx.data.settings.sandbagKg;
  const sbScheme = ctx.deload ? "2 × 12" : ctx.block.type === "accumulation" ? "4 × 15" : ctx.block.type === "intensification" ? "3 × 20" : "2 × 30";
  return {
    date: ctx.date, kind: "force", title: "Force bas du corps", durationMin: 70,
    focus: `Squat ${p.heavy}. Sandbag en séries longues pour le Metcon X.`,
    sections: [
      { title: "Force", items: [
        lift(ctx, "Back squat", "squat", p.pct, p.scheme),
        ...bonus(ctx, "squat", "Back squat"),
        ctx.block.type === "accumulation" || ctx.deload
          ? { name: "Fentes marchées haltères", detail: `3 × 10/jambe · ${ctx.data.settings.dbKg} kg` }
          : lift(ctx, "Front squat", "squat", Math.max(p.pct - 15, 60), "3 × 3"),
      ]},
      { title: "Endurance musculaire", items: [
        { name: "Sandbag squats", detail: `${sbScheme} · ${sb} kg, repos 90 s` },
        { name: "Gainage : planche, hollow, side plank", detail: "3 tours de 40 s" },
      ]},
    ],
  };
}

/** Allure cible entre parenthèses, si l'historique Strava ou un test 3 km permet de la calculer. */
function pace(ctx: Ctx, which: "p3k" | "vo2" | "seuil" | "easy"): string {
  const p = runPaces(ctx.data, ctx.date);
  if (!p) return "";
  if (which === "easy") return ` (${fmtPace(p.easyLo)}–${fmtPace(p.easyHi)}/km)`;
  return ` (${fmtPace(p[which])}/km)`;
}

function intervals(ctx: Ctx): PlanSession {
  const w = ctx.week;
  let main: PlanItem;
  if (ctx.deload) main = { name: "Fartlek", detail: "30 min dont 6 × 1 min vite" };
  else if (ctx.block.type === "accumulation") {
    const reps = [4, 5, 5, 6][Math.min(w - 1, 3)];
    main = { name: "Seuil course", detail: `${reps} × 1 km allure seuil${pace(ctx, "seuil")}, récup 90 s trot` };
  } else if (ctx.block.type === "intensification") {
    main = w % 2 === 1
      ? { name: "VO2max course", detail: `${Math.min(4 + w, 8)} × 3 min allure 3 km${pace(ctx, "vo2")}, récup 2 min` }
      : { name: "Seuil long", detail: `3 × 2 km allure seuil${pace(ctx, "seuil")}, récup 2 min` };
  } else {
    main = { name: "Allure compétition", detail: `3 × 1 km allure 3 km cible${pace(ctx, "p3k")}, récup 2 min` };
  }
  return {
    date: ctx.date, kind: "endurance", title: "Endurance intervalles", durationMin: 60,
    focus: "La qualité de course. Puis le ski sous fatigue.",
    sections: [
      { title: "Échauffement", items: [{ name: "Footing + gammes", detail: `15 min${pace(ctx, "easy")}` }] },
      { title: "Bloc principal", items: [main] },
      { title: "Finisher", items: [
        { name: "SkiErg", detail: ctx.block.type === "accumulation" ? "8 min technique, allure régulière" : "4 × 2 min allure compétition, récup 1 min" },
      ]},
    ],
  };
}

function upperBody(ctx: Ctx): PlanSession {
  const p = strengthParams(ctx);
  const db = ctx.data.settings.dbKg;
  const benchScheme = ctx.deload ? "2 × 15" : ctx.block.type === "accumulation" ? "4 × 15" : ctx.block.type === "intensification" ? "3 × 20" : "2 × 30";
  return {
    date: ctx.date, kind: "force", title: "Force haut du corps", durationMin: 70,
    focus: "Le jerk est ton plus gros levier sur le S2OH.",
    sections: [
      { title: "Technique", items: [{ name: "Drills jerk", detail: "8 min : dip & drive, réception" }] },
      { title: "Force", items: [
        lift(ctx, ctx.block.type === "accumulation" ? "Push jerk" : "Split jerk", "s2oh", p.pct, ctx.block.type === "accumulation" ? "5 × 3" : p.scheme),
        ...bonus(ctx, "s2oh", "Push jerk"),
        lift(ctx, "Strict press", "s2oh", Math.max(p.pct - 5, 60), "3 × 6", 0.75),
        { name: "Tractions lestées ou strictes", detail: "4 × 5-8" },
      ]},
      { title: "Endurance musculaire", items: [
        { name: "DB bench", detail: `${benchScheme} · ${db} kg` },
        { name: "DB ground to overhead", detail: `${ctx.deload ? "2 × 10" : "3 × 12"} · ${db} kg` },
        { name: "Rowing haltère", detail: "3 × 12/côté" },
      ]},
    ],
  };
}

function zone2(ctx: Ctx): PlanSession {
  const minutes = ctx.deload ? 40 : ctx.block.type === "accumulation" ? [45, 50, 60, 70][Math.min(ctx.week - 1, 3)] : ctx.block.type === "intensification" ? 55 : 45;
  return {
    date: ctx.date, kind: "endurance", title: "Zone 2 + mobilité", durationMin: minutes + 25,
    focus: "Conversationnel. C'est ce qui construit le moteur.",
    sections: [
      { title: "Cardio", items: [{
        name: "Course ou mixte rameur / SkiErg / course",
        detail: `${minutes} min zone 2 (${hrZonesBpm(ctx.data).z2.join("–")} bpm)${pace(ctx, "easy") ? `, en course ${pace(ctx, "easy").replace(/^ \((.*)\)$/, "$1")}` : ""}`,
      }] },
      { title: "Mobilité (20 min)", items: [
        { name: "Thoracique + épaules overhead", detail: "8 min" },
        { name: "Hanches : 90/90, couch stretch", detail: "6 min" },
        { name: "Chevilles + squat profond", detail: "6 min" },
      ]},
    ],
  };
}

const METCONS = [
  { name: "AMRAP 12 min", detail: "10 DB GTOH, 10 DB bench, 10 sandbag squats, 10 cal rameur" },
  { name: "For time (cap 14 min)", detail: "3 tours : 15 cal rameur, 15 burpees over bench, 15 sandbag squats" },
  { name: "EMOM 15 min", detail: "1) 12 DB GTOH 2) 15 cal rameur 3) 10 burpees over bench" },
  { name: "For time (cap 12 min)", detail: "21-15-9 : DB bench, sandbag squats, puis 30 m carry" },
];

function posterior(ctx: Ctx): PlanSession {
  const p = strengthParams(ctx);
  const deadlift: PlanItem = ctx.block.type === "specifique"
    ? lift(ctx, "Deadlift format compétition", "deadlift", 85, "2 fenêtres de 1 min, 3 reps en singles rapides")
    : lift(ctx, "Deadlift", "deadlift", p.pct, p.scheme);
  const metcon = METCONS[(ctx.week - 1) % METCONS.length];
  return {
    date: ctx.date, kind: "mixte", title: "Force postérieure + metcon", durationMin: 70,
    focus: "Deadlift puis un morceau de Metcon X à allure compétition.",
    sections: [
      { title: "Force", items: [
        deadlift,
        ...bonus(ctx, "deadlift", "Deadlift"),
        { name: "Hip thrust", detail: ctx.deload ? "2 × 10" : "3 × 10" },
      ]},
      { title: "Metcon", items: [ctx.deload ? { name: "Metcon léger", detail: "10 min EMOM à 60 %" } : metcon] },
    ],
  };
}

function specific(ctx: Ctx): PlanSession {
  const t = ctx.block.type;
  const base = { date: ctx.date, durationMin: 75 };
  if (ctx.deload) {
    return { ...base, kind: "endurance", title: "Brick léger", focus: "Garder le rythme sans fatigue.",
      sections: [{ title: "Brick", items: [{ name: "2 × (1 km course + 500 m SkiErg)", detail: "allure confortable" }] }] };
  }
  if (t === "accumulation") {
    return ctx.week % 2 === 1
      ? { ...base, kind: "endurance", title: "Brick course + ski",
          focus: "Apprendre à skier avec un cardio déjà haut.",
          sections: [{ title: "Brick", items: [
            { name: "3 × (1 km allure 3 km + 1000 m SkiErg)", detail: `récup 3 min entre les tours${pace(ctx, "p3k") ? ` · course${pace(ctx, "p3k")}` : ""}` },
          ]}] }
      : { ...base, kind: "mixte", title: "Metcon X partiel",
          focus: "Première moitié du Metcon X, en notant les temps de passage.",
          sections: [{ title: "Metcon", items: [
            { name: "45 cal rameur, 30 DB GTOH, 30 DB bench, 30 sandbag squats", detail: "pour le temps, allure 80 %" },
          ]}] };
  }
  if (t === "intensification") {
    return ctx.week % 2 === 1
      ? { ...base, kind: "endurance", title: "Brick allure compétition",
          focus: "Le 3 km à allure cible, puis le ski sans relâcher.",
          sections: [{ title: "Brick", items: [{ name: "3 km allure cible + SkiErg 10 min", detail: `note les mètres${pace(ctx, "p3k") ? ` · course${pace(ctx, "p3k")}` : ""}` }] }] }
      : { ...base, kind: "mixte", title: "Metcon X complet",
          focus: "Version entière, cap 25 min.", sections: [{ title: "Test", items: [
            { name: "Metcon X complet", detail: "chrono", testId: "metconx" }] }] };
  }
  // spécifique : rotation des trois simulations
  const sims: PlanSession[] = [
    { ...base, date: ctx.date, kind: "test", title: "Simulation Strength",
      focus: "Format exact : montées de charges calées à l'avance.",
      sections: [{ title: "Simulation", items: [
        { name: "1RM Shoulder to overhead", detail: "5 min", testId: "s2oh_1rm" },
        { name: "2RM Back squat", detail: "5 min", testId: "squat_2rm" },
        { name: "3RM Deadlift", detail: "2 fenêtres de 1 min", testId: "deadlift_3rm" },
      ]}] },
    { ...base, date: ctx.date, kind: "test", title: "Simulation Endurance",
      focus: "3 km puis ski jusqu'à 24 min.",
      sections: [{ title: "Simulation", items: [{ name: "3 km + SkiErg", detail: "mètres", testId: "endurance_sim" }] }] },
    { ...base, date: ctx.date, kind: "test", title: "Simulation Metcon X",
      focus: "Version complète, cap 25 min.",
      sections: [{ title: "Simulation", items: [{ name: "Metcon X complet", detail: "chrono", testId: "metconx" }] }] },
  ];
  return sims[(ctx.week - 1) % sims.length];
}

function taper(ctx: Ctx): PlanSession {
  const p = { 1: "Force légère", 2: "Activation course", 3: "Haut du corps léger", 4: "Repos actif", 5: "Activation courte", 6: "Repos" } as Record<number, string>;
  const title = p[ctx.wd] ?? "Repos";
  if (ctx.wd === 4 || ctx.wd === 6) return { ...REST(ctx), title };
  const items: Record<number, PlanItem[]> = {
    1: [lift(ctx, "Back squat", "squat", 75, "3 × 2"), lift(ctx, "Deadlift", "deadlift", 75, "2 × 2")],
    2: [{ name: "Course", detail: "20 min facile + 4 × 1 min allure 3 km" }, { name: "SkiErg", detail: "3 × 1 min allure" }],
    3: [lift(ctx, "Split jerk", "s2oh", 80, "4 × 1"), { name: "DB bench", detail: "2 × 10" }],
    5: [{ name: "Rameur + SkiErg", detail: "10 min facile + 3 accélérations" }, { name: "Barre légère", detail: "jerk, squat, deadlift : 2 × 2 à 60 %" }],
  };
  return {
    date: ctx.date, kind: "force", title, durationMin: 40,
    focus: "Volume divisé par deux. Tu arrives frais, pas rouillé.",
    sections: [{ title: "Séance", items: items[ctx.wd] ?? [] }],
  };
}

function recovery(ctx: Ctx): PlanSession {
  if (ctx.wd === 7 || ctx.wd === 4) return REST(ctx);
  return {
    date: ctx.date, kind: "endurance", title: "Actif léger", durationMin: 45,
    focus: "Bouger sans fatigue. Débrief de Paris : qu'est-ce qui t'a coûté le plus de places ?",
    sections: [
      { title: "Au choix", items: [{ name: "Vélo, natation, course facile", detail: "30-45 min zone 1-2" }] },
      MOBILITE_QUOTIDIENNE,
    ],
  };
}

export function competitionFor(data: AppData, date: string): string | null {
  if (date === data.settings.parisDate) return "ATHX Paris";
  if (date === data.settings.madridDate) return "ATHX Madrid";
  return null;
}

export function sessionFor(data: AppData, date: string): PlanSession {
  const o = data.overrides?.[date];
  if (o) {
    const block = blockFor(date);
    return {
      date, title: o.title, focus: o.focus, kind: o.kind, durationMin: o.durationMin,
      sections: [{ title: "Séance", items: o.items }],
      block, week: block ? weekInBlock(block, date) : undefined, custom: true, reason: o.reason,
    };
  }
  return plannedSessionFor(data, date);
}

export function plannedSessionFor(data: AppData, date: string): PlanSession {
  const comp = competitionFor(data, date);
  const block = blockFor(date);
  if (comp) {
    return {
      date, title: comp, kind: "competition", durationMin: 0, block,
      week: block ? weekInBlock(block, date) : undefined,
      focus: "Le jour J. Petit-déjeuner testé, échauffement prévu, montées de charges sur papier.",
      sections: [{ title: "Les trois épreuves", items: [
        { name: "Strength", detail: "S2OH 1RM, squat 2RM, deadlift 3RM — 1re fenêtre sûre" },
        { name: "Endurance", detail: "3 km maîtrisé puis ski jusqu'au bout" },
        { name: "Metcon X", detail: "Gérer GTOH + bench, ne pas exploser sur les squats" },
      ]}],
    };
  }
  const wd = weekday(date);
  if (!block) {
    const before = date < BLOCKS[0].start;
    return {
      date, title: before ? "Avant le bloc 0" : "Hors programme", kind: "repos", durationMin: 20,
      focus: before
        ? "Les tests commencent lundi 19 octobre. Mobilité et sommeil d'ici là."
        : "Le programme est terminé : on construit la suite ensemble.",
      sections: [MOBILITE_QUOTIDIENNE],
    };
  }
  const week = weekInBlock(block, date);
  const ctx: Ctx = { data, block, week, deload: block.deloadWeeks.includes(week), wd, date };
  let s: PlanSession;
  if (block.type === "tests") s = testsSession(ctx);
  else if (block.type === "affutage" || (block.type === "specifique" && ctx.deload)) s = taper(ctx);
  else if (block.type === "recuperation") s = recovery(ctx);
  else {
    const byDay: Record<number, (c: Ctx) => PlanSession> = {
      1: lowerBody, 2: intervals, 3: upperBody, 4: zone2, 5: posterior, 6: specific, 7: REST,
    };
    s = byDay[wd](ctx);
  }
  return { ...s, block, week, deload: ctx.deload };
}

export function weekSessions(data: AppData, monday: string): PlanSession[] {
  return Array.from({ length: 7 }, (_, i) => sessionFor(data, addDays(monday, i)));
}

export function daysUntil(from: string, to: string): number {
  return Math.max(0, diffDays(from, to));
}

export function progressInProgram(date: string): number {
  const start = toDate(BLOCKS[0].start).getTime();
  const end = toDate(BLOCKS[BLOCKS.length - 1].end).getTime();
  const now = toDate(date).getTime();
  return Math.min(1, Math.max(0, (now - start) / (end - start)));
}
