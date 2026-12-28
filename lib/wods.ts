// WODs façon CrossFit : finishers courts en fin de séance et benchmarks classiques pour mesurer l'endurance musculaire.
// Chaque WOD est détaillé mouvement par mouvement (reps, charge) ; les formats en temps ont leur chrono.

import type { PlanItem, PlanStep } from "./program";

type Kit = { db: number; sb: number };

export interface Wod {
  id: string;
  name: string;
  /** format affiché + lu par le chrono (« AMRAP 10 min », « EMOM 12 min », « pour le temps, cap 12 min ») */
  format: string;
  steps: (k: Kit) => PlanStep[];
  /** EMOM / Tabata : les mouvements s'enchaînent minute par minute (ou intervalle par intervalle) */
  circuit?: { rounds: number; work: number; rest: number; whole?: boolean };
  stimulus: string;
  testId?: string;
}

const kg = (n: number) => `${String(n).replace(".", ",")} kg`;

// ── Finishers (8-12 min) ─────────────────────────────────────
export const FINISH_LOWER: Wod[] = [
  { id: "fl1", name: "WOD · jambes et moteur", format: "EMOM 10 min", circuit: { rounds: 5, work: 60, rest: 0 },
    stimulus: "Allure tenable : finis chaque minute avec 15-20 s de repos.",
    steps: (k) => [
      { name: "Sandbag squats", detail: `12 · ${kg(k.sb)}`, cue: "minutes impaires" },
      { name: "Rameur", detail: "12 cal", cue: "minutes paires" },
    ] },
  { id: "fl2", name: "WOD · triplet Metcon X", format: "3 tours pour le temps, cap 12 min",
    stimulus: "Ne t'arrête jamais plus de 10 s : c'est la transition qui coûte au Metcon X.",
    steps: (k) => [
      { name: "Wall balls (ou thrusters DB)", detail: `20 · 9 kg (ou 2 × ${kg(k.db / 2)})` },
      { name: "Sandbag squats", detail: `15 · ${kg(k.sb)}` },
      { name: "Burpees over bench", detail: "10" },
    ] },
  { id: "fl3", name: "WOD · fentes et burpees", format: "AMRAP 8 min",
    stimulus: "Rythme régulier, respiration nasale sur les fentes.",
    steps: (k) => [
      { name: "Fentes sandbag front rack", detail: `10 (5/jambe) · ${kg(k.sb)}` },
      { name: "Burpees", detail: "8" },
      { name: "Rameur", detail: "10 cal" },
    ] },
  { id: "fl4", name: "WOD · chipper sandbag", format: "pour le temps, cap 10 min",
    stimulus: "Le carry et les squats à la suite : exactement la fin du Metcon X.",
    steps: (k) => [
      { name: "Rameur", detail: "30 cal" },
      { name: "Sandbag squats", detail: `30 · ${kg(k.sb)}` },
      { name: "Sandbag carry", detail: `60 m · ${kg(k.sb)}` },
    ] },
];

export const FINISH_UPPER: Wod[] = [
  { id: "fu1", name: "WOD · haut du corps", format: "AMRAP 10 min",
    stimulus: "Séries cassées tôt, jamais à l'échec : 2 reps en réserve.",
    steps: (k) => [
      { name: "DB ground to overhead", detail: `10 · ${kg(k.db)}` },
      { name: "Pompes", detail: "10" },
      { name: "Tractions", detail: "5" },
    ] },
  { id: "fu2", name: "WOD · EMOM Metcon X", format: "EMOM 12 min", circuit: { rounds: 4, work: 60, rest: 0 },
    stimulus: "Chaque minute doit te laisser 15 s de repos. Sinon baisse les reps.",
    steps: (k) => [
      { name: "DB bench press", detail: `15 · ${kg(k.db)}` },
      { name: "DB ground to overhead", detail: `12 · ${kg(k.db)}` },
      { name: "SkiErg", detail: "12 cal" },
    ] },
  { id: "fu3", name: "WOD · 21-15-9", format: "pour le temps, cap 9 min",
    stimulus: "Sprint court : DB lourds, burpees rapides.",
    steps: (k) => [
      { name: "DB push press", detail: `21-15-9 · 2 × ${kg(k.db)}` },
      { name: "Burpees over bench", detail: "21-15-9" },
    ] },
  { id: "fu4", name: "WOD · bench et tirage", format: "AMRAP 8 min",
    stimulus: "Le bench du Metcon X en séries de 10-15 : trouve ton rythme.",
    steps: (k) => [
      { name: "DB bench press", detail: `12 · ${kg(k.db)}` },
      { name: "Rowing haltère", detail: `10 (5/bras) · ${kg(k.db)}` },
      { name: "Rameur", detail: "10 cal" },
    ] },
];

export const FINISH_ENGINE: Wod[] = [
  { id: "fe1", name: "WOD · Tabata burpees", format: "8 × 20 s / 10 s", circuit: { rounds: 8, work: 20, rest: 10 },
    stimulus: "Même nombre de burpees à chaque intervalle : note le plus bas.",
    steps: () => [{ name: "Burpees", detail: "max en 20 s" }] },
  { id: "fe2", name: "WOD · ski et burpees", format: "5 tours pour le temps, cap 10 min",
    stimulus: "Le ski sous fatigue, comme à la fin de l'Endurance.",
    steps: () => [
      { name: "SkiErg", detail: "200 m" },
      { name: "Burpees", detail: "10" },
    ] },
];

// ── Metcons du vendredi (12-15 min, morceaux de Metcon X) ──
export const METCONS_X: Wod[] = [
  { id: "mx1", name: "Metcon · AMRAP Metcon X", format: "AMRAP 12 min",
    stimulus: "Allure compétition : tu dois pouvoir parler 3 mots entre deux mouvements.",
    steps: (k) => [
      { name: "DB ground to overhead", detail: `10 · ${kg(k.db)}` },
      { name: "DB bench press", detail: `10 · ${kg(k.db)}` },
      { name: "Sandbag squats", detail: `10 · ${kg(k.sb)}` },
      { name: "Rameur", detail: "10 cal" },
    ] },
  { id: "mx2", name: "Metcon · 3 tours", format: "3 tours pour le temps, cap 14 min",
    stimulus: "Burpees réguliers : 1 rep toutes les 3 s, pas plus vite.",
    steps: (k) => [
      { name: "Rameur", detail: "15 cal" },
      { name: "Burpees over bench", detail: "15" },
      { name: "Sandbag squats", detail: `15 · ${kg(k.sb)}` },
    ] },
  { id: "mx3", name: "Metcon · EMOM 15", format: "EMOM 15 min", circuit: { rounds: 5, work: 60, rest: 0 },
    stimulus: "Chaque minute en moins de 45 s.",
    steps: (k) => [
      { name: "DB ground to overhead", detail: `12 · ${kg(k.db)}` },
      { name: "Rameur", detail: "15 cal" },
      { name: "Burpees over bench", detail: "10" },
    ] },
  { id: "mx4", name: "Metcon · 21-15-9 + carry", format: "pour le temps, cap 12 min",
    stimulus: "Bench en séries cassées dès le 21 : 12 + 9.",
    steps: (k) => [
      { name: "DB bench press", detail: `21-15-9 · ${kg(k.db)}` },
      { name: "Sandbag squats", detail: `21-15-9 · ${kg(k.sb)}` },
      { name: "Sandbag carry", detail: `30 m après chaque tour · ${kg(k.sb)}` },
    ] },
];

// ── Benchmarks : à refaire régulièrement pour mesurer la progression ──
export const BENCHMARKS: Wod[] = [
  { id: "fran", testId: "wod_fran", name: "Benchmark · Fran", format: "pour le temps, cap 10 min",
    stimulus: "Le sprint de référence : visé sous 6 min. Scaling : thrusters à 30 kg.",
    steps: () => [
      { name: "Thrusters", detail: "21-15-9 · 43 kg" },
      { name: "Tractions", detail: "21-15-9" },
    ] },
  { id: "helen", testId: "wod_helen", name: "Benchmark · Helen", format: "3 tours pour le temps, cap 15 min",
    stimulus: "Course + kettlebell + tirage : ton moteur hybride. Visé sous 10 min.",
    steps: (k) => [
      { name: "Course", detail: "400 m" },
      { name: "Kettlebell swings", detail: `21 · 24 kg (ou DB ${kg(k.db)})` },
      { name: "Tractions", detail: "12" },
    ] },
  { id: "cindy", testId: "wod_cindy", name: "Benchmark · Cindy", format: "AMRAP 20 min",
    stimulus: "Endurance musculaire pure. Score = nombre total de reps (1 tour = 30).",
    steps: () => [
      { name: "Tractions", detail: "5" },
      { name: "Pompes", detail: "10" },
      { name: "Air squats", detail: "15" },
    ] },
  { id: "karen", testId: "wod_karen", name: "Benchmark · Karen", format: "pour le temps, cap 12 min",
    stimulus: "150 reps d'un coup : séries de 25-30, repos courts. Visé sous 9 min.",
    steps: () => [{ name: "Wall balls", detail: "150 · 9 kg, cible 3 m" }] },
  { id: "dt", testId: "wod_dt", name: "Benchmark · DT", format: "5 tours pour le temps, cap 15 min",
    stimulus: "Barre lourde sous fatigue : le grip et le dos du deadlift. Scaling : 60 kg.",
    steps: () => [
      { name: "Deadlift", detail: "12 · 70 kg" },
      { name: "Hang power clean", detail: "9 · 70 kg" },
      { name: "Push jerk", detail: "6 · 70 kg" },
    ] },
  { id: "jackie", testId: "wod_jackie", name: "Benchmark · Jackie", format: "pour le temps, cap 12 min",
    stimulus: "Rameur + barre + tirage : très proche du Metcon X. Visé sous 9 min.",
    steps: () => [
      { name: "Rameur", detail: "1000 m" },
      { name: "Thrusters", detail: "50 · 20 kg" },
      { name: "Tractions", detail: "30" },
    ] },
  { id: "grace", testId: "wod_grace", name: "Benchmark · Grace", format: "pour le temps, cap 8 min",
    stimulus: "30 clean & jerk : le S2OH sous fatigue. Scaling : 50 kg.",
    steps: () => [{ name: "Clean & jerk", detail: "30 · 61 kg" }] },
  { id: "mini_mx", testId: "wod_mini_mx", name: "Benchmark · Mini Metcon X", format: "pour le temps, cap 12 min",
    stimulus: "La moitié du Metcon X individuel, à refaire tous les mois.",
    steps: (k) => [
      { name: "Rameur", detail: "23 cal" },
      { name: "DB ground to overhead", detail: `15 · ${kg(k.db)}` },
      { name: "DB bench press", detail: `15 · ${kg(k.db)}` },
      { name: "Sandbag squats", detail: `15 · ${kg(k.sb)}` },
      { name: "Burpees over bench", detail: "15" },
    ] },
];

// ── WODs v2 (demande du 28/12 : « j'en ai marre de faire la même chose ») ──────────────
// La force et la technique ne bougent pas ; les WODs de fin de séance changent chaque semaine :
// formats (AMRAP, EMOM, E2MOM, intervalles, Tabata, échelle, chipper, pour le temps), durées de 6 à 18 min,
// et mouvements proches de ceux de l'ATHX (ergos, haltères, sandbag, burpees, course).
// Ordre pensé pour que deux semaines de suite n'aient ni le même format ni la même durée.

/** Mardi, après la force bas du corps : le moteur d'abord, les jambes en appoint. */
export const WODS_LOWER: Wod[] = [
  { id: "l2-1", name: "WOD · rameur et thrusters", format: "5 tours pour le temps, cap 12 min",
    stimulus: "Thrusters en une série si possible, rameur à allure 2 km.",
    steps: (k) => [
      { name: "Rameur", detail: "15 cal" },
      { name: "DB thrusters", detail: `12 · 2 × ${kg(k.db / 2)}` },
    ] },
  { id: "l2-2", name: "WOD · intervalles 4 × 3 min", format: "4 × 3 min, repos 1 min", circuit: { rounds: 4, work: 180, rest: 60, whole: true },
    stimulus: "AMRAP dans chaque fenêtre de 3 min. Score : tours complets. Même score à chaque intervalle.",
    steps: (k) => [
      { name: "Vélo (ou rameur)", detail: "10 cal" },
      { name: "Sandbag squats", detail: `10 · ${kg(k.sb)}` },
      { name: "Burpees", detail: "5" },
    ] },
  { id: "l2-3", name: "WOD · AMRAP 15 course", format: "AMRAP 15 min",
    stimulus: "Allure footing rapide sur la course : c'est une séance de fond, pas un sprint.",
    steps: (k) => [
      { name: "Course", detail: "200 m" },
      { name: "DB swings", detail: `12 · ${kg(k.db)}` },
      { name: "Goblet squats", detail: `10 · ${kg(k.db)}` },
    ] },
  { id: "l2-4", name: "WOD · Tabata ski et squats", format: "Tabata 8 min, 16 × 20 s / 10 s", circuit: { rounds: 8, work: 20, rest: 10 },
    stimulus: "Les intervalles alternent SkiErg et air squats. Note le plus petit score de chaque.",
    steps: () => [
      { name: "SkiErg", detail: "max cal en 20 s" },
      { name: "Air squats", detail: "max en 20 s" },
    ] },
  { id: "l2-5", name: "WOD · E2MOM 16", format: "E2MOM 16 min, toutes les 2 min", circuit: { rounds: 4, work: 120, rest: 0 },
    stimulus: "Toutes les 2 min, A puis B en alternance. Garde 30 s de repos à chaque fois.",
    steps: (k) => [
      { name: "A · Rameur 250 m + step-ups box", detail: "250 m + 10 (5/jambe)" },
      { name: "B · DB snatch alternés + sandbag carry", detail: `12 · ${kg(k.db)} + 30 m · ${kg(k.sb)}` },
    ] },
  { id: "l2-6", name: "WOD · échelle fentes et burpees", format: "pour le temps, cap 10 min",
    stimulus: "Échelle 2-4-6-8-10-12 : 2 fentes + 2 burpees, puis 4 + 4… Descends l'échelle sans pause.",
    steps: (k) => [
      { name: "Fentes marchées sandbag", detail: `2-4-6-8-10-12 · ${kg(k.sb)}` },
      { name: "Burpees box jump over", detail: "2-4-6-8-10-12" },
    ] },
  { id: "l2-7", name: "WOD · sprint 6 min", format: "AMRAP 6 min",
    stimulus: "Court et dur : vise 6 tours et plus.",
    steps: (k) => [
      { name: "DB devil press", detail: `5 · 2 × ${kg(k.db / 2)}` },
      { name: "SkiErg", detail: "10 cal" },
    ] },
  { id: "l2-8", name: "WOD · course et sandbag", format: "3 tours pour le temps, cap 15 min",
    stimulus: "Course sous fatigue des jambes, comme les transitions de l'ATHX.",
    steps: (k) => [
      { name: "Course", detail: "400 m" },
      { name: "Sandbag squats", detail: `15 · ${kg(k.sb)}` },
      { name: "Burpees over bench", detail: "10" },
    ] },
  { id: "l2-9", name: "WOD · EMOM 12 trois stations", format: "EMOM 12 min", circuit: { rounds: 4, work: 60, rest: 0 },
    stimulus: "Chaque minute en 40 s au plus.",
    steps: (k) => [
      { name: "SkiErg", detail: "12 cal" },
      { name: "DB box step-overs", detail: `10 · 2 × ${kg(k.db / 2)}` },
      { name: "Burpees", detail: "8" },
    ] },
  { id: "l2-10", name: "WOD · 30-20-10", format: "pour le temps, cap 12 min",
    stimulus: "30 de chaque, puis 20, puis 10. Le vélo pour respirer, pas pour sprinter.",
    steps: (k) => [
      { name: "Vélo (ou rameur)", detail: "30-20-10 cal" },
      { name: "DB deadlifts", detail: `30-20-10 · 2 × ${kg(k.db / 2)}` },
      { name: "Wall balls", detail: "30-20-10 · 9 kg" },
    ] },
  { id: "l2-11", name: "WOD · sprints rameur", format: "6 × (250 m rameur + 10 air squats), repos 1 min",
    stimulus: "Chaque 250 m à la même allure, à 2 s près. Note ton temps à chaque tour.",
    steps: () => [
      { name: "Rameur", detail: "250 m" },
      { name: "Air squats", detail: "10" },
    ] },
  { id: "l2-12", name: "WOD · chipper court", format: "pour le temps, cap 14 min",
    stimulus: "Une seule fois chaque mouvement, du début à la fin. Découpe les wall balls en séries de 10.",
    steps: (k) => [
      { name: "Rameur", detail: "30 cal" },
      { name: "Wall balls", detail: "30 · 9 kg" },
      { name: "Fentes DB", detail: `20 (10/jambe) · 2 × ${kg(k.db / 2)}` },
      { name: "Burpees", detail: "15" },
      { name: "SkiErg", detail: "20 cal" },
    ] },
];

/** Jeudi, après la technique et la force haut du corps : épaules et tirage en appoint, le cardio d'abord. */
export const WODS_UPPER: Wod[] = [
  { id: "u2-1", name: "WOD · snatch et rameur", format: "AMRAP 12 min",
    stimulus: "Allure régulière : le même temps à chaque tour.",
    steps: (k) => [
      { name: "DB snatch alternés", detail: `10 · ${kg(k.db)}` },
      { name: "Rameur", detail: "12 cal" },
      { name: "Pompes", detail: "8" },
    ] },
  { id: "u2-2", name: "WOD · Tabata pompes et ski", format: "Tabata 8 min, 16 × 20 s / 10 s", circuit: { rounds: 8, work: 20, rest: 10 },
    stimulus: "Les intervalles alternent pompes et SkiErg. Pompes sur les genoux dès que la forme casse.",
    steps: () => [
      { name: "Pompes", detail: "max en 20 s" },
      { name: "SkiErg", detail: "max cal en 20 s" },
    ] },
  { id: "u2-3", name: "WOD · intervalles 5 × 2 min", format: "5 × 2 min, repos 1 min", circuit: { rounds: 5, work: 120, rest: 60, whole: true },
    stimulus: "Dans chaque fenêtre : les burpees puis max de calories au rameur. Score : total des calories.",
    steps: () => [
      { name: "Burpees", detail: "8" },
      { name: "Rameur", detail: "max cal" },
    ] },
  { id: "u2-4", name: "WOD · course et pompes", format: "4 tours pour le temps, cap 16 min",
    stimulus: "Course à allure seuil, pompes en séries cassées tôt.",
    steps: (k) => [
      { name: "Course", detail: "400 m" },
      { name: "Pompes", detail: "15" },
      { name: "DB push press", detail: `10 · 2 × ${kg(k.db / 2)}` },
    ] },
  { id: "u2-5", name: "WOD · sprint 7 min", format: "AMRAP 7 min",
    stimulus: "7 et 7, sans t'arrêter. Vise 7 tours.",
    steps: (k) => [
      { name: "DB thrusters", detail: `7 · 2 × ${kg(k.db / 2)}` },
      { name: "Burpees over DB", detail: "7" },
    ] },
  { id: "u2-6", name: "WOD · EMOM 14 alterné", format: "EMOM 14 min", circuit: { rounds: 7, work: 60, rest: 0 },
    stimulus: "Minutes impaires : push press. Minutes paires : SkiErg. 15 s de repos au moins.",
    steps: (k) => [
      { name: "DB push press", detail: `10 · 2 × ${kg(k.db / 2)}` },
      { name: "SkiErg", detail: "12 cal" },
    ] },
  { id: "u2-7", name: "WOD · devil press et ski", format: "pour le temps, cap 10 min",
    stimulus: "15-12-9 de chaque : le devil press reste propre, dos plat.",
    steps: (k) => [
      { name: "DB devil press", detail: `15-12-9 · 2 × ${kg(k.db / 2)}` },
      { name: "SkiErg", detail: "15-12-9 cal" },
    ] },
  { id: "u2-8", name: "WOD · AMRAP 16 aérobie", format: "AMRAP 16 min",
    stimulus: "Une séance de fond : respiration contrôlée, jamais dans le rouge.",
    steps: (k) => [
      { name: "Rameur", detail: "300 m" },
      { name: "Wall balls", detail: "10 · 9 kg" },
      { name: "Relevés de genoux suspendu", detail: "8" },
      { name: "DB hang clean", detail: `8 · 2 × ${kg(k.db / 2)}` },
    ] },
  { id: "u2-9", name: "WOD · bench et carry", format: "4 tours pour le temps, cap 12 min",
    stimulus: "Le bench du Metcon X, puis les avant-bras sur le carry.",
    steps: (k) => [
      { name: "DB bench press", detail: `15 · ${kg(k.db)}` },
      { name: "Farmer carry", detail: `40 m · 2 × ${kg(k.db)}` },
      { name: "Vélo (ou rameur)", detail: "12 cal" },
    ] },
  { id: "u2-10", name: "WOD · échelle EMOM", format: "EMOM 10 min", circuit: { rounds: 10, work: 60, rest: 0 },
    stimulus: "Minute 1 : 2 de chaque, minute 2 : 4, puis +2 chaque minute. Quand tu ne finis plus la minute, reste au dernier palier.",
    steps: (k) => [
      { name: "DB push press + burpees", detail: `2, 4, 6… · 2 × ${kg(k.db / 2)}` },
    ] },
  { id: "u2-11", name: "WOD · 3 × 4 min", format: "3 × 4 min, repos 1 min 30", circuit: { rounds: 3, work: 240, rest: 90, whole: true },
    stimulus: "AMRAP dans chaque fenêtre de 4 min. Même nombre de tours à chaque fois.",
    steps: (k) => [
      { name: "SkiErg", detail: "12 cal" },
      { name: "DB push press", detail: `10 · 2 × ${kg(k.db / 2)}` },
      { name: "Tractions (ou ring rows)", detail: "6" },
    ] },
  { id: "u2-12", name: "WOD · chipper haut du corps", format: "pour le temps, cap 15 min",
    stimulus: "Une fois chaque mouvement. Les tractions en séries de 5.",
    steps: (k) => [
      { name: "SkiErg", detail: "25 cal" },
      { name: "DB bench press", detail: `25 · ${kg(k.db)}` },
      { name: "Tractions (ou ring rows)", detail: "20" },
      { name: "Wall balls", detail: "25 · 9 kg" },
      { name: "Rameur", detail: "25 cal" },
    ] },
];

/** Vendredi : toujours les mouvements du Metcon X, mais plus de formats et de durées. */
export const METCONS_X2: Wod[] = [
  ...METCONS_X.slice(0, 2),
  { id: "mx5", name: "Metcon · 4 × 4 min", format: "4 × 4 min, repos 1 min", circuit: { rounds: 4, work: 240, rest: 60, whole: true },
    stimulus: "AMRAP dans chaque fenêtre. Allure compétition : même score sur les 4.",
    steps: (k) => [
      { name: "Rameur", detail: "12 cal" },
      { name: "DB ground to overhead", detail: `10 · ${kg(k.db)}` },
      { name: "Sandbag squats", detail: `10 · ${kg(k.sb)}` },
    ] },
  METCONS_X[2],
  { id: "mx6", name: "Metcon · chipper inversé", format: "pour le temps, cap 15 min",
    stimulus: "Le Metcon X à l'envers : les burpees frais, le rameur fatigué.",
    steps: (k) => [
      { name: "Burpees over bench", detail: "20" },
      { name: "Sandbag squats", detail: `20 · ${kg(k.sb)}` },
      { name: "DB bench press", detail: `20 · ${kg(k.db)}` },
      { name: "DB ground to overhead", detail: `20 · ${kg(k.db)}` },
      { name: "Rameur", detail: "25 cal" },
    ] },
  METCONS_X[3],
  { id: "mx7", name: "Metcon · E2MOM 16", format: "E2MOM 16 min, toutes les 2 min", circuit: { rounds: 4, work: 120, rest: 0 },
    stimulus: "Toutes les 2 min, A puis B en alternance. Chaque bloc en 1 min 30 au plus.",
    steps: (k) => [
      { name: "A · Rameur + DB bench", detail: `15 cal + 10 · ${kg(k.db)}` },
      { name: "B · Sandbag carry + burpees over bench", detail: `30 m · ${kg(k.sb)} + 10` },
    ] },
  { id: "mx8", name: "Metcon · AMRAP 18", format: "AMRAP 18 min",
    stimulus: "Long et régulier : c'est la durée du Metcon X. Ne pars pas trop vite.",
    steps: (k) => [
      { name: "Rameur", detail: "10 cal" },
      { name: "DB ground to overhead", detail: `8 · ${kg(k.db)}` },
      { name: "DB bench press", detail: `8 · ${kg(k.db)}` },
      { name: "Sandbag squats", detail: `8 · ${kg(k.sb)}` },
      { name: "Burpees over bench", detail: "8" },
    ] },
];

/** Metcon X officiel (ATHX 2027), individuel et duo. */
export function metconXSteps(k: Kit, pairs: boolean): PlanStep[] {
  return pairs
    ? [
        { name: "Rameur", detail: "60 cal", cue: "en duo : le travail se répartit comme vous voulez" },
        { name: "DB ground to overhead", detail: `45 · ${kg(k.db)}` },
        { name: "DB bench press", detail: `60 · ${kg(k.db)}` },
        { name: "Sandbag squats", detail: `45 · ${kg(k.sb)}` },
        { name: "Sandbag carry", detail: `60 m · ${kg(k.sb)}` },
        { name: "Burpees over soft bench", detail: "45" },
        { name: "Rameur", detail: "60 cal", cue: "cap 25 min" },
      ]
    : [
        { name: "Rameur", detail: "45 cal" },
        { name: "DB ground to overhead", detail: `30 · ${kg(k.db)}` },
        { name: "DB bench press", detail: `30 · ${kg(k.db)}` },
        { name: "Sandbag squats", detail: `30 · ${kg(k.sb)}` },
        { name: "Sandbag carry", detail: `30 m · ${kg(k.sb)}` },
        { name: "Burpees over soft bench", detail: "30" },
        { name: "Rameur", detail: "45 cal", cue: "cap 25 min" },
      ];
}

/** Le WOD devient un exercice de la séance (détaillé, avec son chrono). */
export function wodItem(w: Wod, k: Kit): PlanItem {
  return {
    name: w.name,
    detail: `${w.format} · ${w.stimulus}`,
    sets: 1,
    steps: w.steps(k),
    circuit: w.circuit,
    testId: w.testId,
  };
}

/** Choix tournant : une semaine sur l'autre, jamais le même. */
export const pick = <T,>(list: T[], n: number) => list[((n % list.length) + list.length) % list.length];
