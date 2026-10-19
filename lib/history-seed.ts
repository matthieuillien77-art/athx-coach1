import { estimateMax, estimateSet } from "./estimate";
import { isLifting, makePerf } from "./exercises";
import type { AppData, ExercisePerf, LiftPerf, MaxKey, SessionLog } from "./types";

/**
 * Import ponctuel de l'historique de force de Matthieu (séances Strava d'août–septembre 2026,
 * lues le 18 octobre 2026) + le 5 × 150 kg au squat qu'il a déclaré.
 * L'API publique de Strava ne donne pas les séries : cet import a été fait une fois, à la main.
 * Appliqué une seule fois (drapeau dans data.seeds), sans doublons (ids fixes).
 */
const SEED_ID = "strava-force-2026-10-18";
const SEED_DATE = "2026-10-18";

type S = [date: string, load: number, reps: number];

const SQUAT: S[] = [
  ["2026-08-09", 105, 5], ["2026-08-09", 105, 5], ["2026-08-09", 105, 5], ["2026-08-09", 105, 5], ["2026-08-09", 105, 5],
  ["2026-08-29", 110, 5], ["2026-08-29", 110, 5], ["2026-08-29", 120, 5], ["2026-08-29", 120, 5], ["2026-08-29", 120, 5],
  ["2026-09-04", 110, 5], ["2026-09-04", 120, 5], ["2026-09-04", 120, 5], ["2026-09-04", 130, 5], ["2026-09-04", 130, 5],
];
const DEADLIFT: S[] = [
  ["2026-08-09", 135, 5], ["2026-08-09", 140, 5], ["2026-08-09", 145, 5], ["2026-08-09", 145, 5], ["2026-08-09", 145, 5],
  ["2026-08-25", 120, 5], ["2026-08-25", 130, 5], ["2026-08-25", 140, 5], ["2026-08-25", 140, 5], ["2026-08-25", 140, 5],
  ["2026-08-29", 130, 3], ["2026-08-29", 140, 5], ["2026-08-29", 140, 5], ["2026-08-29", 150, 5], ["2026-08-29", 150, 5], ["2026-08-29", 150, 5],
  ["2026-09-04", 125, 5], ["2026-09-04", 145, 5], ["2026-09-04", 155, 5], ["2026-09-04", 165, 4], ["2026-09-04", 165, 3], ["2026-09-04", 165, 3],
  ["2026-09-09", 140, 3], ["2026-09-09", 150, 5], ["2026-09-09", 160, 5], ["2026-09-09", 160, 5], ["2026-09-09", 170, 3], ["2026-09-09", 170, 5],
];
/** Strict press (Strava « Overhead / Standing Barbell Press »). Le S2OH se fait en jerk : ≈ strict press ÷ 0,75. */
const STRICT: S[] = [
  ["2026-08-10", 50, 5], ["2026-08-10", 55, 3], ["2026-08-10", 55, 3], ["2026-08-10", 55, 3], ["2026-08-10", 55, 3],
  ["2026-08-24", 50, 4], ["2026-08-24", 50, 4], ["2026-08-24", 50, 3], ["2026-08-24", 50, 3],
  ["2026-09-02", 50, 5], ["2026-09-02", 60, 3], ["2026-09-02", 55, 3], ["2026-09-02", 55, 3],
];
const BENCH: S[] = [
  ["2026-08-26", 80, 5], ["2026-08-26", 90, 5], ["2026-08-26", 80, 5], ["2026-08-26", 80, 5], ["2026-08-26", 80, 5],
  ["2026-09-03", 80, 5], ["2026-09-03", 90, 5], ["2026-09-03", 80, 5],
];

const r05 = (x: number) => Math.round(x * 2) / 2;

function liftPerfs(): LiftPerf[] {
  const out: LiftPerf[] = [];
  const add = (key: MaxKey, list: S[], conv?: (s: S) => Partial<LiftPerf>) =>
    list.forEach((s, i) => {
      const p: LiftPerf = { id: `sv-${key}-${i}`, date: s[0], key, load: s[1], reps: s[2], e1rm: 0, source: "strava", ...conv?.(s) };
      p.e1rm = Math.round(estimateSet(p, SEED_DATE).e1rm * 10) / 10;
      out.push(p);
    });
  add("squat", SQUAT);
  add("deadlift", DEADLIFT);
  add("s2oh", STRICT, (s) => ({ load: r05(s[1] / 0.75), note: `strict press ${s[1]} kg × ${s[2]}, converti` }));
  out.push({ id: "decl-squat-150x5", date: "2026-10-17", key: "squat", load: 150, reps: 5, e1rm: 0, source: "manuel", note: "déclaré" });
  out[out.length - 1].e1rm = Math.round(estimateSet(out[out.length - 1], SEED_DATE).e1rm * 10) / 10;
  return out;
}

function exPerfs(): ExercisePerf[] {
  return [
    ...STRICT.map((s, i) => ({ ...makePerf("Strict press", s[0], s[1], s[2], undefined, "manuel", `sv-sp-${i}`) })),
    ...BENCH.map((s, i) => ({ ...makePerf("Bench press", s[0], s[1], s[2], undefined, "manuel", `sv-bp-${i}`) })),
  ];
}

/**
 * Import complet n°2 : tous les autres exercices des séances Strava détaillées (août–sept. 2026)
 * et les séances 2025 décrites en texte sur Strava (pas de détail série par série à l'époque).
 * Historique seulement : trop ancien (> 6 mois) pour peser sur les max actuels.
 */
const SEED2_ID = "strava-historique-complet-2026-10-18";

// [date, exercice, charge (null = poids du corps), reps, nombre de séries]
type X = [string, string, number | null, number, number];
const OTHER: X[] = [
  // seuls les exercices de force à la barre sont importés (le reste se suit à la main si besoin)
  ["2026-08-24", "Push press", 30, 10, 5],
  ["2026-08-26", "Push press", 20, 36, 1],
  ["2026-09-03", "Push press", 20, 40, 1],
];

const LIFTS_2025: [string, MaxKey, number, number, number][] = [
  ["2025-10-28", "deadlift", 150, 3, 6],
  ["2025-10-30", "squat", 110, 5, 5],
  ["2025-10-31", "deadlift", 170, 2, 1],
  ["2025-11-04", "deadlift", 170, 1, 1],
  ["2025-11-05", "squat", 110, 5, 5],
];

function applySeed2(d: AppData): AppData {
  if (d.seeds?.includes(SEED2_ID)) return d;
  const exIds = new Set(d.exPerfs.map((p) => p.id));
  const ex: ExercisePerf[] = [];
  OTHER.forEach(([date, name, load, reps, n], i) => {
    for (let k = 0; k < n; k++) {
      const id = `sv2-${i}-${k}`;
      if (!exIds.has(id)) ex.push(makePerf(name, date, load ?? undefined, reps, undefined, "manuel", id));
    }
  });
  const ids = new Set(d.perfs.map((p) => p.id));
  const lifts: LiftPerf[] = [];
  LIFTS_2025.forEach(([date, key, load, reps, n], i) => {
    for (let k = 0; k < n; k++) {
      const id = `sv25-${i}-${k}`;
      if (ids.has(id)) continue;
      const p: LiftPerf = { id, date, key, load, reps, e1rm: 0, source: "strava", note: "description Strava" };
      p.e1rm = Math.round(estimateSet(p, date).e1rm * 10) / 10;
      lifts.push(p);
    }
  });
  return { ...d, exPerfs: [...d.exPerfs, ...ex], perfs: [...d.perfs, ...lifts], seeds: [...(d.seeds ?? []), SEED2_ID] };
}


/**
 * Import n°3 : courses à pied Strava (juillet 2025 → octobre 2026), résumé seulement
 * (distance, temps en mouvement, dénivelé). Le cardio arrivera avec l'import Strava de l'app,
 * qui complète ces activités sans doublon (même identifiant Strava).
 * Exclus : fractionnés à temps de pause masqué, Hyrox, foot, sorties < 3 km.
 */
const SEED3_ID = "strava-courses-2026-10-18";
type R = [id: number, date: string, distM: number, movingS: number, elevM: number, sport: string];
const RUNS: R[] = [
  [20609819388, "2026-10-16", 3500, 1002, 0, "Run"],
  [20588703958, "2026-10-14", 5491.1, 1800, 17, "Run"],
  [20477634734, "2026-10-06", 5008.3, 1599, 6, "Run"],
  [20283098726, "2026-09-22", 5005.8, 1837, 14, "Run"],
  [20144640322, "2026-09-12", 33381.8, 16300, 1134, "TrailRun"],
  [20108955422, "2026-09-09", 5688.38, 1800, 0, "Run"],
  [19981154717, "2026-08-31", 4014.35, 1202, 0, "Run"],
  [19948954304, "2026-08-29", 5010.3, 1636, 29, "Run"],
  [19927321101, "2026-08-27", 5044.5, 1856, 17, "Run"],
  [19912634841, "2026-08-26", 3270.23, 900, 0, "Run"],
  [19864013861, "2026-08-23", 13232.1, 4800, 51, "Run"],
  [19847396789, "2026-08-22", 5008.1, 1626, 6, "Run"],
  [19839775973, "2026-08-21", 7008.4, 2536, 32, "Run"],
  [19806944360, "2026-08-19", 6054.5, 2156, 23, "Run"],
  [19782537111, "2026-08-17", 3160, 900, 0, "Run"],
  [19736310301, "2026-08-14", 6229.3, 2101, 83, "Run"],
  [19642664239, "2026-08-07", 7009.6, 2523, 33, "Run"],
  [19598249214, "2026-08-04", 5017.1, 1869, 11, "Run"],
  [19574033138, "2026-08-02", 5128.2, 1795, 14, "Run"],
  [19518107161, "2026-07-29", 9913.4, 3423, 41, "Run"],
  [19474781946, "2026-07-26", 6548.7, 2405, 0, "Run"],
  [19442075150, "2026-07-23", 4601.5, 1801, 14, "Run"],
  [19351868216, "2026-07-17", 4043.8, 1462, 46, "Run"],
  [19315335380, "2026-07-14", 7004.9, 2476, 14, "Run"],
  [19312808200, "2026-07-14", 7668.1, 2754, 22, "Run"],
  [19286224944, "2026-07-12", 5008.6, 1835, 12, "Run"],
  [19176670353, "2026-07-04", 24752.7, 15423, 1550, "TrailRun"],
  [19128838357, "2026-06-30", 3151.78, 1200, 0, "Run"],
  [19064008539, "2026-06-25", 6002.4, 2325, 17, "Run"],
  [19053054474, "2026-06-24", 4006.4, 1351, 7, "Run"],
  [19039134663, "2026-06-23", 7007.8, 2603, 12, "Run"],
  [18960718865, "2026-06-17", 5059, 2044, 10, "Run"],
  [18921827369, "2026-06-14", 10004.2, 3701, 14, "Run"],
  [18879111225, "2026-06-11", 4005.3, 1431, 9, "Run"],
  [18855378590, "2026-06-09", 6090, 2110, 41, "Run"],
  [18774329190, "2026-06-03", 15066.6, 5267, 59, "Run"],
  [18700033817, "2026-05-29", 5841.9, 2310, 19, "Run"],
  [18685842047, "2026-05-28", 10746.4, 4306, 24, "Run"],
  [18608193405, "2026-05-22", 8202.8, 2819, 14, "Run"],
  [18559076408, "2026-05-18", 3252.81, 1201, 0, "Run"],
  [18530173289, "2026-05-16", 7009.3, 2789, 33, "Run"],
  [18478312123, "2026-05-12", 4934.57, 1769, 0, "Run"],
  [18427612475, "2026-05-08", 4009.1, 1267, 22, "Run"],
  [18400626639, "2026-05-06", 7013.6, 2365, 23, "Run"],
  [18355141135, "2026-05-03", 5030.4, 1329, 6, "Run"],
  [18344697448, "2026-05-02", 6003.8, 2343, 5, "Run"],
  [18333818179, "2026-05-01", 4010.8, 1371, 10, "Run"],
  [18303617949, "2026-04-29", 4010.5, 1642, 9, "Run"],
  [18200550240, "2026-04-21", 7017, 2337, 68, "Run"],
  [18176891529, "2026-04-19", 10014.7, 3765, 17, "Run"],
  [18157764155, "2026-04-18", 3999.9, 1200, 37, "Run"],
  [18131424822, "2026-04-16", 8003.5, 2662, 17, "Run"],
  [17978802608, "2026-04-04", 4288.6, 1277, 14, "Run"],
  [17792495986, "2026-03-20", 5579.4, 1983, 207, "Run"],
  [17781688525, "2026-03-19", 3012.1, 922, 86, "Run"],
  [17778550768, "2026-03-19", 3054.8, 1377, 35, "TrailRun"],
  [17684677610, "2026-03-11", 10513, 3900, 22, "Run"],
  [17645514682, "2026-03-08", 12057.1, 3906, 231, "TrailRun"],
  [17591406313, "2026-03-03", 9030.9, 3602, 11, "Run"],
  [17550711701, "2026-02-28", 5005.5, 1379, 5, "Run"],
  [17500518467, "2026-02-23", 10020, 3504, 0, "Run"],
  [17489909155, "2026-02-22", 5470.18, 2068, 0, "Run"],
  [17476099127, "2026-02-21", 6480, 2400, 0, "Run"],
  [17417498953, "2026-02-16", 4114.8, 1413, 8, "Run"],
  [17319959622, "2026-02-07", 3005.6, 957, 50, "Run"],
  [17277214032, "2026-02-03", 4427.5, 1551, 100, "Run"],
  [17243075062, "2026-01-31", 6132, 2389, 56, "Run"],
  [17231309135, "2026-01-30", 5000.5, 1543, 69, "Run"],
  [17188315377, "2026-01-26", 8642.4, 3824, 141, "Run"],
  [17134732269, "2026-01-21", 13502.7, 4900, 37, "Run"],
  [17120609091, "2026-01-20", 3012.1, 929, 4, "Run"],
  [17082218781, "2026-01-17", 3007.9, 964, 11, "Run"],
  [17024729907, "2026-01-12", 4198.5, 1426, 58, "Run"],
  [17001512216, "2026-01-10", 6240.7, 2362, 35, "Run"],
  [16989876202, "2026-01-09", 5005, 1510, 7, "Run"],
  [16839494461, "2025-12-25", 4727.9, 1828, 71, "Run"],
  [16752586897, "2025-12-15", 5006.6, 1702, 65, "Run"],
  [16698108752, "2025-12-09", 7502.5, 2403, 82, "Run"],
  [16622812673, "2025-12-01", 5122.1, 1819, 20, "Run"],
  [16536751259, "2025-11-22", 5002.8, 1611, 5, "Run"],
  [16528118495, "2025-11-21", 8023.9, 2465, 14, "Run"],
  [16504510440, "2025-11-19", 3013, 857, 1, "Run"],
  [16456944015, "2025-11-14", 7788.7, 2786, 105, "Run"],
  [16403139723, "2025-11-09", 3833.21, 1463, 11, "Run"],
  [16375477172, "2025-11-06", 7397.21, 2538, 39, "Run"],
  [16354363347, "2025-11-04", 4028.1, 1097, 10, "Run"],
  [16343552755, "2025-11-03", 7296.91, 2721, 41, "Run"],
  [16324887496, "2025-11-01", 3504.56, 1083, 26, "Run"],
  [16293722053, "2025-10-29", 5504.33, 1706, 57, "Run"],
  [16242273648, "2025-10-24", 4017.6, 1626, 68, "Run"],
  [16215608228, "2025-10-21", 3030.87, 828, 36, "Run"],
  [16203766469, "2025-10-20", 5218.57, 1850, 44, "Run"],
  [16194296450, "2025-10-19", 4025.04, 1208, 33, "Run"],
  [16177708340, "2025-10-18", 4017.19, 1315, 34, "Run"],
  [16103871898, "2025-10-11", 20018.8, 7055, 170, "Run"],
  [16087938521, "2025-10-09", 5250.85, 1558, 28, "Run"],
  [16017069566, "2025-10-03", 3139.85, 1327, 40, "Run"],
  [16008050193, "2025-10-02", 8198.15, 2885, 158, "Run"],
  [15933262391, "2025-09-25", 7144.61, 2438, 48, "Run"],
  [15933262229, "2025-09-25", 3127.36, 969, 29, "Run"],
  [15911235924, "2025-09-23", 7147.31, 2226, 45, "Run"],
  [15821367475, "2025-09-15", 7006.57, 2234, 31, "Run"],
  [15720716628, "2025-09-06", 5016.25, 1431, 19, "Run"],
  [15684138599, "2025-09-03", 5005.6, 2082, 17, "Run"],
  [15612618008, "2025-08-28", 5845.93, 2360, 89, "Run"],
  [15547347619, "2025-08-22", 6518.7, 2603, 44, "Run"],
  [15334935102, "2025-07-27", 5022.15, 1580, 16, "Run"],
  [15334935505, "2025-07-12", 15041, 5776, 121, "Run"],
];

function applySeed3(d: AppData): AppData {
  if (d.seeds?.includes(SEED3_ID)) return d;
  const known = new Set(d.sessions.map((s) => s.strava?.id).filter(Boolean));
  const fresh: SessionLog[] = RUNS.filter((r) => !known.has(r[0])).map(([id, date, distanceM, movingTimeS, elevationM, sport]) => ({
    id: `sv3-${id}`, date, title: sport === "TrailRun" ? "Trail" : "Course", kind: "endurance", source: "strava",
    durationMin: Math.round(movingTimeS / 60),
    strava: { id, sport, distanceM, movingTimeS, elevationM, avgSpeed: distanceM / movingTimeS },
  }));
  const sessions = [...d.sessions, ...fresh].sort((x, y) => y.date.localeCompare(x.date));
  return { ...d, sessions, seeds: [...(d.seeds ?? []), SEED3_ID] };
}

// ── Foot : matchs du lundi soir importés depuis Strava (avec fréquence cardiaque) ──
const SEED4_ID = "strava-foot-2026-10-19";
type F = [id: number, date: string, time: string, title: string, distM: number, movingS: number, avgHr: number, maxHr: number, maxSpeed: number, effort: number];
const FOOT: F[] = [
  [20652090925, "2026-10-19", "20:56", "Foot du lundi", 5721, 3730, 151, 175, 7.32, 103],
  [20381689376, "2026-09-28", "21:01", "Foot du lundi", 4255, 2990, 145, 179, 5.8, 66],
  [20272416036, "2026-09-21", "20:41", "Foot du lundi", 5472, 3943, 147, 187, 6.84, 93],
  [19883299435, "2026-08-24", "20:40", "Foot du lundi", 5326, 4502, 140, 168, 5.54, 76],
  [18975954666, "2026-06-18", "21:12", "Foot (enregistrement partiel)", 0, 1660, 163, 181, 0, 75],
  [18653194398, "2026-05-25", "20:57", "Foot du lundi", 4897, 2904, 148, 178, 6.46, 74],
  [18468434295, "2026-05-11", "20:36", "Foot du lundi", 7111, 4825, 132, 167, 7.28, 51],
  [18283225017, "2026-04-27", "20:37", "Foot du lundi", 3913, 2389, 137, 176, 7.7, 35],
  [18232135396, "2026-04-23", "22:40", "Five", 0, 5028, 153, 182, 5.27, 159],
  [18188862826, "2026-04-20", "20:40", "Foot du lundi", 4593, 2808, 143, 180, 8.32, 56],
  [18096138519, "2026-04-13", "20:39", "Foot du lundi", 3866, 2961, 126, 173, 6.82, 22],
  [17746736141, "2026-03-16", "20:46", "Foot du lundi", 3208, 2120, 136, 180, 6.86, 32],
];

function applySeed4(d: AppData): AppData {
  if (d.seeds?.includes(SEED4_ID)) return d;
  const known = new Set(d.sessions.map((s) => s.strava?.id).filter(Boolean));
  const fresh: SessionLog[] = FOOT.filter((f) => !known.has(f[0])).map(([id, date, time, title, distanceM, movingTimeS, avgHr, maxHr, maxSpeed, effort]) => ({
    id: `sv4-${id}`, date, title, kind: "foot", source: "strava", durationMin: Math.round(movingTimeS / 60),
    strava: { id, sport: "Soccer", distanceM, movingTimeS, avgHr, maxHr, time, maxSpeed: maxSpeed || undefined, effort,
      avgSpeed: distanceM ? Math.round((distanceM / movingTimeS) * 1000) / 1000 : undefined },
  }));
  // le doublon « Foot » enregistré en course le 24 août n'est pas une vraie course
  const sessions = [...d.sessions.map((s) => (s.strava?.id === 19913789320 ? { ...s, kind: "foot" as const, title: "Foot", strava: { ...s.strava, sport: "Soccer" } } : s)), ...fresh]
    .sort((a, b) => b.date.localeCompare(a.date));
  return { ...d, sessions, seeds: [...(d.seeds ?? []), SEED4_ID] };
}

export function applySeeds(d: AppData): AppData {
  const out = applySeed4(applySeed3(applySeed2(applySeed1(d))));
  // nettoyage : les autres exercices importés (machines, poulie, poids du corps…) sont retirés
  const exPerfs = out.exPerfs.filter((p) => !p.id.startsWith("sv2-") || isLifting(p.name));
  return exPerfs.length === out.exPerfs.length ? out : { ...out, exPerfs };
}

function applySeed1(d: AppData): AppData {
  if (d.seeds?.includes(SEED_ID)) return d;
  const ids = new Set(d.perfs.map((p) => p.id));
  const perfs = [...d.perfs, ...liftPerfs().filter((p) => !ids.has(p.id))];
  const exIds = new Set(d.exPerfs.map((p) => p.id));
  const ex = [...d.exPerfs, ...exPerfs().filter((p) => !exIds.has(p.id))];
  const maxes = { ...d.maxes };
  const maxHistory = [...d.maxHistory];
  for (const key of ["s2oh", "squat", "deadlift"] as MaxKey[]) {
    const est = estimateMax(perfs, key, SEED_DATE);
    if (est && est.value !== maxes[key]) {
      maxes[key] = est.value;
      maxHistory.push({ date: SEED_DATE, key, value: est.value });
    }
  }
  return { ...d, perfs, exPerfs: ex, maxes, maxHistory, seeds: [...(d.seeds ?? []), SEED_ID] };
}
