// Lecture des durées d'effort et de repos dans le détail d'un exercice.

import type { PlanItem } from "./program";

export type Work =
  | { mode: "countdown"; work: number; rounds: number; rest: number; names?: string[] }
  | { mode: "stopwatch" };

/** distances d'ergo ou de course : 200 m et plus, km, calories (pas les « 4 × 20 m » d'échauffement) */
const DIST = /(?:\d{3,}\s*m\b|\d+(?:[.,]\d+)?\s*km\b|\d+\s*cal\b)/i;
const ERGO = /rameur|row|ski\s?erg|skierg|bike|vélo|assault|tapis|course|run|footing|marche|corde|natation/i;

/** Retire « repos 90 s », « récup 2 min » : ce n'est pas la durée d'effort. */
const stripRest = (s: string) => s.replace(/(?:repos|récup(?:ération)?)\s*(?:de\s*)?\d+[^·,;]*/gi, "");

function seconds(n: string, unit: string) {
  const v = Number(n.replace(",", "."));
  return /^s/i.test(unit) || unit === "''" || unit === "″" ? v : v * 60;
}

/** Durée d'effort chronométrable, ou chrono libre pour les ergos / distances. null pour la muscu. */
export function workOf(item: PlanItem): Work | null {
  if (item.liftKey || item.load !== undefined || item.warmup) return null;
  // WOD pour le temps : chrono libre (le cap est affiché) ; AMRAP : compte à rebours de la durée
  if (/pour le temps/i.test(item.detail)) return { mode: "stopwatch" };
  // plusieurs mouvements sans format global : un chrono par étape
  if (item.steps?.length && !item.circuit && !/AMRAP|EMOM/i.test(item.detail)) return null;
  if (/sommeil|hydratation|nutrition|repas/i.test(item.name)) return null;
  // circuit (ex. gainage : planche, hollow, side plank × 3 tours) : chaque mouvement est un intervalle
  if (item.circuit && item.steps?.length) {
    const per = item.steps.map((s) => s.name);
    const names = Array.from({ length: item.circuit.rounds }, (_, r) => per.map((n) => `${n} · tour ${r + 1}/${item.circuit!.rounds}`)).flat();
    return { mode: "countdown", rounds: names.length, work: item.circuit.work, rest: item.circuit.rest, names };
  }
  // test chronométré (ex. « SkiErg 12 min distance max ») : la durée est dans le nom
  const d = stripRest(item.testId ? `${item.name} · ${item.detail}` : item.detail);
  if (item.testId && !/\d+\s*(?:min|s\b|km|m\b)/i.test(d)) return null;
  const restM = item.detail.match(/(?:repos|récup)\s*(\d+(?:[.,]\d+)?)\s*(s|sec|min|')/i);
  const rest = restM ? seconds(restM[1], restM[2]) : 0;

  // « 3 tours de 40 s », « 2 × 45 s », « 4 × 30 s »
  let m = d.match(/(\d+)\s*(?:×|x|tours?\s*de)\s*(\d+(?:[.,]\d+)?)\s*(s|sec|min|')\b/i);
  if (m) return { mode: "countdown", rounds: Number(m[1]), work: seconds(m[2], m[3]), rest: rest || 15 };
  // « 1 min/côté », « 30 s par côté »
  m = d.match(/(\d+(?:[.,]\d+)?)\s*(s|sec|min|')\s*(?:\/|par)\s*côté/i);
  if (m) return { mode: "countdown", rounds: 2, work: seconds(m[1], m[2]), rest: 5 };
  // « 20 min », « 2 min », « 45 s » (sans reps devant)
  if (!/\d+\s*×\s*\d+(?!\s*(?:s|min))/.test(d)) {
    const all = [...d.matchAll(/(?:^|[\s·,(])(\d+(?:[.,]\d+)?)\s*(s|sec|min|')(?![a-zé])/gi)]
      .map((x) => seconds(x[1], x[2])).filter((w) => w >= 10 && w <= 3 * 3600);
    if (all.length) return { mode: "countdown", rounds: 1, work: Math.max(...all), rest: 0 };
  }
  // distances, calories, ergos : chrono libre
  if (DIST.test(d) || ERGO.test(item.name)) return { mode: "stopwatch" };
  return null;
}

/** Pas de durée écrite (séries de reps, mobilité sans temps) : chrono libre de série, avec bips au départ et à la fin. */
export function setTimerOf(item: PlanItem): Work | null {
  if (workOf(item) || item.warmup || item.testId || item.steps?.length) return null;
  if (/sommeil|hydratation|nutrition|repas/i.test(item.name)) return null;
  return { mode: "stopwatch" };
}

/** L'exercice se fait sur un ergo / en cardio : on propose la photo de l'écran. */
export const isErgo = (item: PlanItem) => ERGO.test(item.name) || DIST.test(item.detail);

/** Nombre de séries prévu : champ sets, sinon « 5 × 3 » dans le détail. */
export function setsOf(item: PlanItem): number {
  if (item.sets) return item.sets;
  const m = item.detail.match(/(\d+)\s*×\s*\d+(?!\s*(?:s|sec|min)\b)/);
  const n = m ? Number(m[1]) : 1;
  return n >= 2 && n <= 12 ? n : 1;
}

/** Repos entre séries : lu dans le détail (« repos 90 s », « récup 2 min »), sinon selon la charge. */
export function restOf(item: PlanItem): number {
  const m = item.detail.match(/(?:repos|récup)\s*(\d+)\s*(s|min|')/i);
  if (m) return Number(m[1]) * (m[2] === "s" ? 1 : 60);
  if (item.liftKey || (item.reps !== undefined && item.reps <= 5)) return 150;
  return 90;
}

export const mmss = (s: number) => {
  const t = Math.max(0, Math.round(s));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};
