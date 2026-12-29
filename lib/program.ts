import { addDays, diffDays, toDate, todayISO, weekday } from "./dates";
import { pctLoad } from "./calc";
import { priorityLift } from "./progress";
import { fmtPace, hrZonesBpm, runPaces } from "./run-profile";
import type { AppData, CoachPlan, MaxKey, SessionKind } from "./types";
import { guestSession, guestBlocks } from "./guest-plan";
import { buildSets, fmtRpe, loadsLabel, readiness, refMax, targetRpe, warmupLadder, type DayMode, type Rx, type SetRx } from "./coach-rx";

// ─────────────────────────────────────────────────────────────
// Périodisation : compétition test (Bruxelles, Paris ou aucune) puis Madrid (objectif)
// Semaine type : lundi moteur + haut du corps (foot jusqu'au 27/12), mardi force bas, mercredi intervalles,
// jeudi force haut + zone 2, vendredi deadlift + metcon, samedi spécifique, dimanche récup.
// Depuis le 28/12 : un peu plus de volume partout, et deux journées en double (mardi, jeudi).
// ─────────────────────────────────────────────────────────────

/** Premier jour du programme (le bloc 0 garde ses semaines du lundi au dimanche). */
import { BENCHMARKS, FINISH_LOWER, FINISH_UPPER, METCONS_X, METCONS_X2, metconXSteps, pick, WODS_LOWER, WODS_UPPER, wodItem } from "./wods";

export const PROGRAM_START = "2026-10-21";

/** Plus de foot le lundi à partir de cette semaine (demande du 28/12) : le lundi devient une vraie séance. */
export const NO_FOOT_FROM = "2026-12-28";
const footDay = (date: string) => date < NO_FOOT_FROM;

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
  /** date de la compétition qui conclut ce bloc d'affûtage */
  comp?: string;
}

export type TestComp = "bruxelles" | "paris" | "aucune";
export const TEST_COMP_NAME: Record<Exclude<TestComp, "aucune">, string> = { bruxelles: "Bruxelles", paris: "Paris duo" };
export const TEST_COMP_DATE: Record<Exclude<TestComp, "aucune">, string> = { bruxelles: "2027-03-20", paris: "2027-02-13" };

type Spec = { name: string; type: BlockType; weeks: number | "fill"; deload?: number[]; goal: string; cycle: 1 | 2; comp?: string };

/** Enchaîne les blocs semaine par semaine à partir du lundi 19 octobre ; un bloc « fill » absorbe l'écart jusqu'à la fin. */
function chain(specs: Spec[], lastSunday: string): Block[] {
  const fixed = specs.reduce((t, x) => t + (x.weeks === "fill" ? 0 : x.weeks), 0);
  const total = Math.round((diffDays("2026-10-19", lastSunday) + 1) / 7);
  const fill = Math.max(1, total - fixed);
  let start = "2026-10-19";
  return specs.map((x, i) => {
    const w = x.weeks === "fill" ? fill : x.weeks;
    const end = addDays(start, w * 7 - 1);
    const deload = (x.deload ?? []).map((d) => (d < 0 ? w + 1 + d : d)).filter((d) => d >= 1 && d <= w);
    const blk: Block = { id: `b${i}`, name: x.name, type: x.type, start, end, cycle: x.cycle, deloadWeeks: deload, goal: x.goal, comp: x.comp };
    start = addDays(end, 1);
    return blk;
  });
}

function mondayOfIso(iso: string): string {
  const wd = weekday(iso);
  return addDays(iso, 1 - wd);
}

export function buildBlocks(settings: { testComp?: TestComp; testDate?: string; madridDate: string }): Block[] {
  const madrid = settings.madridDate;
  const madridSunday = addDays(mondayOfIso(madrid), 6);
  const tests: Spec = { name: "Reprise et tests", type: "tests", weeks: 4, cycle: 1,
    goal: "Tests course, SkiErg et rameur tout de suite ; squat testé fin de semaine 3, soulevé de terre fin de semaine 4, après une reprise technique et mobilité." };
  const acc1: Spec = { name: "Accumulation", type: "accumulation", weeks: 6, deload: [6], cycle: 1,
    goal: "Volume : force à 70-77,5 %, beaucoup de zone 2, séries longues." };
  const int1: Spec = { name: "Intensification", type: "intensification", weeks: 6, deload: [3], cycle: 1,
    goal: "Intensité : force à 82,5-92,5 %, seuil et VO2max, morceaux de Metcon X. Maxima testés la dernière semaine." };
  const tailMadrid = (intWeeks: number): Spec[] => [
    { name: "Intensification Madrid", type: "intensification", weeks: intWeeks, cycle: 2,
      goal: "Charges lourdes, intervalles durs, simulations partielles. Maxima testés la dernière semaine." },
    { name: "Spécifique Madrid", type: "specifique", weeks: 2, cycle: 2, goal: "Une simulation complète par semaine, montées de charges, pacing." },
    { name: "Affûtage Madrid", type: "affutage", weeks: 1, cycle: 2, comp: madrid,
      goal: "Volume divisé par deux, intensité conservée. Compétition samedi." },
  ];
  const comp = settings.testComp ?? "bruxelles";
  if (comp === "aucune") {
    return chain([
      tests, acc1, int1,
      { name: "Accumulation 2", type: "accumulation", weeks: "fill", deload: [-1], cycle: 2, goal: "Nouveau bloc de volume, priorité à tes deux points faibles." },
      { name: "Intensification Madrid", type: "intensification", weeks: 6, deload: [3], cycle: 2, goal: "Charges lourdes, intervalles durs, simulations partielles. Maxima testés la dernière semaine." },
      { name: "Spécifique Madrid", type: "specifique", weeks: 3, cycle: 2, goal: "Une simulation complète par semaine, montées de charges, pacing." },
      { name: "Affûtage Madrid", type: "affutage", weeks: 1, cycle: 2, comp: madrid, goal: "Volume divisé par deux, intensité conservée. Compétition samedi." },
    ], madridSunday);
  }
  const testDate = settings.testDate ?? TEST_COMP_DATE[comp];
  const name = TEST_COMP_NAME[comp];
  const testSunday = addDays(mondayOfIso(testDate), 6);
  const front = chain([
    tests,
    comp === "paris" ? { ...acc1, weeks: 5, deload: [5] } : acc1,
    comp === "paris" ? { ...int1, weeks: 5, deload: [3] } : int1,
    ...(comp === "paris" ? [] : [{ name: "Accumulation 2", type: "accumulation" as BlockType, weeks: "fill" as const, deload: [-1], cycle: 1 as const,
      goal: `Second bloc de volume avant ${name}, priorité à tes points faibles.` }]),
    { name: `Spécifique ${name}`, type: "specifique", weeks: comp === "paris" ? "fill" : 3, cycle: 1, goal: "Une simulation complète par semaine, montées de charges, pacing." },
    { name: `Affûtage ${name}`, type: "affutage", weeks: 1, cycle: 1, comp: testDate,
      goal: `Volume divisé par deux, intensité conservée. Compétition ${weekday(testDate) === 7 ? "dimanche" : "samedi"}.` },
  ], testSunday);
  const after = addDays(testSunday, 1);
  const remaining = Math.round((diffDays(after, madridSunday) + 1) / 7);
  const rec: Spec = { name: "Récupération", type: "recuperation", weeks: remaining >= 9 ? 2 : 1, deload: [1, 2], cycle: 2, goal: `Actif léger, débrief chiffré de ${name}.` };
  const back: Spec[] = [rec];
  const left = remaining - (rec.weeks as number) - 3; // 2 spé + 1 affûtage
  if (left >= 7) back.push({ name: "Accumulation 2", type: "accumulation", weeks: left - 3, deload: [-1], cycle: 2, goal: `Priorité aux points faibles révélés à ${name}.` });
  back.push(...tailMadrid(left >= 7 ? 3 : Math.max(1, left)));
  let start = after;
  const tail = back.map((x, i) => {
    const w = x.weeks as number;
    const end = addDays(start, w * 7 - 1);
    const deload = (x.deload ?? []).map((d) => (d < 0 ? w + 1 + d : d)).filter((d) => d >= 1 && d <= w);
    const blk: Block = { id: `b${front.length + i}`, name: x.name, type: x.type, start, end, cycle: x.cycle, deloadWeeks: deload, goal: x.goal, comp: x.comp };
    start = addDays(end, 1);
    return blk;
  });
  return [...front, ...tail];
}

// Les blocs suivent tes réglages (compétition test, date de Madrid) : recalculés à chaque changement.
export let BLOCKS: Block[] = buildBlocks({ testComp: "paris", testDate: "2027-02-13", madridDate: "2027-05-08" });
let planKey = "";
/** Profil invité : ses blocs viennent du programme du coach (voir guest-plan). */
export function configurePlan(settings: { testComp?: TestComp; testDate?: string; madridDate: string; guest?: boolean }, plan?: CoachPlan) {
  const key = settings.guest
    ? `guest|${plan?.createdAt ?? 0}|${plan?.blocs.map((b) => b.start).join(",") ?? ""}|${plan ? "" : todayISO()}`
    : `${settings.testComp}|${settings.testDate}|${settings.madridDate}`;
  if (key === planKey) return;
  planKey = key;
  BLOCKS = settings.guest ? guestBlocks(plan, todayISO()) : buildBlocks(settings);
}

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
  /** Série de montée en charge : à cocher, rien à noter. */
  warmup?: boolean;
  /** Clé stable de l'exercice dans la journée (« 0-2 », ou « x-… » pour un exo ajouté pendant la séance). */
  key?: string;
  /** Exercice ajouté pendant la séance (id). */
  added?: string;
  /** Exercice modifié pour cette séance : son nom prévu au départ. */
  edited?: string;
  /** Détail mouvement par mouvement quand l'exercice en regroupe plusieurs. */
  steps?: PlanStep[];
  /** Étapes déduites du texte du détail (on n'affiche alors plus le texte brut). */
  fromDetail?: boolean;
  /** Circuit chronométré : les étapes s'enchaînent tour après tour (ex. gainage). */
  /** whole : chaque tour enchaîne tous les mouvements dans la même fenêtre (intervalles « 4 × 3 min, repos 1 min ») */
  circuit?: { rounds: number; work: number; rest: number; whole?: boolean };
  /** Prescription (% d'un max, séries × reps) : charges calculées série par série selon l'option du jour. */
  rx?: Rx;
  /** Charge et reps de chaque série (calculées). */
  setPlan?: SetRx[];
  /** Montée en charge de l'exercice suivant (recalculée sur sa 1re série). */
  warmFor?: boolean;
  /** Ce que le coach a lu dans tes dernières perfs sur ce mouvement. */
  coachNote?: string;
  /** Option « en forme » : série en plus si ça passe. */
  extra?: string;
  /** RPE visé en fin d'exercice. */
  rpeTarget?: number;
}

export interface PlanStep { name: string; detail: string; cue?: string }

/**
 * Exercices qui regroupent plusieurs mouvements : le détail de chacun (reps, temps, consigne).
 * Clé = nom exact de l'exercice dans le programme.
 */
const STEPS: Record<string, { steps: PlanStep[]; circuit?: { rounds: number; work: number; rest: number } }> = {
  "Épaules : dislocations, rotations, thoracique": { steps: [
    { name: "Dislocations au bâton", detail: "2 × 10", cue: "prise large, bras tendus, resserre un peu à chaque série" },
    { name: "Rotations externes à l'élastique", detail: "2 × 12/bras", cue: "coude collé au corps, lent au retour" },
    { name: "Ouvertures thoraciques à 4 pattes", detail: "8/côté", cue: "main derrière la tête, suis le coude des yeux" },
  ] },
  "Épaules : dislocations bâton + étirement dorsaux": { steps: [
    { name: "Dislocations au bâton", detail: "2 × 10", cue: "bras tendus, sans cambrer" },
    { name: "Étirement dorsaux (mains sur un banc)", detail: "1 min/côté", cue: "fesses en arrière, poitrine vers le sol" },
  ] },
  "Thoracique + épaules overhead": { steps: [
    { name: "Extensions thoraciques sur rouleau", detail: "2 × 10, tenue 3 s", cue: "rouleau sous les omoplates, bassin au sol" },
    { name: "Wall slides", detail: "2 × 10", cue: "dos, coudes et poignets contre le mur" },
    { name: "Tenue overhead au bâton", detail: "3 × 30 s", cue: "biceps aux oreilles, côtes rentrées" },
  ] },
  "Hanches et chevilles : 90/90, genou au mur": { steps: [
    { name: "90/90 transitions", detail: "8/côté", cue: "buste droit, passe d'un côté à l'autre sans les mains" },
    { name: "Genou au mur", detail: "10/côté, tenue 2 s", cue: "talon au sol, genou dans l'axe du 2e orteil" },
  ] },
  "Hanches : 90/90, couch stretch": { steps: [
    { name: "90/90 tenu", detail: "1 min 30/côté", cue: "penche le buste au-dessus de la jambe avant" },
    { name: "Couch stretch", detail: "1 min 30/côté", cue: "fessier serré, bassin rentré" },
  ] },
  "Chevilles + squat profond": { steps: [
    { name: "Genou au mur", detail: "2 × 10/côté", cue: "talon collé au sol" },
    { name: "Squat profond tenu", detail: "3 × 40 s", cue: "coudes poussent les genoux, dos long" },
  ] },
  "Gainage dynamique : dead bug, bird dog": { steps: [
    { name: "Dead bug", detail: "2 × 8/côté", cue: "lombaires plaquées au sol, expire en tendant" },
    { name: "Bird dog", detail: "2 × 8/côté, tenue 2 s", cue: "bassin immobile, pousse loin main et pied" },
  ] },
  "Charnière : good morning bâton, hip hinge": { steps: [
    { name: "Good morning au bâton", detail: "2 × 10", cue: "bâton tête-dos-bassin, genoux souples" },
    { name: "Hip hinge au mur", detail: "2 × 10", cue: "fesses touchent le mur à 20 cm, dos neutre" },
  ] },
  "Barre à vide : press, push press, jerk": { steps: [
    { name: "Strict press", detail: "2 × 5", cue: "fessiers serrés, la tête passe sous la barre" },
    { name: "Push press", detail: "2 × 5", cue: "petite flexion, poussée de jambes explosive" },
    { name: "Push jerk", detail: "2 × 5", cue: "dip, drive, réception bras verrouillés" },
  ] },
  "Gainage : planche, hollow, side plank": { circuit: { rounds: 3, work: 40, rest: 30 }, steps: [
    { name: "Planche", detail: "40 s", cue: "fessiers serrés, nombril rentré" },
    { name: "Hollow hold", detail: "40 s", cue: "bas du dos plaqué, bras derrière la tête" },
    { name: "Side plank", detail: "40 s (20 s/côté)", cue: "hanches hautes, corps aligné" },
  ] },
  "Gammes + 3 lignes droites": { steps: [
    { name: "Montées de genoux", detail: "2 × 20 m" },
    { name: "Talons-fesses", detail: "2 × 20 m" },
    { name: "Pas chassés", detail: "2 × 20 m/côté" },
    { name: "Lignes droites", detail: "3 × 80 m progressives", cue: "finis vite mais relâché, retour en marchant" },
  ] },
  "Retour au calme + mobilité": { steps: [
    { name: "Marche ou vélo facile", detail: "3 min" },
    { name: "Étirement ischios", detail: "45 s/côté" },
    { name: "Couch stretch", detail: "45 s/côté" },
    { name: "Respiration ventrale au sol", detail: "1 min", cue: "4 s inspire, 6 s expire" },
  ] },
  "Activation hanches et chevilles": { steps: [
    { name: "Fentes marchées", detail: "10 pas" },
    { name: "Pas chassés", detail: "2 × 15 m/côté" },
    { name: "Montées de genoux", detail: "2 × 15 m" },
  ] },
};

export type PartId = "matin" | "soir";

/** Une des deux séances d'une journée en double : elle se lance, se termine et se relie à Strava à part. */
export interface SessionPart {
  id: PartId;
  title: string;
  kind: SessionKind;
  durationMin: number;
  /** consigne propre à cette séance (sinon celle de la journée) */
  focus?: string;
  /** repère court pour l'accueil : allure, cardio */
  note?: string;
  /** option choisie pour cette séance (le soir a la sienne, elle règle la durée) */
  mode?: DayMode;
}

export interface PlanSection {
  title: string;
  items: PlanItem[];
  /** journée en double : séance à laquelle appartient cette partie */
  part?: PartId;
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
  /** séance décalée par Matthieu ce jour-là (repos) */
  postponed?: boolean;
  /** séance arrivée ici depuis ce jour (décalage) */
  movedFrom?: string;
  /** séance échangée avec ce jour */
  swappedWith?: string;
  /** séance sautée exprès : ce qui était prévu et pourquoi */
  skipped?: { reason: string; title: string };
  /** option du jour (allégée / prévue / en forme) et celle que le coach conseille */
  mode?: DayMode;
  suggest?: DayMode;
  /** nombre d'exercices dont les charges sont calculées */
  rxCount?: number;
  /** journée en double : les deux séances (matin, soir) */
  parts?: SessionPart[];
  /** séance d'une partie seulement (voir lib/parts) */
  part?: PartId;
}

type Ctx = {
  data: AppData;
  block: Block;
  week: number;
  deload: boolean;
  wd: number;
  date: string;
};

/** Matériel pour les WODs (haltères et sandbag des réglages). */
const kit = (ctx: Ctx) => ({ db: ctx.data.settings.dbKg, sb: ctx.data.settings.sandbagKg });
/** Numéro de semaine depuis le début (rotation des WODs). */
const weekNo = (ctx: Ctx) => Math.floor(diffDays("2026-10-19", ctx.date) / 7);
/**
 * Programme v2 (demande du 28/12) : un peu plus de volume sur chaque séance (séries de recul, un accessoire,
 * cardio facile en plus), hors semaines allégées, tests et affûtage. Les séances passées ne changent pas.
 */
const V2_FROM = "2026-12-28";
const more = (ctx: Ctx) => ctx.date >= V2_FROM && !ctx.deload && ["accumulation", "intensification", "specifique"].includes(ctx.block.type);
/** WODs v2 (variés chaque semaine) : à partir du 28/12, les séances passées gardent leur WOD. */
const v2 = (ctx: Ctx) => ctx.date >= V2_FROM;
/** Journée en double : séance courte et facile le matin (ou le midi), la séance principale le soir. */
const doubled = (ctx: Ctx) => more(ctx) && !isMaxWeek(ctx);
// La force (et la technique) passe le matin, le cardio facile le soir, 6 h après : le signal de la force n'est
// pas gêné par celui de l'endurance juste avant (demande du 28/12). Deux journées en double par semaine, pas plus.
const DOUBLE_NOTE = "Journée en double : la force le matin, le cardio facile le soir, 6 h au moins après. Si tu ne peux en faire qu'une, garde la force.";

/** Journée en double : chaque partie titrée « Soir … » va à la séance du soir, le reste à celle du matin. */
function splitDay(s: PlanSession, matin: Omit<SessionPart, "id">, soir: Omit<SessionPart, "id">): PlanSession {
  return {
    ...s,
    sections: s.sections.map((sec) => ({ ...sec, part: /^soir\b/i.test(sec.title) ? "soir" as const : "matin" as const })),
    parts: [{ id: "matin", ...matin }, { id: "soir", ...soir }],
  };
}

/** Écart de durée du cardio du soir selon l'option choisie : l'allure, elle, reste facile. */
export const EVENING_STEP = 10;
/** Clé de l'option du soir dans dayMode (celle du matin est la date seule). */
export const eveningKey = (date: string) => `${date}:soir`;

/** Option du soir : 10 min de moins (allégée) ou de plus (en forme), sans toucher aux charges du matin. */
function withEvening(data: AppData, s: PlanSession): PlanSession {
  const soir = s.parts?.find((p) => p.id === "soir");
  if (!soir) return s;
  const mode: DayMode = data.dayMode?.[eveningKey(s.date)]?.mode ?? "prevu";
  const delta = mode === "leger" ? -EVENING_STEP : mode === "fort" ? EVENING_STEP : 0;
  const min = soir.durationMin + delta;
  const swap = (t: string) => t.replace(`${soir.durationMin} min`, `${min} min`);
  return {
    ...s,
    durationMin: s.durationMin + delta,
    parts: s.parts!.map((p) => (p.id === "soir" ? { ...p, durationMin: min, mode } : p)),
    sections: s.sections.map((sec) => (sec.part === "soir"
      ? { ...sec, title: swap(sec.title), items: sec.items.map((it) => (it.added ? it : { ...it, detail: swap(it.detail) })) }
      : sec)),
  };
}

/** Séries de recul après le lift principal : du volume à charge modérée, peu coûteux en fatigue. */
function backoff(ctx: Ctx, name: string, key: MaxKey, pct: number): PlanItem[] {
  if (!more(ctx) || ctx.block.type === "specifique") return [];
  const acc = ctx.block.type === "accumulation";
  return [lift(ctx, `${name} · séries de recul`, key, Math.max(60, pct - (acc ? 10 : 12.5)), acc ? "2 × 8" : "2 × 5")];
}

/** Metcon X : version duo avant Paris, individuelle ensuite. */
function metconX(ctx: Ctx, extra: Partial<PlanItem> = {}): PlanItem {
  const s = ctx.data.settings;
  const pairs = s.testComp === "paris" && ctx.date <= (s.testDate ?? "2027-02-13");
  return { name: `Metcon X ${pairs ? "duo" : "individuel"}`, detail: "pour le temps, cap 25 min", steps: metconXSteps(kit(ctx), pairs), testId: "metconx", sets: 1, ...extra };
}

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

/** Repos entre séries selon le nombre de reps : plus c'est lourd, plus on récupère. */
function restFor(reps: number | undefined): string {
  if (!reps) return "repos 2 min";
  if (reps <= 3) return "repos 3 min";
  if (reps <= 6) return "repos 2 min";
  return "repos 90 s";
}

const fmtKg = (n: number) => `${n.toLocaleString("fr-FR")} kg`;
const frPct = (n: number) => `${n.toLocaleString("fr-FR")} %`;

/** Exercices qui ont leur propre max estimé (sinon : % du lift ATHX parent). */
const OWN = /^(strict press|front squat|push press|romanian deadlift|soulevé de terre roumain|squat pause)/i;

function lift(ctx: Ctx, name: string, key: MaxKey, pct: number, scheme: string, factor = 1): PlanItem {
  const load = pctLoad(ctx.data.maxes, key, pct, factor);
  const pctLabel = factor === 1 ? frPct(pct) : `${frPct(pct)} (réf. ${Math.round(factor * 100)} % du max)`;
  const m = scheme.match(/^(\d+)\s*×\s*(\d+)/);
  const tracked = factor === 1 && !OWN.test(name) && !/technique|séries bonus/i.test(name);
  const rest = restFor(m ? Number(m[2]) : undefined);
  const own = factor !== 1 || OWN.test(name) ? name.match(OWN)?.[1] ?? name : undefined;
  return {
    name,
    detail: load ? `${scheme} · ${pctLabel} · ${rest}` : `${scheme} · ${pctLabel} · ${rest} — renseigne ton max dans Progrès`,
    load,
    liftKey: tracked || /séries bonus/i.test(name) ? key : undefined,
    sets: m ? Number(m[1]) : undefined,
    reps: m ? Number(m[2]) : key === "deadlift" && scheme.includes("3 reps") ? 3 : undefined,
    rx: m ? { key, own, factor: factor === 1 ? undefined : factor, pct, sets: Number(m[1]), reps: Number(m[2]), rest } : undefined,
  };
}

/** Montée en charge avant les séries de travail : quelques paliers, sans fatigue. */
function warmup(ctx: Ctx, name: string, key: MaxKey, workPct: number, factor = 1): PlanItem {
  const steps: [number, number][] = workPct >= 80
    ? [[40, 5], [55, 3], [70, 2], [workPct - 7.5, 1]]
    : workPct >= 65 ? [[40, 5], [55, 3], [workPct - 10, 2]] : [[40, 5], [workPct - 10, 3]];
  const parts = steps.map(([pct, reps]) => {
    const kg = pctLoad(ctx.data.maxes, key, pct, factor);
    return `${kg ? fmtKg(kg) : frPct(pct)} × ${reps}`;
  });
  return {
    name: `Montée en charge · ${name}`,
    detail: `barre × 8 · ${parts.join(" · ")} · repos 1 min`,
    sets: 1,
    warmup: true,
    warmFor: true,
  };
}

type TestKind = { key: MaxKey; lift: string; reps: 1 | 2 | 3; testId: string };
const MAX_TESTS: Record<MaxKey, TestKind> = {
  s2oh: { key: "s2oh", lift: "Shoulder to overhead", reps: 1, testId: "s2oh_1rm" },
  squat: { key: "squat", lift: "Back squat", reps: 2, testId: "squat_2rm" },
  deadlift: { key: "deadlift", lift: "Deadlift", reps: 3, testId: "deadlift_3rm" },
};

/** Paliers d'un test de max, en % du 1RM estimé : montée, puis tentatives. */
const LADDER: Record<1 | 2 | 3, { ramp: [number, number, string][]; tries: [number, string][] }> = {
  1: {
    ramp: [[40, 5, "1 min"], [55, 3, "90 s"], [70, 2, "2 min"], [80, 1, "2 min"], [87.5, 1, "3 min"], [92.5, 1, "3 min"]],
    tries: [[97.5, "tentative sûre"], [100, "ton max actuel"], [102.5, "si la précédente est passée vite"]],
  },
  2: {
    ramp: [[40, 5, "1 min"], [55, 3, "90 s"], [67.5, 2, "2 min"], [77.5, 2, "2 min"], [85, 1, "3 min"]],
    tries: [[90, "2 reps propres"], [94, "ton 2RM attendu"], [97, "si la précédente est passée vite"]],
  },
  3: {
    ramp: [[40, 5, "1 min"], [55, 3, "90 s"], [67.5, 3, "2 min"], [77.5, 2, "2 min"], [82.5, 1, "3 min"]],
    tries: [[87.5, "3 reps propres"], [91, "ton 3RM attendu"], [94, "si la précédente est passée vite"]],
  },
};

/** Une séance entière pour UN seul max : échauffement, montée en charge, tentatives, retour au calme. */
function maxTestSession(ctx: Ctx, key: MaxKey, why: string, opt?: Partial<TestKind>): PlanSession {
  const t = { ...MAX_TESTS[key], ...opt };
  const kg = (pct: number) => pctLoad(ctx.data.maxes, key, pct);
  const label = (pct: number) => (kg(pct) ? fmtKg(kg(pct)!) : `${frPct(pct)} du max estimé`);
  const lad = LADDER[t.reps];
  // chaque essai plus lourd que le précédent, même quand l'arrondi à 2,5 kg les confond
  const tryLoads: [number, string, number | undefined][] = [];
  for (const [pct, note] of lad.tries) {
    const prev = tryLoads[tryLoads.length - 1]?.[2];
    let load = kg(pct);
    if (load !== undefined && prev !== undefined && load <= prev) load = prev + 2.5;
    tryLoads.push([pct, note, load]);
  }
  const repsTxt = (n: number) => `${n} rep${n > 1 ? "s" : ""}`;
  const general: PlanItem[] = key === "s2oh"
    ? [
        { name: "Rameur ou SkiErg facile", detail: "5 min" },
        { name: "Épaules : dislocations, rotations, thoracique", detail: "5 min" },
        { name: "Barre à vide : press, push press, jerk", detail: "2 × 5 de chaque, repos 1 min" },
        ...(/split/i.test(t.lift) ? [{ name: "Split jerk technique", detail: "3 × 3 barre légère : dip, drive, pied avant à plat, réception verrouillée" }] : []),
      ]
    : key === "squat"
      ? [
          { name: "Vélo ou rameur facile", detail: "5 min" },
          { name: "Hanches et chevilles : 90/90, genou au mur", detail: "5 min" },
          { name: "Goblet squat tenu en bas", detail: "2 × 8, repos 1 min" },
        ]
      : [
          { name: "Rameur facile", detail: "5 min" },
          { name: "Charnière : good morning bâton, hip hinge", detail: "2 × 10" },
          { name: "Gainage dynamique : dead bug, bird dog", detail: "2 × 8/côté, repos 1 min" },
        ];
  return {
    date: ctx.date, kind: "test", durationMin: 60,
    title: `Test ${t.lift} ${t.reps}RM`,
    focus: `${why} Un seul max aujourd'hui : on monte progressivement, chaque palier doit sembler facile jusqu'à 85 %.`,
    sections: [
      { title: "Échauffement général (12 min)", items: general },
      { title: "Montée en charge", items: lad.ramp.map(([pct, reps, rest], i) => ({
        name: kg(pct) ? `Palier ${i + 1}` : `Palier ${i + 1} · ${label(pct)}`,
        detail: `${repsTxt(reps)} · ${frPct(pct)} · repos ${rest}`,
        load: kg(pct), sets: 1, warmup: true,
      })) },
      // les essais se notent (charge, reps, RPE) : ils comptent pour le max, même sans passer par la page Tests
      { title: `Tentatives ${t.reps}RM (repos 3 à 4 min)`, items: tryLoads.map(([pct, note, load], i) => ({
        name: load ? `Essai ${i + 1} · ${t.lift}` : `Essai ${i + 1} · ${t.lift} · ${label(pct)}`,
        detail: `${repsTxt(t.reps)} · ${frPct(pct)} · ${note} · repos 4 min`,
        load, sets: 1, reps: t.reps, liftKey: key,
      })) },
      { title: "Après le test", items: [
        { name: "Note ton meilleur essai", detail: "touche « Saisir le résultat » ci-dessus : ton max et toutes tes charges se recalent", testId: t.testId },
        { name: key === "s2oh" ? "Tractions + rowing" : key === "squat" ? "Fentes marchées légères" : "Hip thrust léger", detail: "2 × 10, repos 90 s" },
        { name: "Retour au calme + mobilité", detail: "8 min" },
      ]},
    ],
  };
}

/** Semaine de tests en fin d'intensification : un max par séance, jamais deux le même jour. */
function isMaxWeek(ctx: Ctx): boolean {
  return ctx.block.type === "intensification" && ctx.week === blockWeeks(ctx.block);
}

/** Série bonus pour le lift prioritaire (celui dont l'objectif est le plus exigeant). */
function bonus(ctx: Ctx, key: MaxKey, name: string): PlanItem[] {
  if (ctx.deload || !["accumulation", "intensification", "specifique"].includes(ctx.block.type)) return [];
  if (priorityLift(ctx.data, ctx.date) !== key) return [];
  const pct = ctx.block.type === "accumulation" ? 75 : 80;
  const item = lift(ctx, `${name} · séries bonus`, key, pct, "2 × 5");
  return [{ ...item, priority: true }];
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
  title: "Récupération active",
  focus: "Bouger doucement, relâcher, bien dormir : c'est ici que tu progresses.",
  kind: "repos",
  durationMin: 35,
  sections: [
    { title: "Bouger (20 min)", items: [
      { name: "Marche dehors ou vélo très facile", detail: "20 min · zone 1, tu peux parler sans effort" },
    ] },
    MOBILITE_QUOTIDIENNE,
    { title: "Relâcher (5 min)", items: [
      { name: "Respiration carrée", detail: "4 s inspire · 4 s bloque · 4 s expire · 4 s bloque · 3 min" },
      { name: "Jambes au mur", detail: "2 min, respiration lente par le nez" },
    ] },
    { title: "Récupérer", items: [
      { name: "Hydratation", detail: "2,5 à 3 L d'eau dans la journée" },
      { name: "Sommeil", detail: "8 h visées, écrans coupés 30 min avant" },
    ] },
  ],
});

// ── Bloc 0 : tests ───────────────────────────────────────────
function testsSession(ctx: Ctx): PlanSession {
  const base = { date: ctx.date, kind: "test" as SessionKind };
  // semaine 1 : les tests démarrent le jour du début du programme (le foot du lundi reste fixe)
  const shift = ctx.week === 1 && ctx.wd !== 1 ? weekday(PROGRAM_START) - 2 : 0;
  const key = `${ctx.week}-${ctx.wd - shift}`;
  const s2oh = ctx.data.maxes.s2oh;
  switch (key) {
    case "1-1":
    case "2-1":
      return foot(ctx);
    case "1-2":
      return maxTestSession(ctx, "s2oh", "Premier chiffre de référence, au lendemain du foot : épaules fraîches, jambes peu sollicitées.");
    case "1-6":
      return {
        ...base, kind: "mobilite", title: "Zone 2 longue + tests mobilité", durationMin: 80,
        focus: "Cardio facile en mixte, puis on mesure ta mobilité de départ.",
        sections: [
          { title: "Cardio", items: [
            { name: "Course zone 2", detail: "30 min" },
            { name: "Rameur zone 2", detail: "10 min" },
            { name: "SkiErg zone 2", detail: "10 min" },
          ] },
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
      return lowerPrep(ctx, 60, "Reprise squat et soulevé de terre",
        "Première séance de reprise : charges légères, on cale la technique et l'amplitude. Aucune série dure.");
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
    case "2-2":
      return lowerPrep(ctx, 67.5, "Technique squat et soulevé de terre",
        "On monte un peu : séries propres, tempo contrôlé à la descente. Tu dois finir en te disant que c'était facile.");
    case "2-3":
      return {
        ...base, title: "Test rameur + zone 2", durationMin: 55,
        focus: "Test court puis cardio facile.",
        sections: [
          { title: "Test", items: [{ name: "45 cal rameur", detail: "chrono", testId: "row_45" }] },
          { title: "Cardio", items: [{ name: "Course zone 2", detail: "30 min" }] },
        ],
      };
    case "2-4":
      return testsUpper(ctx);
    case "2-5":
      return {
        ...base, title: "Test Metcon X", durationMin: 60,
        focus: "Version individuelle complète, cap 25 min. Note ton chrono et tes passages.",
        sections: [
          { title: "Échauffement (15 min)", items: [
            { name: "Rameur + mouvements à vide", detail: "1 tour de chaque à 50 %" },
          ]},
          { title: "Test", items: [metconX(ctx)] },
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
    // semaine 3 : préparation des tests de force (charges qui montent, volume qui baisse)
    case "3-1":
    case "4-1":
      return foot(ctx);
    case "3-2":
      return openers(ctx, "squat");
    case "3-3":
      return intervals(ctx);
    case "3-4":
      return testsUpper(ctx);
    case "3-5":
      return maxTestSession(ctx, "squat", "Après 2 semaines de reprise et tes doubles lourds de mardi : jambes fraîches, technique calée.");
    case "3-6":
      return zone2(ctx);
    // semaine 4 : les tests de force, chacun avec un jour de repos actif avant
    case "4-2":
      return openers(ctx, "deadlift");
    case "4-3":
      return { ...zone2(ctx), title: "Zone 2 courte + mobilité", focus: "Récupération active avant le test de soulevé de terre : on fait circuler, rien de plus." };
    case "4-4":
      return testsUpper(ctx);
    case "4-5":
      return maxTestSession(ctx, "deadlift", "Une semaine après le test squat, 3 jours après tes doubles lourds : dos frais.");
    case "4-6":
      return zone2(ctx);
    default:
      return REST(ctx);
  }
}

/** Reprise squat + soulevé de terre : technique, tempo, mobilité, charges qui montent semaine après semaine. */
function lowerPrep(ctx: Ctx, pct: number, title: string, focus: string): PlanSession {
  const light = pct < 70;
  return {
    date: ctx.date, kind: "force", title, durationMin: 70, focus,
    sections: [
      { title: "Échauffement (12 min)", items: [
        { name: "Vélo ou rameur facile", detail: "5 min" },
        { name: "Hanches et chevilles : 90/90, genou au mur", detail: "5 min" },
        { name: "Charnière : good morning bâton, hip hinge", detail: "2 × 10" },
      ] },
      { title: "Squat", items: [
        warmup(ctx, "Back squat", "squat", pct),
        lift(ctx, "Back squat", "squat", pct, light ? "4 × 5" : "5 × 3"),
        ...(light ? [{ name: "Squat tempo 3 s descente", detail: "2 × 5 · même charge que la dernière montée · repos 2 min" }] : []),
      ] },
      { title: "Soulevé de terre", items: [
        warmup(ctx, "Deadlift", "deadlift", pct),
        lift(ctx, "Deadlift", "deadlift", pct, light ? "4 × 4" : "4 × 3"),
        { name: light ? "Soulevé de terre roumain" : "Hip thrust", detail: `3 × ${light ? 8 : 10} · repos 90 s` },
      ] },
      { title: "WOD", items: [wodItem(pick(FINISH_LOWER, weekNo(ctx)), kit(ctx))] },
      { title: "Gainage", items: [{ name: "Gainage dynamique : dead bug, bird dog", detail: "2 × 8/côté, repos 1 min" }] },
    ],
  };
}

/** Ouvertures lourdes avant un test : doubles à 80-85 % sur le lift testé, l'autre en technique. */
function openers(ctx: Ctx, heavy: "squat" | "deadlift"): PlanSession {
  const sq = heavy === "squat";
  return {
    date: ctx.date, kind: "force", title: sq ? "Squat lourd + soulevé de terre technique" : "Soulevé de terre lourd + squat technique", durationMin: 65,
    focus: `Quelques doubles à 80-85 % au ${sq ? "squat" : "soulevé de terre"} pour sentir le lourd sans fatigue : le test est vendredi. L'autre lift reste léger et propre.`,
    sections: [
      { title: "Échauffement (12 min)", items: [
        { name: "Vélo ou rameur facile", detail: "5 min" },
        { name: "Hanches et chevilles : 90/90, genou au mur", detail: "5 min" },
        { name: "Charnière : good morning bâton, hip hinge", detail: "2 × 10" },
      ] },
      { title: sq ? "Squat (lourd)" : "Soulevé de terre (lourd)", items: [
        warmup(ctx, sq ? "Back squat" : "Deadlift", heavy, 82.5),
        lift(ctx, sq ? "Back squat" : "Deadlift", heavy, 82.5, "3 × 2"),
      ] },
      { title: sq ? "Soulevé de terre (technique)" : "Squat (technique)", items: [
        warmup(ctx, sq ? "Deadlift" : "Back squat", sq ? "deadlift" : "squat", 72.5),
        lift(ctx, sq ? "Deadlift" : "Back squat", sq ? "deadlift" : "squat", 72.5, sq ? "4 × 3" : "4 × 4"),
      ] },
      { title: "Gainage", items: [{ name: "Gainage : planche, hollow, side plank", detail: "3 tours de 40 s, repos 30 s" }] },
    ],
  };
}

/** Haut du corps du bloc de reprise : jerk, press, tirages. */
function testsUpper(ctx: Ctx): PlanSession {
  return {
    date: ctx.date, kind: "force", title: "Haut du corps technique", durationMin: 60,
    focus: "Jerk, press, poussée en séries longues.",
    sections: [{ title: "Force", items: [
      lift(ctx, "Push jerk", "s2oh", 65, "5 × 3"),
      lift(ctx, "Strict press", "s2oh", 70, "4 × 6", 0.75),
      { name: "DB bench", detail: `3 × 15 · ${ctx.data.settings.dbKg} kg` },
      { name: "Tractions", detail: "4 × max − 2" },
      { name: "Rowing haltère", detail: "3 × 12/côté" },
    ]}, { title: "WOD", items: [wodItem(pick(FINISH_UPPER, weekNo(ctx) + 1), kit(ctx))] }],
  };
}

// ── Foot du lundi soir ───────────────────────────────────────
function foot(ctx: Ctx): PlanSession {
  return {
    date: ctx.date, kind: "foot", title: "Foot à 7", durationMin: 75,
    focus: "2 × 30 min, temps de jeu variable selon les rotations. Ta séance d'intensité du lundi : sprints répétés, changements de direction. Lance Strava, l'app récupère tes stats et les rattache toute seule.",
    sections: [
      { title: "Avant (10 min)", items: [
        { name: "Activation hanches et chevilles", detail: "fentes, pas chassés, montées de genoux · 5 min" },
        { name: "Accélérations progressives", detail: "4 × 20 m" },
      ] },
      { title: "Match · 2 × 30 min", items: [
        { name: "1re mi-temps", detail: "30 min" },
        { name: "2e mi-temps", detail: "30 min · bois entre les deux" },
      ] },
      { title: "Après", items: [
        { name: "Retour au calme", detail: "5 min de marche, étirements légers mollets et ischios" },
        { name: "Recharge", detail: "protéines + glucides et 500 mL d'eau dans l'heure" },
      ] },
    ],
  };
}

/** Foot d'hier soir (Strava) : charge relative à tes matchs habituels. */
export function lastFootLoad(data: AppData, date: string): { ratio: number; effort: number } | null {
  const y = addDays(date, -1);
  const games = data.sessions.filter((s) => s.strava && /soccer|football/i.test(s.strava.sport));
  const g = games.find((s) => s.date === y);
  if (!g?.strava) return null;
  const load = (x: typeof g) => x.strava?.effort ?? Math.round((x.strava!.movingTimeS / 60) * ((x.strava!.avgHr ?? 140) / 140));
  const others = games.filter((s) => s !== g).map(load).filter((v) => v > 0);
  const avg = others.length ? others.reduce((a, b) => a + b, 0) / others.length : load(g);
  return { effort: load(g), ratio: load(g) / (avg || 1) };
}

// ── Blocs généraux ───────────────────────────────────────────
// Variation d'une semaine à l'autre : dans un même bloc, le schéma du lift principal tourne
// (séries × reps, intensité qui va avec) et les exercices secondaires changent chaque semaine.

/** Schéma du squat / deadlift en accumulation, selon la semaine du bloc : [séries × reps, écart de %]. */
const ACC_SQUAT: [string, number][] = [["4 × 6", 0], ["5 × 5", 2.5], ["3 × 8", -5], ["6 × 4", 2.5]];
const ACC_DEAD: [string, number][] = [["4 × 5", 0], ["5 × 3", 5], ["3 × 6", -2.5], ["4 × 4", 2.5]];

function mainScheme(ctx: Ctx, p: { pct: number; scheme: string }, table: [string, number][]): { pct: number; scheme: string } {
  if (ctx.deload || ctx.block.type !== "accumulation") return p;
  const [scheme, d] = table[(ctx.week - 1) % table.length];
  return { scheme, pct: p.pct + d };
}

/** Exercice secondaire du mardi : tourne chaque semaine. */
function lowerSecondary(ctx: Ctx): PlanItem {
  const db = ctx.data.settings.dbKg, sb = ctx.data.settings.sandbagKg;
  const n = weekNo(ctx);
  if (ctx.deload) return { name: "Fentes marchées haltères", detail: `2 × 10/jambe · ${db} kg · repos 90 s` };
  if (ctx.block.type === "accumulation") {
    const list: (() => PlanItem)[] = [
      () => lift(ctx, "Front squat", "squat", 72.5, "3 × 5", 0.85),
      () => ({ name: "Bulgarian split squat haltères", detail: `3 × 8/jambe · ${db} kg · repos 90 s` }),
      () => lift(ctx, "Squat pause 2 s", "squat", 62.5, "3 × 4"),
      () => ({ name: "Fentes marchées haltères", detail: `3 × 10/jambe · ${db} kg · repos 90 s` }),
      () => ({ name: "Step-ups sandbag", detail: `3 × 10/jambe · ${sb} kg · repos 90 s` }),
    ];
    return list[n % list.length]();
  }
  return n % 2 === 0 ? lift(ctx, "Front squat", "squat", 80, "3 × 3", 0.85) : lift(ctx, "Squat pause 2 s", "squat", 72.5, "3 × 2");
}

function lowerBody(ctx: Ctx): PlanSession {
  const p = mainScheme(ctx, strengthParams(ctx), ACC_SQUAT);
  const ff = lastFootLoad(ctx.data, ctx.date);
  const sb = ctx.data.settings.sandbagKg;
  const sbScheme = ctx.deload ? "2 × 12" : ctx.block.type === "accumulation" ? "4 × 15" : ctx.block.type === "intensification" ? "3 × 20" : "2 × 30";
  const dbl = doubled(ctx);
  const s: PlanSession = {
    date: ctx.date, kind: "force", title: dbl ? "Force bas du corps + footing" : "Force bas du corps", durationMin: 70 + (more(ctx) ? 10 : 0) + (dbl ? 30 : 0),
    focus: (dbl ? `${DOUBLE_NOTE} ` : "") + (ff && ff.ratio >= 1.3
      ? `Gros match hier (charge ${ff.effort}, ${Math.round(ff.ratio * 100)} % de ta moyenne) : prends l'option allégée si les jambes sont lourdes, et échauffe les ischios plus longtemps.`
      : `Squat ${p.scheme} cette semaine. Choisis ton option du jour : les charges se calent série par série.${ff ? ` Match d'hier dans ta moyenne (charge ${ff.effort}).` : ""}`),
    sections: [
      { title: dbl ? "Matin · force" : "Force", items: [
        warmup(ctx, "Back squat", "squat", p.pct),
        lift(ctx, "Back squat", "squat", p.pct, p.scheme),
        ...backoff(ctx, "Back squat", "squat", p.pct),
        ...bonus(ctx, "squat", "Back squat"),
        lowerSecondary(ctx),
        ...(more(ctx) ? [{ name: "Leg curl ou Nordic curl", detail: "3 × 8 · descente lente, 3 s · repos 90 s" }] : []),
      ]},
      ctx.deload
        ? { title: "Endurance musculaire", items: [{ name: "Sandbag squats", detail: `${sbScheme} · ${sb} kg, repos 90 s` }] }
        : { title: "WOD", items: [wodItem(pick(v2(ctx) ? WODS_LOWER : FINISH_LOWER, weekNo(ctx)), kit(ctx))] },
      { title: "Gainage", items: [{ name: "Gainage : planche, hollow, side plank", detail: "3 tours de 40 s, repos 30 s" }] },
      ...(dbl ? [{ title: "Soir · footing (30 min)", items: [{
        name: "Footing zone 2",
        detail: `30 min (${hrZonesBpm(ctx.data).z2.join("–")} bpm)${pace(ctx, "easy")}, conversationnel, sur du plat`,
      }] }] : []),
    ],
  };
  return dbl ? splitDay(s, { title: "Force bas du corps", kind: "force", durationMin: s.durationMin - 30, focus: s.focus.replace(`${DOUBLE_NOTE} `, "") }, { title: "Footing zone 2", kind: "endurance", durationMin: 30, focus: "Au moins 6 h après la force, à une allure où tu peux parler. Pas le temps ? Saute celle-ci, pas la force.", note: [pace(ctx, "easy").replace(/[()]/g, "").trim(), `${hrZonesBpm(ctx.data).z2.join("–")} bpm`].filter(Boolean).join(" · ") }) : s;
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
      ? { name: "VO2max course", detail: `${Math.min(4 + w + (more(ctx) ? 1 : 0), 8)} × 3 min allure 3 km${pace(ctx, "vo2")}, récup 2 min` }
      : { name: "Seuil long", detail: `3 × 2 km allure seuil${pace(ctx, "seuil")}, récup 2 min` };
  } else {
    main = { name: "Allure compétition", detail: `3 × 1 km allure 3 km cible${pace(ctx, "p3k")}, récup 2 min` };
  }
  return {
    date: ctx.date, kind: "endurance", title: "Endurance intervalles", durationMin: 60 + (more(ctx) ? 15 : 0),
    focus: more(ctx) ? "La qualité de course, puis le ski sous fatigue, puis 10 min de footing très lent pour ajouter du volume facile." : "La qualité de course. Puis le ski sous fatigue.",
    sections: [
      { title: "Échauffement", items: [{ name: "Footing + gammes", detail: `15 min${pace(ctx, "easy")}` }] },
      { title: "Bloc principal", items: [main] },
      { title: "Finisher", items: [
        { name: "SkiErg", detail: ctx.block.type === "accumulation" ? "8 min technique, allure régulière" : "4 × 2 min allure compétition, récup 1 min" },
      ]},
      ...(more(ctx) ? [{ title: "Retour au calme", items: [{ name: "Footing très lent", detail: `10 min${pace(ctx, "easy")}` }] }] : []),
    ],
  };
}

/** Développé de la semaine (tourne) : strict press, push press, strict press lourd, Z press. */
function pressOfWeek(ctx: Ctx, p: { pct: number }): PlanItem {
  const n = weekNo(ctx);
  const base = Math.max(p.pct - 5, 60);
  if (ctx.deload) return lift(ctx, "Strict press", "s2oh", 62.5, "3 × 6", 0.75);
  const list: (() => PlanItem)[] = [
    () => lift(ctx, "Strict press", "s2oh", base, "4 × 6", 0.75),
    () => lift(ctx, "Push press", "s2oh", base + 5, "4 × 4", 0.9),
    () => lift(ctx, "Strict press", "s2oh", Math.min(base + 7.5, 85), "5 × 4", 0.75),
    () => ({ name: "Z press haltères", detail: `3 × 8 · assis au sol, jambes tendues · ${ctx.data.settings.dbKg} kg · repos 90 s` }),
  ];
  return list[n % list.length]();
}

/** Tirage de la semaine (tourne). */
function pullOfWeek(ctx: Ctx): PlanItem {
  const list: PlanItem[] = [
    { name: "Tractions lestées ou strictes", detail: "4 × 5-8 · repos 2 min" },
    { name: "Rowing barre Pendlay", detail: "4 × 6 · dos à plat, barre repart du sol · repos 2 min" },
    { name: "Tractions strictes + rowing haltère", detail: "3 × max − 1 puis 3 × 10/côté · repos 90 s" },
  ];
  return list[weekNo(ctx) % list.length];
}

function upperBody(ctx: Ctx): PlanSession {
  const p = strengthParams(ctx);
  const db = ctx.data.settings.dbKg;
  const acc = ctx.block.type === "accumulation";
  // le split jerk entre au programme : en accumulation il alterne avec le push jerk comme mouvement principal,
  // et l'autre style est travaillé juste derrière ; ensuite, c'est le split jerk qui porte le lourd
  const split = !acc || weekNo(ctx) % 2 === 0;
  const main = split ? "Split jerk" : "Push jerk";
  const second = split ? "Push jerk" : "Split jerk";
  const benchScheme = ctx.deload ? "2 × 15" : acc ? "4 × 15" : ctx.block.type === "intensification" ? "3 × 20" : "2 × 30";
  const dbl = doubled(ctx);
  const z2 = { name: "Rameur, vélo ou course facile", detail: `${dbl ? 40 : 25} min zone 2 (${hrZonesBpm(ctx.data).z2.join("–")} bpm), conversationnel` };
  const s: PlanSession = {
    date: ctx.date, kind: "force", title: `${main} + force haut du corps`, durationMin: 95 + (more(ctx) ? 10 : 0) + (dbl ? 15 : 0),
    focus: dbl
      ? `${DOUBLE_NOTE} Le matin, ${main.toLowerCase()} en principal${acc ? `, ${second.toLowerCase()} derrière` : ""} : le jerk est ton plus gros levier sur le S2OH. Le soir, 40 min de zone 2.`
      : `${main} en principal cette semaine${acc && !ctx.deload ? `, ${second.toLowerCase()} derrière` : ""} : le jerk est ton plus gros levier sur le S2OH. Puis le cardio facile.`,
    sections: [
      { title: dbl ? "Matin · technique" : "Technique", items: [{ name: "Drills split jerk", detail: "8 min barre à vide : dip & drive, réception en fente (pied avant à plat, genou arrière souple), jerk balance" }] },
      { title: "Force", items: [
        warmup(ctx, main, "s2oh", acc ? p.pct : p.pct),
        lift(ctx, main, "s2oh", p.pct, acc ? "5 × 3" : p.scheme),
        ...(acc && !ctx.deload ? [lift(ctx, second, "s2oh", Math.max(p.pct - 7.5, 60), split ? "3 × 3" : "4 × 2")] : []),
        ...bonus(ctx, "s2oh", main),
        pressOfWeek(ctx, p),
        pullOfWeek(ctx),
        ...(more(ctx) ? [{ name: "DB bench + rowing haltère", detail: `3 × 12 de chaque en superset · ${db} kg · repos 90 s` }] : []),
      ]},
      ctx.deload
        ? { title: "Endurance musculaire", items: [
            { name: "DB bench", detail: `${benchScheme} · ${db} kg · repos 90 s` },
            { name: "Rowing haltère", detail: "3 × 12/côté · repos 60 s" },
          ] }
        : { title: "WOD", items: [wodItem(pick(v2(ctx) ? WODS_UPPER : FINISH_UPPER, weekNo(ctx)), kit(ctx))] },
      dbl ? { title: "Soir · zone 2 (40 min)", items: [z2] } : { title: "Cardio zone 2 (25 min)", items: [z2] },
    ],
  };
  return dbl ? splitDay(s, { title: `${main} + force haut du corps`, kind: "force", durationMin: s.durationMin - 40, focus: s.focus.replace(`${DOUBLE_NOTE} Le matin, `, "").replace(" Le soir, 40 min de zone 2.", "").replace(/^./, (c) => c.toUpperCase()) }, { title: "Zone 2", kind: "endurance", durationMin: 40, focus: "Au moins 6 h après la séance du matin, à une allure où tu peux parler. Pas le temps ? Saute celle-ci, pas la force.", note: `Rameur, vélo ou course · ${hrZonesBpm(ctx.data).z2.join("–")} bpm` }) : s;
}

/**
 * Lundi sans foot : du moteur sur ergo à allure tempo (ATHX Endurance, Metcon X), puis du volume haut du corps
 * qui laisse les jambes fraîches pour le squat du mardi.
 */
function engineUpper(ctx: Ctx): PlanSession {
  if (ctx.deload || isMaxWeek(ctx)) {
    return { ...zone2(ctx, isMaxWeek(ctx) ? 30 : undefined), title: isMaxWeek(ctx) ? "Zone 2 courte + mobilité" : "Zone 2 + mobilité",
      focus: isMaxWeek(ctx) ? "Semaine des maxima, squat demain : on fait circuler, rien de plus." : "Semaine allégée : cardio facile et mobilité, rien de dur." };
  }
  const db = ctx.data.settings.dbKg;
  const z3 = hrZonesBpm(ctx.data).z3.join("–");
  const ergo: PlanItem = weekNo(ctx) % 2 === 0
    ? { name: "SkiErg tempo", detail: `5 × 4 min allure tempo (${z3} bpm), récup 1 min` }
    : { name: "Rameur tempo", detail: `3 × 2000 m allure tempo (${z3} bpm), récup 2 min` };
  return {
    date: ctx.date, kind: "mixte", title: "Moteur + haut du corps", durationMin: 75,
    focus: "Le lundi sans foot : du cardio à allure tempo sur ergo, puis du volume haut du corps. Les jambes restent fraîches pour le squat de demain.",
    sections: [
      { title: "Échauffement (10 min)", items: [
        { name: "Rameur facile", detail: "5 min" },
        { name: "Épaules : dislocations, rotations, thoracique", detail: "5 min" },
      ] },
      { title: "Moteur", items: [ergo] },
      { title: "Haut du corps (volume)", items: [
        { name: "DB bench", detail: `4 × 12 · ${db} kg · repos 90 s` },
        { name: "Tractions strictes", detail: "4 × max − 2 · repos 90 s" },
        { name: "Rowing haltère", detail: `4 × 12/côté · ${db} kg · repos 60 s` },
        { name: "Farmer carry", detail: "3 × 40 m · haltères lourds · repos 60 s" },
      ] },
      { title: "Gainage", items: [{ name: "Gainage : planche, hollow, side plank", detail: "3 tours de 40 s, repos 30 s" }] },
    ],
  };
}

function zone2(ctx: Ctx, fixed?: number): PlanSession {
  const minutes = fixed ?? ((ctx.deload ? 40 : ctx.block.type === "accumulation" ? [45, 50, 60, 70][Math.min(ctx.week - 1, 3)] : ctx.block.type === "intensification" ? 55 : 45)
    + (ctx.date >= V2_FROM && !ctx.deload && ctx.block.type !== "affutage" ? 10 : 0));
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


/** Accessoire chaîne postérieure de la semaine (tourne). */
function posteriorAccessory(ctx: Ctx): PlanItem {
  if (ctx.deload) return { name: "Hip thrust", detail: "2 × 10 · repos 90 s" };
  const list: (() => PlanItem)[] = [
    () => ({ name: "Hip thrust", detail: "3 × 10 · repos 90 s" }),
    () => lift(ctx, "Soulevé de terre roumain", "deadlift", 60, "3 × 8"),
    () => ({ name: "Good morning barre", detail: "3 × 8 · léger, dos neutre, amplitude contrôlée · repos 90 s" }),
    () => ({ name: "Kettlebell swings lourds", detail: "4 × 15 · repos 60 s" }),
  ];
  return list[weekNo(ctx) % list.length]();
}

function posterior(ctx: Ctx): PlanSession {
  const p = mainScheme(ctx, strengthParams(ctx), ACC_DEAD);
  const deadlift: PlanItem = ctx.block.type === "specifique"
    ? lift(ctx, "Deadlift format compétition", "deadlift", 85, "2 fenêtres de 1 min, 3 reps en singles rapides")
    : lift(ctx, "Deadlift", "deadlift", p.pct, p.scheme);
  // une semaine sur trois : un benchmark CrossFit pour mesurer l'endurance musculaire
  const n = weekNo(ctx);
  const bench = !ctx.deload && n % 3 === 2 ? pick(BENCHMARKS, Math.floor(n / 3)) : null;
  const metcon = wodItem(bench ?? pick(v2(ctx) ? METCONS_X2 : METCONS_X, n), kit(ctx));
  return {
    date: ctx.date, kind: "mixte", title: "Force postérieure + metcon", durationMin: 70 + (more(ctx) ? 10 : 0),
    focus: `Deadlift ${ctx.block.type === "specifique" ? "format compétition" : p.scheme} puis metcon à allure compétition.`,
    sections: [
      { title: "Force", items: [
        warmup(ctx, "Deadlift", "deadlift", ctx.block.type === "specifique" ? 85 : p.pct),
        deadlift,
        ...backoff(ctx, "Deadlift", "deadlift", p.pct),
        ...bonus(ctx, "deadlift", "Deadlift"),
        posteriorAccessory(ctx),
        ...(more(ctx) ? [{ name: "Farmer carry", detail: "4 × 40 m · haltères lourds, épaules basses · repos 60 s" }] : []),
      ]},
      { title: bench ? "Benchmark" : "Metcon", items: [ctx.deload ? { name: "Metcon léger", detail: "EMOM 10 min à 60 %", steps: [
        { name: "DB ground to overhead", detail: `8 · ${ctx.data.settings.dbKg} kg`, cue: "minutes impaires" },
        { name: "Rameur", detail: "10 cal", cue: "minutes paires" },
      ], circuit: { rounds: 5, work: 60, rest: 0 }, sets: 1 } : metcon] },
    ],
  };
}

/** Samedi : la séance spécifique, puis 20 min de zone 2 pour le volume facile (programme v2). */
function specific(ctx: Ctx): PlanSession {
  const s = specificBase(ctx);
  if (!more(ctx)) return s;
  return {
    ...s, durationMin: s.durationMin + 20,
    sections: [...s.sections, { title: "Retour au calme · zone 2 (20 min)", items: [
      { name: "Rameur ou vélo facile", detail: `20 min zone 2 (${hrZonesBpm(ctx.data).z2.join("–")} bpm)` },
    ] }],
  };
}

function specificBase(ctx: Ctx): PlanSession {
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
            { ...metconX(ctx), name: "Metcon X · première moitié", detail: "pour le temps, allure 80 %", testId: undefined,
              steps: metconXSteps(kit(ctx), false).slice(0, 4) },
          ]}] };
  }
  if (t === "intensification") {
    return ctx.week % 2 === 1
      ? { ...base, kind: "endurance", title: "Brick allure compétition",
          focus: "Le 3 km à allure cible, puis le ski sans relâcher.",
          sections: [{ title: "Brick", items: [{ name: "3 km allure cible + SkiErg 10 min", detail: `note les mètres${pace(ctx, "p3k") ? ` · course${pace(ctx, "p3k")}` : ""}` }] }] }
      : { ...base, kind: "mixte", title: "Metcon X complet",
          focus: "Version entière, cap 25 min.", sections: [{ title: "Test", items: [
            metconX(ctx)] }] };
  }
  // spécifique : rotation des trois simulations
  const sims: PlanSession[] = [
    { ...base, date: ctx.date, kind: "force", title: "Répétition format Strength",
      focus: "On répète le timing de la compétition, mais sans aller au max : le dernier palier s'arrête à ta charge d'ouverture.",
      sections: [
        { title: "S2OH · fenêtre de 5 min", items: [
          { name: "Montée jusqu'à l'ouverture", detail: `5 paliers jusqu'à 92,5 %${pctLoad(ctx.data.maxes, "s2oh", 92.5) ? ` (${fmtKg(pctLoad(ctx.data.maxes, "s2oh", 92.5)!)})` : ""}`, warmup: true },
        ]},
        { title: "Back squat · fenêtre de 5 min", items: [
          { name: "Montée jusqu'à l'ouverture", detail: `2 reps à 87,5 %${pctLoad(ctx.data.maxes, "squat", 87.5) ? ` (${fmtKg(pctLoad(ctx.data.maxes, "squat", 87.5)!)})` : ""}`, warmup: true },
        ]},
        { title: "Deadlift · 2 fenêtres de 1 min", items: [
          { name: "Ouverture", detail: `3 reps à 85 %${pctLoad(ctx.data.maxes, "deadlift", 85) ? ` (${fmtKg(pctLoad(ctx.data.maxes, "deadlift", 85)!)})` : ""}, singles rapides`, warmup: true },
        ]},
      ] },
    { ...base, date: ctx.date, kind: "test", title: "Simulation Endurance",
      focus: "3 km puis ski jusqu'à 24 min.",
      sections: [{ title: "Simulation", items: [{ name: "3 km + SkiErg", detail: "mètres", testId: "endurance_sim" }] }] },
    { ...base, date: ctx.date, kind: "test", title: "Simulation Metcon X",
      focus: "Version complète, cap 25 min.",
      sections: [{ title: "Simulation", items: [metconX(ctx)] }] },
  ];
  return sims[(ctx.week - 1) % sims.length];
}

function taper(ctx: Ctx): PlanSession {
  // jours restants avant la compétition du bloc (samedi pour Bruxelles et Madrid, dimanche pour Paris)
  const k = ctx.block.comp ? diffDays(ctx.date, ctx.block.comp) : 99;
  if (k < 0) return REST(ctx);
  if (ctx.wd === 1 && k >= 4 && footDay(ctx.date)) {
    return { ...foot(ctx), title: "Foot tranquille (ou repos)",
      focus: "Semaine de compétition : joue détendu, sans sprint ni duel à fond. Le moindre pépin coûte plus cher que le match." };
  }
  const plan: Record<number, { title: string; items: PlanItem[] } | "rest"> = {
    5: { title: "Haut du corps léger", items: [lift(ctx, "Split jerk", "s2oh", 80, "4 × 1"), { name: "DB bench", detail: "2 × 10" }] },
    4: { title: "Force légère", items: [
      lift(ctx, "Back squat", "squat", 75, "3 × 2"), lift(ctx, "Deadlift", "deadlift", 75, "2 × 2"), lift(ctx, "Split jerk", "s2oh", 80, "3 × 1"),
    ] },
    3: { title: "Activation course", items: [{ name: "Course", detail: "20 min facile + 4 × 1 min allure 3 km" }, { name: "SkiErg", detail: "3 × 1 min allure" }] },
    2: "rest",
    1: { title: "Activation courte", items: [{ name: "Rameur + SkiErg", detail: "10 min facile + 3 accélérations" }, { name: "Barre légère", detail: "jerk, squat, deadlift : 2 × 2 à 60 %" }] },
  };
  const p = plan[k];
  if (!p || p === "rest") return { ...REST(ctx), title: k === 2 ? "Repos actif" : "Repos" };
  return {
    date: ctx.date, kind: k === 3 ? "endurance" : k === 1 ? "mixte" : "force", title: p.title, durationMin: 40,
    focus: "Volume divisé par deux. Tu arrives frais, pas rouillé.",
    sections: [{ title: "Séance", items: p.items }],
  };
}

function recovery(ctx: Ctx): PlanSession {
  if (ctx.wd === 1 && footDay(ctx.date)) return { ...foot(ctx), focus: "Semaine de récup : joue pour le plaisir, sans te mettre dans le rouge." };
  if (ctx.wd === 7 || ctx.wd === 4) return REST(ctx);
  return {
    date: ctx.date, kind: "endurance", title: "Actif léger", durationMin: 45,
    focus: "Bouger sans fatigue. Débrief de la compétition : qu'est-ce qui t'a coûté le plus de places ?",
    sections: [
      { title: "Au choix", items: [{ name: "Vélo, natation, course facile", detail: "30-45 min zone 1-2" }] },
      MOBILITE_QUOTIDIENNE,
    ],
  };
}

export function testComp(data: AppData): { name: string; date: string } | null {
  const c = data.settings.testComp ?? "bruxelles";
  if (c === "aucune") return null;
  return { name: TEST_COMP_NAME[c], date: data.settings.testDate ?? TEST_COMP_DATE[c] };
}

export function competitionFor(data: AppData, date: string): string | null {
  const t = testComp(data);
  if (t && date === t.date) return `ATHX ${t.name}`;
  if (date === data.settings.madridDate) return "ATHX Madrid";
  return null;
}

// ── Décalage d'une séance (« pas en forme aujourd'hui ») ────────────
// La séance du jour décalé passe au lendemain et toute la suite de la semaine glisse d'un jour.
// Le foot du lundi et les compétitions ne bougent pas. Pour rester dans la semaine, on consomme
// d'abord le jour de repos ; si ce n'est pas possible, la séance la moins utile de la semaine saute.

/** Moins c'est utile à ce moment, plus ça saute en premier quand la semaine déborde. */
const KEEP: Record<SessionKind, number> = { repos: 0, mobilite: 1, endurance: 2, mixte: 3, foot: 9, force: 4, test: 5, competition: 9 };

const isFixed = (s: PlanSession) => s.kind === "foot" || s.kind === "competition" || !!s.custom;

export interface WeekShift { sessions: PlanSession[]; dropped: PlanSession[] }

export function shiftedWeek(data: AppData, monday: string): WeekShift | null {
  const posts = (data.postponed ?? []).filter((d) => d >= monday && d <= addDays(monday, 6));
  if (!posts.length) return null;
  const base = Array.from({ length: 7 }, (_, i) => baseSessionFor(data, addDays(monday, i)));
  const slots = base.map((s, i) => ({ i, s })).filter((x) => !isFixed(x.s) && x.s.date >= PROGRAM_START);
  const queue = slots.map((x) => x.s);
  const dropped: PlanSession[] = [];
  // on ne décale que vers l'avant : ce qui est avant le premier jour décalé reste en place
  const first = Math.min(...slots.map((x, k) => (posts.includes(x.s.date) ? k : 99)));
  const tail = queue.slice(first);
  if (first === 99) return null;
  const tailSlots = slots.slice(first).filter((x) => !posts.includes(x.s.date)).length;
  while (tail.length > tailSlots) {
    // 1) un jour de repos de la fin de semaine ; 2) sinon la séance la moins prioritaire (la plus tardive à égalité)
    let k = -1;
    for (let j = tail.length - 1; j >= 0; j--) if (tail[j].kind === "repos") { k = j; break; }
    if (k < 0) {
      let best = Infinity;
      for (let j = tail.length - 1; j >= 0; j--) if (KEEP[tail[j].kind] < best) { best = KEEP[tail[j].kind]; k = j; }
    }
    const [gone] = tail.splice(k, 1);
    if (gone.kind !== "repos") dropped.push(gone);
  }
  const out = [...base];
  let q = 0;
  for (let k = 0; k < slots.length; k++) {
    const { i, s } = slots[k];
    if (k < first) continue;
    if (posts.includes(s.date)) {
      out[i] = {
        ...REST({ data, block: s.block ?? BLOCKS[0], week: s.week ?? 1, deload: false, wd: weekday(s.date), date: s.date }),
        title: "Séance décalée", block: s.block, week: s.week, deload: s.deload, postponed: true,
        focus: "Pas en forme aujourd'hui : on décale à demain. Dors, marche un peu, hydrate-toi. La semaine s'est recalée toute seule.",
      };
    } else {
      const moved = tail[q++];
      out[i] = moved ? { ...moved, date: s.date, movedFrom: moved.date !== s.date ? moved.date : undefined } : base[i];
    }
  }
  if (dropped.length) {
    const lastPost = [...out].reverse().find((x) => x.postponed);
    if (lastPost) lastPost.focus += ` Pour garder une semaine tenable, « ${dropped.map((x) => x.title).join(" », « ")} » saute cette semaine.`;
  }
  return { sessions: out, dropped };
}

/** Peut-on décaler la séance de ce jour ? (pas le foot, ni une compétition, ni un jour de repos, ni le dimanche) */
export function canPostpone(data: AppData, date: string, today: string): boolean {
  if (date < today || date < PROGRAM_START || weekday(date) === 7) return false;
  const s = sessionFor(data, date);
  return !s.postponed && s.kind !== "repos" && s.kind !== "foot" && s.kind !== "competition";
}

/** Aperçu de la semaine si on décale ce jour (pour confirmer). */
export function previewPostpone(data: AppData, date: string): WeekShift | null {
  const monday = addDays(date, 1 - weekday(date));
  return shiftedWeek({ ...data, postponed: [...(data.postponed ?? []), date] }, monday);
}

/** Jour avec lequel la séance de ce jour a été échangée (échange actif). */
export function swapOf(data: AppData, date: string): string | undefined {
  const s = data.swaps?.[date];
  if (!s || s.off) return undefined;
  const back = data.swaps?.[s.with];
  return back && !back.off && back.with === date ? s.with : undefined;
}

function baseSessionFor(data: AppData, date: string): PlanSession {
  // une séance adaptée ce jour-là (coach, version express) passe avant l'échange
  const other = data.overrides?.[date] ? undefined : swapOf(data, date);
  if (other) {
    const src = rawSessionFor(data, other);
    return { ...src, date, movedFrom: undefined, swappedWith: other };
  }
  return rawSessionFor(data, date);
}

function rawSessionFor(data: AppData, date: string): PlanSession {
  const o = data.overrides?.[date];
  if (o) {
    const block = blockFor(date);
    return {
      date, title: o.title, focus: o.focus, kind: o.kind, durationMin: o.durationMin,
      sections: o.sections ?? [{ title: "Séance", items: o.items }],
      block, week: block ? weekInBlock(block, date) : undefined, custom: true, reason: o.reason,
    };
  }
  return plannedSessionFor(data, date);
}

export function sessionFor(data: AppData, date: string): PlanSession {
  let s: PlanSession | undefined;
  if (data.postponed?.length) {
    const wd = weekday(date);
    const w = shiftedWeek(data, addDays(date, 1 - wd));
    if (w) s = w.sessions[wd - 1];
  }
  s ??= baseSessionFor(data, date);
  const sk = data.skipped?.[date];
  if (sk && !sk.off && !s.postponed) s = skippedSession(s, sk.reason);
  return withEdits(data, withEvening(data, withRx(data, withAdded(data, s))));
}

/** Exercices modifiés pour cette séance : le contenu change, la clé (donc les coches) reste. */
function withEdits(data: AppData, s: PlanSession): PlanSession {
  if (!data.edits) return s;
  return {
    ...s,
    sections: s.sections.map((sec) => ({
      ...sec,
      items: sec.items.map((it): PlanItem => {
        const e = data.edits![`${s.date}|${it.key}`];
        if (!e || e.off || e.of !== it.name) return it;
        const steps = autoSteps(e.detail);
        return {
          name: e.name, detail: e.detail, sets: e.sets, reps: e.reps, load: e.load,
          key: it.key, added: it.added, warmup: it.warmup, priority: it.priority, edited: it.name,
          // même mouvement : toujours suivi dans tes RM
          ...(e.name === it.name ? { liftKey: it.liftKey, testId: it.testId } : {}),
          ...(steps ? { steps, fromDetail: true } : {}),
        };
      }),
    })),
  };
}

/**
 * Charges série par série : option du jour × dernières perfs (RPE) sur chaque mouvement.
 * La montée en charge qui précède un lift se recale sur sa première série.
 */
function withRx(data: AppData, s: PlanSession): PlanSession {
  const chosen: DayMode = data.dayMode?.[s.date]?.mode ?? "prevu";
  const mode: DayMode = s.deload && chosen === "fort" ? "prevu" : chosen;
  const votes: DayMode[] = [];
  let count = 0;
  const sections = s.sections.map((sec) => {
    const items = sec.items.map((it) => ({ ...it }));
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.rx || it.warmup) continue;
      const ref = refMax(data, it.rx, s.date);
      if (!ref) continue;
      count++;
      const r = readiness(data, it.rx, it.name, s.date, ref.kg);
      if (r.suggest) votes.push(r.suggest);
      const { sets, pcts, extra } = buildSets(it.rx, ref.kg, r.adj, mode);
      const lo = Math.min(...pcts), hi = Math.max(...pcts);
      const pctTxt = lo === hi ? frPct(lo) : `${frPct(lo)} → ${frPct(hi)}`;
      const target = targetRpe(hi, it.rx.reps, sets.length);
      const adjTxt = r.adj ? ` (${r.adj > 0 ? "+" : "−"}${Math.abs(r.adj).toLocaleString("fr-FR")} kg d'après ta dernière séance)` : "";
      it.setPlan = sets;
      it.sets = sets.length;
      it.reps = it.rx.reps;
      it.load = Math.max(...sets.map((x) => x.load ?? 0)) || undefined;
      it.rpeTarget = target;
      it.coachNote = r.note;
      it.extra = extra;
      it.detail = `${sets.length} × ${it.rx.reps} · ${loadsLabel(sets)} · ${pctTxt}${ref.own ? " de ton max" : ""} · RPE visé ${fmtRpe(target)} · ${it.rx.rest}${adjTxt}`;
      const w = items[i - 1];
      if (w?.warmFor && sets[0].load) {
        const ladder = warmupLadder(sets[0].load, lo);
        w.detail = `barre × 8 · ${ladder.map((x) => `${x.load.toLocaleString("fr-FR")} kg × ${x.reps}`).join(" · ")} · repos 1 min`;
      }
    }
    return { ...sec, items };
  });
  if (!count) return s;
  const suggest: DayMode | undefined = votes.includes("leger") ? "leger" : votes.includes("fort") ? "fort" : undefined;
  return { ...s, sections, mode: chosen, suggest, rxCount: count };
}

/** Séance sautée exprès : le jour devient un jour calme, la suite du programme ne bouge pas. */
function skippedSession(s: PlanSession, reason: string): PlanSession {
  const sick = /malade|douleur|blessure/i.test(reason);
  return {
    ...s,
    parts: undefined,
    title: "Séance sautée",
    kind: "repos",
    durationMin: 0,
    custom: false,
    skipped: { reason, title: s.title },
    focus: sick
      ? `« ${s.title} » sautée (${reason.toLowerCase()}). Repos, hydratation, sommeil. On reprend quand ça va mieux : si ça dure, dis-le au coach.`
      : `« ${s.title} » sautée (${reason.toLowerCase()}). La suite du programme ne bouge pas.`,
    sections: sick ? [] : [{ title: "Si tu as 10 minutes", items: [
      { name: "Marche dehors", detail: "10 min, tranquille" },
      { name: "Hanches : 90/90, couch stretch", detail: "6 min" },
    ] }],
  };
}

const SCHEME = String.raw`\d+\s*[×x]\s*\d+(?:[.,]\d+)?\s*(?:s|sec|min|'|reps?)?(?:\s*(?:\/|par)\s*(?:côté|bras|jambe))?`;
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/**
 * Détail du coach qui enchaîne plusieurs mouvements (« 3 × 30 s de planche + 3 × 8 hanging knee raises ») :
 * on le découpe en étapes, chacune avec son propre chrono si elle est en temps.
 */
export function autoSteps(detail: string): PlanStep[] | null {
  const parts = detail.split(/\s*(?:\s\+\s|;)\s*/).map((p) => p.trim().replace(/\.$/, "")).filter(Boolean);
  if (parts.length < 2) return null;
  const steps: PlanStep[] = [];
  for (const p of parts) {
    const first = p.match(new RegExp(`^(${SCHEME})\\s*(?:de |d'|d’)?(.+)$`, "i"));
    const after = p.match(new RegExp(`^(.+?)\\s+(${SCHEME})(.*)$`, "i"));
    if (first) {
      const [name, ...cue] = first[2].split(/,\s*/);
      steps.push({ name: cap(name.trim()), detail: first[1].trim(), cue: cue.join(", ") || undefined });
    } else if (after) {
      const rest = after[3].replace(/^[,\s]+/, "");
      steps.push({ name: cap(after[1].trim()), detail: after[2].trim(), cue: rest || undefined });
    } else if (steps.length) {
      // simple précision (« sans charge, torse vertical ») : rattachée à l'étape d'avant
      const last = steps[steps.length - 1];
      last.cue = [last.cue, p].filter(Boolean).join(", ");
    } else return null;
  }
  return steps.length >= 2 ? steps : null;
}

/**
 * Exercices ajoutés pendant la séance : insérés après l'exercice choisi.
 * Chaque exercice garde une clé stable (« section-index » d'origine), donc les coches ne bougent pas.
 */
function withAdded(data: AppData, s: PlanSession): PlanSession {
  const extra = data.added?.[s.date] ?? [];
  const sections = s.sections.map((sec, si) => ({
    ...sec,
    items: sec.items.map((it, ii) => {
      const x = STEPS[it.name];
      const auto = !x && !it.steps ? autoSteps(it.detail) : null;
      return { ...it, key: `${si}-${ii}`, ...(x && !it.steps ? { steps: x.steps, circuit: x.circuit } : auto ? { steps: auto, fromDetail: true } : {}) };
    }) as PlanItem[],
  }));
  for (const a of extra) {
    const item: PlanItem = { name: a.name, detail: a.detail, sets: a.sets, load: a.load, key: `x-${a.id}`, added: a.id };
    let placed = false;
    for (const sec of sections) {
      const i = sec.items.findIndex((it) => it.key === a.after);
      if (i >= 0) { sec.items.splice(i + 1, 0, item); placed = true; break; }
    }
    if (!placed) {
      if (!sections.length) sections.push({ title: "Ajouts", items: [] });
      sections[sections.length - 1].items.push(item);
    }
  }
  return { ...s, sections };
}

/**
 * Tests de 1RM ajoutés au programme (demande du 18/11) : squat et soulevé de terre sur une rep pour avoir
 * une vraie base de charges, puis le split jerk une fois qu'il est rodé (3 semaines de travail).
 */
export const SCHEDULED_TESTS: Record<string, { key: MaxKey; lift: string; testId: string; why: string }> = {
  "2026-11-20": { key: "squat", lift: "Back squat", testId: "squat_1rm",
    why: "Une vraie base pour toutes tes charges de squat : 3 jours après le squat de mardi, jambes fraîches." },
  "2026-11-27": { key: "deadlift", lift: "Deadlift", testId: "deadlift_1rm",
    why: "Une semaine après le squat : on cale le soulevé de terre sur un vrai 1RM. Le dos doit être frais, pas de deadlift lourd d'ici là." },
  "2026-12-10": { key: "s2oh", lift: "Split jerk", testId: "split_jerk_1rm",
    why: "Trois semaines de split jerk dans les jambes : on mesure ton 1RM en split, qui deviendra la référence de ton S2OH." },
};

export function plannedSessionFor(data: AppData, date: string): PlanSession {
  if (data.settings.guest) return guestSession(data, date, BLOCKS);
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
  if (!block || date < PROGRAM_START) {
    if (wd === 1 && date >= "2026-10-19" && footDay(date)) {
      const fb = block ?? BLOCKS[0];
      return { ...foot({ data, block: fb, week: 1, deload: false, wd, date }), block: fb, week: 1 };
    }
    const before = date < PROGRAM_START;
    return {
      date, title: before ? "Avant le bloc 0" : "Hors programme", kind: "repos", durationMin: 20,
      focus: before
        ? "Les tests commencent mercredi 21 octobre. Mobilité et sommeil d'ici là."
        : "Le programme est terminé : on construit la suite ensemble.",
      sections: [MOBILITE_QUOTIDIENNE],
    };
  }
  const week = weekInBlock(block, date);
  const ctx: Ctx = { data, block, week, deload: block.deloadWeeks.includes(week), wd, date };
  let s: PlanSession;
  const sched = SCHEDULED_TESTS[date];
  if (sched) s = maxTestSession(ctx, sched.key, sched.why, { reps: 1, lift: sched.lift, testId: sched.testId });
  else if (block.type === "tests") s = testsSession(ctx);
  else if (block.type === "affutage") s = taper(ctx);
  else if (block.type === "recuperation") s = recovery(ctx);
  else {
    const byDay: Record<number, (c: Ctx) => PlanSession> = {
      1: (c) => (footDay(c.date) ? foot(c) : engineUpper(c)), 2: lowerBody, 3: intervals, 4: upperBody, 5: posterior, 6: specific, 7: REST,
    };
    if (isMaxWeek(ctx) && wd === 2) s = maxTestSession(ctx, "squat", "Fin du bloc lourd : on mesure ce qu'il a donné. Si le foot d'hier a été intense, décale à mercredi.");
    else if (isMaxWeek(ctx) && wd === 4) s = maxTestSession(ctx, "s2oh", "Deux jours après le squat.");
    else if (isMaxWeek(ctx) && wd === 5) s = maxTestSession(ctx, "deadlift", "Dernier max de la semaine.");
    else if (isMaxWeek(ctx) && wd === 6) s = zone2(ctx);
    else s = byDay[wd](ctx);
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
