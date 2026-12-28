// Lecture des durées d'effort et de repos dans le détail d'un exercice.
//
// Tout chrono est une suite d'étapes (« segments ») :
//  - en temps : compte à rebours (gainage 40 s, SkiErg 2 min, récup 90 s…) ;
//  - ouverte : chrono qui tourne jusqu'à ce que tu touches « Suivant » (un 1 km, un tour, une série de reps).
// Exemples : « 3 × 1 km, récup 2 min » = 1 km (ouvert) → récup 2:00 → 1 km → récup → 1 km ;
// « 20 min facile + 4 × 1 min allure 3 km » = 20:00 → 4 × (1:00 vite, 1:00 trot).

import type { PlanItem } from "./program";

export interface Seg {
  name: string;
  /** durée en secondes (compte à rebours) ; absente = étape ouverte, finie au tap */
  sec?: number;
  /** étape de récupération */
  rest?: boolean;
  /** finit quand le chrono total atteint ce temps (ex. SkiErg jusqu'à 24:00) */
  untilTotal?: number;
  /** étape ouverte : arrêt automatique à ce temps (time cap) */
  cap?: number;
  /** tenue par côté : bip « change de côté » à mi-temps */
  side?: boolean;
  /** temps à garder (un tour, un km) */
  lap?: boolean;
  /** ce que dit la voix au départ de l'étape */
  say?: string;
}

export type Work =
  | { mode: "countdown"; work: number; rounds: number; rest: number; names?: string[] }
  | { mode: "stopwatch"; cap?: number }
  | { mode: "sequence"; segs: Seg[] };

/** distances d'ergo ou de course : 200 m et plus, km, calories (pas les « 4 × 20 m » d'échauffement) */
const DIST = /(?:\d{3,}\s*m\b|\d+(?:[.,]\d+)?\s*km\b|\d+\s*cal\b)/i;
/** ergos et cardio (« rowing haltère » est un tirage, pas le rameur) */
const ERGO = /rameur|\brow(?:er)?\b(?!\s*(?:haltère|barre|kb|kettlebell|db|à))|ski\s?erg|\bbike\b|vélo|assault|tapis|\bcourse\b|\brun\b|footing|\bmarche\b|corde à sauter|natation|fartlek|seuil|vo2/i;
const NUTRI = /sommeil|hydratation|nutrition|repas|recharge|protéines|glucides/i;
const MATCH = /mi-temps|\bmatch\b/i;
/** mobilité, activation, gainage au sol : pas de chrono de série, repos court */
const MOBILITY = /mobilit|étirement|stretch|genou au mur|cheville|hanche|90\/90|thoracique|dislocation|rotations?\b|activation|dead bug|bird dog|hollow|planche|gammes?\b|lignes droites|au bâton|hip hinge|respiration|wall slide|ouverture/i;

const num = (s: string) => Number(s.replace(",", "."));
function seconds(n: string, unit: string) {
  const v = num(n);
  return /^s/i.test(unit) || unit === "''" || unit === "″" ? v : v * 60;
}

/** « repos 90 s », « récup 2 min », « récup 1 min 30 » → secondes (0 si absent) */
export function restIn(detail: string): number {
  const m = detail.match(/(?:repos|récup(?:ération)?)\s*(?:de\s*)?(\d+(?:[.,]\d+)?)\s*(s|sec|min|')(?:\s*(\d{1,2})(?![\d.,]|\s*(?:s|sec|min|km|m)\b))?/i);
  return m ? seconds(m[1], m[2]) + (m[3] ? Number(m[3]) : 0) : 0;
}

/** Retire « repos 90 s », « récup 2 min » : ce n'est pas la durée d'effort. */
const stripRest = (s: string) => s.replace(/(?:repos|récup(?:ération)?)\s*(?:de\s*)?\d+[^·,;]*/gi, "");

const fmt = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}${s % 60 ? `:${String(s % 60).padStart(2, "0")}` : " min"}` : `${s} s`);

/** Récup par défaut entre deux intervalles en temps : cardio ≈ 1:1 (60 s max), tenues 15 s. */
function defaultRest(name: string, work: number) {
  return ERGO.test(name) ? (work >= 60 ? 60 : Math.max(15, work)) : 15;
}

/** « 3 × (1 km allure 3 km + 1000 m SkiErg) », récup 3 min entre les tours */
function roundsSeq(item: PlanItem): Work | null {
  const m = `${item.name} ${item.detail}`.match(/(\d+)\s*[×x]\s*\(([^)]+)\)/);
  if (!m) return null;
  const rounds = Number(m[1]);
  const parts = m[2].split(/\s*\+\s*/).filter(Boolean);
  if (rounds < 1 || rounds > 12 || !parts.length) return null;
  const rest = restIn(item.detail);
  const segs: Seg[] = [];
  for (let r = 0; r < rounds; r++) {
    for (const p of parts) {
      const dm = p.match(/^(\d+(?:[.,]\d+)?)\s*(s|sec|min)\b/i);
      const label = `${p} · tour ${r + 1}/${rounds}`;
      segs.push(dm && !DIST.test(p) ? { name: label, sec: seconds(dm[1], dm[2]), say: p } : { name: label, lap: true, say: p });
    }
    if (r < rounds - 1 && rest > 0) segs.push({ name: "Récup", sec: rest, rest: true });
  }
  return { mode: "sequence", segs };
}

/** Format endurance ATHX : 3 km de course puis SkiErg (10 min, ou jusqu'à 24:00 au total). */
function enduranceSeq(item: PlanItem): Work | null {
  const all = `${item.name} · ${item.detail}`;
  const m = all.match(/(\d+(?:[.,]\d+)?)\s*km\b[^+·]*?(?:\+|puis)\s*(?:ski\s?erg|ski)\b/i);
  if (!m) return null;
  const run: Seg = { name: `${m[1]} km course`, lap: true, say: `${m[1]} kilomètres de course` };
  const fixed = all.match(/ski\s?erg\s*(\d+)\s*min/i);
  if (fixed) return { mode: "sequence", segs: [run, { name: `SkiErg ${fixed[1]} min`, sec: Number(fixed[1]) * 60, say: "SkiErg" }] };
  const until = all.match(/jusqu['’]?\s*(?:à|au)\s*(\d+)\s*min/i);
  const total = until ? Number(until[1]) * 60 : 24 * 60;
  return { mode: "sequence", segs: [run, { name: `SkiErg jusqu'à ${fmt(total)}`, untilTotal: total, say: "SkiErg jusqu'au bout" }] };
}

/** « 20 min facile + 4 × 1 min allure 3 km », « 6 min + 3 × 15 s vite » */
function warmIntervals(item: PlanItem, d: string): Work | null {
  const m = d.match(/(\d+)\s*min\b\s*([a-zéè]+)?\s*\+\s*(\d+)\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*(s|sec|min)\b\s*([^,;·(]*)/i);
  if (!m) return null;
  const first = Number(m[1]) * 60, n = Number(m[3]), w = seconds(m[4], m[5]);
  if (n < 1 || n > 20) return null;
  const easy = m[2] ? m[2].toLowerCase() : "";
  const fast = (m[6] ?? "").trim() || "vite";
  const rest = restIn(item.detail) || (w >= 60 ? w : Math.max(30, 60 - w));
  const segs: Seg[] = [{ name: easy ? `${easy.charAt(0).toUpperCase()}${easy.slice(1)} · ${m[1]} min` : `${item.name} · ${m[1]} min`, sec: first, say: easy || item.name }];
  for (let r = 0; r < n; r++) {
    segs.push({ name: `${fmt(w)} ${fast} · ${r + 1}/${n}`, sec: w, say: fast });
    if (r < n - 1) segs.push({ name: "Récup facile", sec: rest, rest: true });
  }
  return { mode: "sequence", segs };
}

/** Fartlek : « 30 min dont 6 × 1 min vite » → 6 × (facile, vite) sur 30 min */
function fartlek(d: string): Work | null {
  const m = d.match(/(\d+)\s*min\s+dont\s+(\d+)\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*(s|sec|min)\b\s*(\w+)?/i);
  if (!m) return null;
  const total = Number(m[1]) * 60, n = Number(m[2]), w = seconds(m[3], m[4]);
  const easy = Math.round((total - n * w) / n);
  if (n < 1 || easy < 20) return null;
  const segs: Seg[] = [];
  for (let r = 0; r < n; r++) {
    segs.push({ name: `Facile · ${r + 1}/${n}`, sec: easy, rest: true, say: "Facile" });
    segs.push({ name: `${fmt(w)} ${m[5] ?? "vite"} · ${r + 1}/${n}`, sec: w, say: m[5] ?? "vite" });
  }
  return { mode: "sequence", segs };
}

/** « 4 × 1 km allure seuil (4:56/km), récup 90 s » : chaque km au chrono, récup en compte à rebours */
function distanceLaps(item: PlanItem, d: string): Work | null {
  const m = d.match(/(\d+)\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*(km|m)\b/i);
  if (!m) return null;
  const n = Number(m[1]);
  const meters = num(m[2]) * (m[3].toLowerCase() === "km" ? 1000 : 1);
  if (n < 2 || n > 20 || meters <= 100) return null; // accélérations de 20-80 m : séries courtes, pas de chrono
  const pace = item.detail.match(/\((\d+:\d{2})\s*\/\s*km\)/)?.[1];
  const rest = restIn(item.detail) || 90;
  const dist = `${m[2]} ${m[3]}`;
  const segs: Seg[] = [];
  for (let r = 0; r < n; r++) {
    segs.push({ name: `${dist} n°${r + 1}/${n}${pace ? ` · cible ${pace}/km` : ""}`, lap: true, say: `${dist} numéro ${r + 1}` });
    if (r < n - 1) segs.push({ name: "Récup", sec: rest, rest: true });
  }
  return { mode: "sequence", segs };
}

/** Circuit (gainage en tours, EMOM) : chaque mouvement est une étape, avec son nom annoncé. */
function circuitSeq(item: PlanItem): Work | null {
  if (!item.circuit || !item.steps?.length) return null;
  const { rounds, work, rest, whole } = item.circuit;
  const emom = /EMOM|E2MOM/i.test(item.detail);
  const total = rounds * item.steps.length;
  const segs: Seg[] = [];
  // intervalles : tous les mouvements dans la même fenêtre, puis la récup
  if (whole) {
    const moves = item.steps.map((s) => s.name).join(", ");
    for (let r = 0; r < rounds; r++) {
      segs.push({ name: `Tour ${r + 1}/${rounds} · ${moves}`, sec: work, say: `Tour ${r + 1}` });
      if (r < rounds - 1 && rest > 0) segs.push({ name: "Récup", sec: rest, rest: true });
    }
    return { mode: "sequence", segs };
  }
  const unit = work === 60 ? "Minute" : "Intervalle";
  let k = 0;
  for (let r = 0; r < rounds; r++) {
    item.steps.forEach((s, j) => {
      k++;
      segs.push({
        name: emom ? `${unit} ${k}/${total} · ${s.name} ${s.detail}` : `${s.name} · tour ${r + 1}/${rounds}`,
        sec: work, side: /côté/i.test(s.detail), say: s.name,
      });
      const last = r === rounds - 1 && j === item.steps!.length - 1;
      if (!last && rest > 0) segs.push({ name: "Récup", sec: rest, rest: true });
    });
  }
  return { mode: "sequence", segs };
}

/** Durée d'effort chronométrable, ou chrono libre pour les ergos / distances. null pour la muscu. */
export function workOf(item: PlanItem): Work | null {
  if (item.liftKey || item.load !== undefined || item.warmup) return null;
  if (NUTRI.test(item.name) || (NUTRI.test(item.detail) && !/\d+\s*(?:min|km)\b/.test(item.detail))) return null;
  if (MATCH.test(item.name)) return null;
  if (item.testId && /note\s*\/|\bcm\b|meilleur essai|saisir/i.test(`${item.name} ${item.detail}`)) return null;
  const capM = item.detail.match(/cap\s*(\d+)\s*min/i);
  const cap = capM ? Number(capM[1]) * 60 : undefined;
  // WOD pour le temps : chrono libre, arrêt automatique au time cap
  if (/pour le temps/i.test(item.detail)) return { mode: "stopwatch", cap };
  const rounds = roundsSeq(item);
  if (rounds) return rounds;
  const endu = enduranceSeq(item);
  if (endu) return endu;
  const circ = circuitSeq(item);
  if (circ) return circ;
  // plusieurs mouvements sans format global : un chrono par étape (et « Tout enchaîner »)
  if (item.steps?.length && !/AMRAP|EMOM/i.test(item.detail)) return null;
  const d = stripRest(item.testId ? `${item.name} · ${item.detail}` : item.detail);
  const rest = restIn(item.detail);

  const wi = warmIntervals(item, d);
  if (wi) return wi;
  const fk = fartlek(d);
  if (fk) return fk;
  const laps = distanceLaps(item, d);
  if (laps) return laps;

  // « 3 tours de 40 s », « 2 × 45 s », « 4 × 2 min »
  let m = d.match(/(\d+)\s*(?:×|x|tours?\s*de)\s*(\d+(?:[.,]\d+)?)\s*(s|sec|min|')(?![a-zé])/i);
  if (m) {
    const work = seconds(m[2], m[3]);
    return { mode: "countdown", rounds: Number(m[1]), work, rest: rest || defaultRest(item.name, work) };
  }
  // « 1 min/côté », « 1 min 30/côté », « 45 s par côté »
  m = d.match(/(\d+(?:[.,]\d+)?)\s*(s|sec|min|')(?:\s*(\d{1,2}))?\s*(?:\/|par)\s*côté/i);
  if (m) {
    const w = seconds(m[1], m[2]) + (m[3] ? Number(m[3]) : 0);
    return { mode: "sequence", segs: [
      { name: `${item.name} · côté gauche`, sec: w, say: "Côté gauche" },
      { name: "Change de côté", sec: 8, rest: true },
      { name: `${item.name} · côté droit`, sec: w, say: "Côté droit" },
    ] };
  }
  // « 20 min », « 2 min », « 45 s » (sans reps devant)
  if (!/\d+\s*[×x]\s*\d+(?!\d|[.,]\d|\s*(?:s|sec|min)\b)/.test(d)) {
    const all = [...d.matchAll(/(?:^|[\s·,(:])(\d+(?:[.,]\d+)?)\s*(s|sec|min|')(?![a-zé])/gi)]
      .map((x) => seconds(x[1], x[2])).filter((w) => w >= 10 && w <= 3 * 3600);
    if (all.length) return { mode: "countdown", rounds: 1, work: Math.max(...all), rest: 0 };
  }
  // distances, calories, ergos, tests « au chrono » : chrono libre
  if (DIST.test(d) || ERGO.test(item.name) || (item.testId && /chrono|\bcal\b/i.test(`${item.name} ${item.detail}`))) return { mode: "stopwatch", cap };
  return null;
}

/** Tout chrono sous forme d'étapes. */
export function toSegs(w: Work, label = "Effort"): Seg[] {
  if (w.mode === "sequence") return w.segs;
  if (w.mode === "stopwatch") return [{ name: label, cap: w.cap, lap: true }];
  const segs: Seg[] = [];
  for (let r = 0; r < w.rounds; r++) {
    const name = w.names?.[r] ?? (w.rounds > 1 ? `${label} ${r + 1}/${w.rounds}` : label);
    segs.push({ name, sec: w.work, side: /côté/i.test(name), say: w.rounds > 1 ? (label === "Effort" ? `Série ${r + 1}` : `${label}, série ${r + 1}`) : undefined });
    if (r < w.rounds - 1 && w.rest > 0) segs.push({ name: "Récup", sec: w.rest, rest: true });
  }
  return segs;
}

/**
 * Exercice en plusieurs mouvements (mobilité, échauffement) : tout s'enchaîne dans un seul chrono.
 * Les mouvements en temps sont comptés à rebours, ceux en reps restent ouverts (« Suivant » quand c'est fait).
 */
export function chainOf(item: PlanItem): Work | null {
  if (!item.steps?.length || item.circuit || workOf(item)) return null;
  const segs: Seg[] = [];
  let timed = 0;
  item.steps.forEach((s) => {
    const w = workOf({ name: s.name, detail: s.detail } as PlanItem);
    if (w && w.mode !== "stopwatch") {
      if (segs.length) segs.push({ name: `Mise en place · ${s.name}`, sec: 8, rest: true });
      segs.push(...toSegs(w, s.name).map((x) => ({ ...x, say: x.say ?? s.name })));
      timed++;
    } else {
      segs.push({ name: `${s.name} · ${s.detail}`, say: s.name });
    }
  });
  return timed ? { mode: "sequence", segs } : null;
}

/** Fenêtres de compétition (« 2 fenêtres de 1 min ») : compte à rebours de la fenêtre. */
function windowOf(item: PlanItem) {
  const m = item.detail.match(/(\d+)\s*fenêtres?\s*de\s*(\d+)\s*min/i);
  return m ? { n: Number(m[1]), sec: Number(m[2]) * 60 } : null;
}

/** Pas de durée écrite (séries de reps) : chrono libre de série, avec bips au départ et à la fin. */
export function setTimerOf(item: PlanItem): Work | null {
  const win = windowOf(item);
  if (win) return { mode: "countdown", rounds: 1, work: win.sec, rest: 0 };
  if (workOf(item) || item.warmup || item.testId || item.steps?.length) return null;
  if (NUTRI.test(item.name) || NUTRI.test(item.detail) || MATCH.test(item.name)) return null;
  if (MOBILITY.test(item.name)) return null;
  if (/\d+\s*[×x]\s*\d+\s*m\b/.test(item.detail)) return null; // accélérations
  if (!/\d/.test(item.detail)) return null;
  return { mode: "stopwatch" };
}

/** L'exercice se fait sur un ergo / en cardio : on propose la photo de l'écran. */
export const isErgo = (item: PlanItem) => !item.liftKey && item.load === undefined && (ERGO.test(item.name) || DIST.test(item.detail));

/** Nombre de séries prévu : champ sets, sinon « 5 × 3 », « 4 × max », « 2 fenêtres ». */
export function setsOf(item: PlanItem): number {
  if (item.sets) return item.sets;
  // plusieurs mouvements : les séries sont dans chaque étape, sauf « 2 × …, repos 1 min » (tours avec repos)
  if (item.steps?.length && !/repos|récup/i.test(item.detail)) return 1;
  const w = workOf(item);
  if (w && (w.mode === "sequence" || (w.mode === "countdown" && w.rounds > 1))) return 1; // le chrono gère les tours
  const clamp = (n: number) => (n >= 2 && n <= 12 ? n : 1);
  const win = windowOf(item);
  if (win) return clamp(win.n);
  let m = item.detail.match(/(\d+)\s*[×x]\s*max\b/i);
  if (m) return clamp(Number(m[1]));
  m = item.detail.match(/(\d+)\s*[×x]\s*(\d+)(?!\d|[.,]\d|\s*(?:s|sec|min|'|km|cal)\b)/);
  return m ? clamp(Number(m[1])) : 1;
}

/** Repos entre séries : lu dans le détail (« repos 90 s », « récup 2 min »), sinon selon l'exercice. */
export function restOf(item: PlanItem): number {
  const r = restIn(item.detail);
  if (r) return r;
  if (MOBILITY.test(item.name)) return 20;
  const sprint = item.detail.match(/\d+\s*[×x]\s*(\d+)\s*m\b/);
  if (sprint && Number(sprint[1]) <= 100) return 30;
  if (item.liftKey || (item.reps !== undefined && item.reps <= 5)) return 150;
  return 90;
}

export const mmss = (s: number) => {
  const t = Math.max(0, Math.round(s));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};
