export type MaxKey = "s2oh" | "squat" | "deadlift";

export type Category = "ATHX" | "PRO";

export interface Settings {
  category: Category;
  /** ancienne date de Paris (gardée pour compatibilité) */
  parisDate: string;
  madridDate: string;
  /** compétition test avant Madrid */
  testComp?: "bruxelles" | "paris" | "aucune";
  testDate?: string;
  /** Version des réglages du plan (migrations ponctuelles). */
  planV?: number;
  /** jour de la pesée hebdomadaire (1 = lundi … 7 = dimanche) */
  weighDay?: number;
  sandbagKg: number;
  dbKg: number;
  fcMax?: number;
  /** profil invité : programme écrit par le coach (pas le plan ATHX de Matthieu) */
  guest?: boolean;
}

export interface TestResult {
  id: string;
  date: string;
  testId: string;
  value: number; // kg, m, cm, score, ou secondes pour les chronos
  note?: string;
  /** tests de max : RPE du meilleur essai (10 = plus rien en réserve) */
  rpe?: number;
}

export interface SetLog {
  name: string;
  planned?: string;
  load?: number;
  done: string; // ce qui a vraiment été fait, en texte libre
}

export interface SessionLog {
  id: string;
  date: string;
  title: string;
  kind: SessionKind;
  source: "plan" | "manual" | "strava";
  durationMin?: number;
  rpe?: number;
  notes?: string;
  items?: SetLog[];
  coach?: { score: number; verdict: string; resume: string };
  /** Activité Strava rattachée à cette séance du programme. */
  stravaId?: number;
  /** Journée en double : séance du matin ou du soir. */
  part?: "matin" | "soir";
  strava?: {
    id: number;
    sport: string;
    distanceM: number;
    movingTimeS: number;
    avgHr?: number;
    maxHr?: number;
    elevationM?: number;
    avgSpeed?: number; // m/s
    time?: string; // heure de début locale HH:MM
    maxSpeed?: number; // m/s
    effort?: number; // « Relative Effort » Strava
    /** Analyse détaillée d'un match de foot (flux Strava). */
    match?: import("./match").MatchAnalysis;
  };
}

export type SessionKind =
  | "force"
  | "endurance"
  | "mixte"
  | "mobilite"
  | "test"
  | "repos"
  | "foot"
  | "competition";

/** Séance du programme remplacée (validée par le coach ou choisie à la main). */
export interface Override {
  title: string;
  focus: string;
  kind: SessionKind;
  durationMin: number;
  items: { name: string; detail: string }[];
  /** séance complète proposée par l'app (parties détaillées, WOD avec étapes) */
  sections?: { title: string; items: import("./program").PlanItem[] }[];
  reason?: string;
}

export type CoachMode = "seance" | "idee" | "question";

export interface CoachEntry {
  id: string;
  at: number;
  date: string;
  mode: CoachMode;
  input: string;
  output: unknown;
}

/** Coche d'un exercice pendant la séance (clé = "section-item"). */
/** Une série faite : charge et reps (modifiables à la fin de la série). */
export interface SetEntry {
  load?: number;
  reps?: number;
}

export interface ItemCheck {
  done: boolean;
  /** « Ne pas faire » : exercice laissé de côté exprès (réglé, mais pas compté comme fait) */
  skipped?: boolean;
  /** meilleure série (ou charge unique) */
  load?: number;
  reps?: number;
  /** chaque série, dans l'ordre */
  sets?: SetEntry[];
  rpe?: number;
  /** Temps chronométré (s). */
  timeS?: number;
  /** Chiffres lus sur la photo de l'ergo, ou note libre. */
  note?: string;
}

/** Une perf réalisée sur un des trois lifts ATHX (séance ou test). */
export interface LiftPerf {
  id: string;
  date: string;
  key: MaxKey;
  load: number;
  reps: number;
  rpe?: number;
  e1rm: number;
  source: "seance" | "test" | "manuel" | "ia" | "strava";
  note?: string; // origine de la série (ex. strict press converti)
}

/** Perf sur n'importe quel exercice (hors S2OH / squat / deadlift, suivis à part). */
export interface ExercisePerf {
  id: string;
  date: string;
  name: string;
  load?: number; // kg ; absent pour un exercice au poids du corps
  reps?: number;
  rpe?: number;
  e1rm?: number;
  source: "seance" | "manuel";
}

export interface Profile {
  firstName: string;
  lastName: string;
  heightCm?: number;
  weightKg?: number;
  weightLog: { date: string; kg: number }[];
}

/** Évolution du max d'entraînement (pour les courbes). */
export interface MaxPoint {
  date: string;
  key: MaxKey;
  value: number;
}

export interface Goal {
  target: number; // 1RM visé en kg
  date: string; // échéance
}

export interface AppData {
  version: 1;
  updatedAt: number;
  maxes: Partial<Record<MaxKey, number>>; // 1RM estimés, en kg
  tests: TestResult[];
  sessions: SessionLog[];
  settings: Settings;
  overrides: Record<string, Override>;
  /** Jours où la séance a été décalée (pas en forme) : la semaine se recale autour. */
  postponed?: string[];
  /** Séances sautées exprès (raison). `off` = annulé ; la plus récente (`at`) gagne à la synchro. */
  skipped?: Record<string, { reason: string; at: number; off?: boolean }>;
  /** Séances échangées entre deux jours (les deux jours pointent l'un vers l'autre). */
  swaps?: Record<string, { with: string; at: number; off?: boolean }>;
  coach: CoachEntry[];
  checks: Record<string, Record<string, ItemCheck>>;
  perfs: LiftPerf[];
  maxHistory: MaxPoint[];
  goals: Partial<Record<MaxKey, Goal>>;
  ambitions: string; // ce que Matthieu a envie de travailler, en texte libre
  exPerfs: ExercisePerf[];
  profile: Profile;
  stravaLastSync?: number;
  /** Activités Strava que tu as choisi de ne pas rattacher à une séance. */
  stravaDismissed?: number[];
  seeds?: string[]; // imports ponctuels déjà appliqués
  stravaHistoryAt?: number; // date du dernier import complet de l'historique
  /** Version de l'import complet automatique (toutes les activités, pas seulement course et foot). */
  stravaFullImport?: number;
  /** Exercices ajoutés pendant une séance, par jour. `after` = clé de l'exercice après lequel il s'insère. */
  /** Exercices modifiés pour une séance : « date|clé » → le nouveau contenu (of : nom prévu ; off : retour au prévu). */
  edits?: Record<string, { of: string; at: number; off?: boolean; name: string; detail: string; sets?: number; reps?: number; load?: number }>;
  added?: Record<string, { id: string; after: string; name: string; detail: string; sets?: number; load?: number }[]>;
  /** Ce que tu as supprimé exprès (pour que la synchro ne le fasse pas revenir). */
  deleted?: string[];
  /** Option choisie pour la séance du jour : allégée, prévue, en forme (la plus récente gagne). */
  dayMode?: Record<string, { mode: "leger" | "prevu" | "fort"; at: number }>;
  /** Jour de la sauvegarde d'où tes objectifs ont été récupérés. */
  goalsRestoredFrom?: string;
  /** Profil invité : réponses au questionnaire de départ. */
  questionnaire?: Questionnaire;
  /** Profil invité : programme écrit par le coach à partir du questionnaire, bloc après bloc. */
  coachPlan?: CoachPlan;
}

// ── Profil invité : questionnaire et programme du coach ──────────────

export interface Questionnaire {
  at: number;
  answers: Record<string, string | string[]>;
}

export type GuestKind = "force" | "endurance" | "mixte" | "mobilite" | "repos";

export interface GuestExercise {
  nom: string;
  /** cardio, mobilité, précisions : texte libre (durée, allure, sensation) */
  detail: string;
  /** 0 si l'exercice ne se compte pas en séries (cardio, mobilité) */
  series: number;
  reps: number;
  /** RPE visé à la fin de l'exercice, 0 si sans objet */
  rpe: number;
  repos_s: number;
  /** consigne technique courte */
  consigne: string;
}

export interface GuestSessionDef {
  /** 1 = lundi … 7 = dimanche */
  jour: number;
  titre: string;
  type: GuestKind;
  duree_min: number;
  objectif: string;
  sections: { titre: string; exercices: GuestExercise[] }[];
}

export interface GuestWeekRule {
  theme: string;
  allegee: boolean;
  /** séries ajoutées (ou retirées) à chaque exercice compté en séries */
  series_en_plus: number;
  /** RPE visé ajouté (ou retiré) */
  rpe_en_plus: number;
  consigne: string;
}

export interface GuestBlockDef {
  nom: string;
  type: "tests" | "accumulation" | "intensification" | "specifique" | "affutage" | "recuperation";
  objectif: string;
  semaine_type: GuestSessionDef[];
  /** une règle par semaine du bloc (4 en général) */
  progression: GuestWeekRule[];
}

export interface CoachPlan {
  createdAt: number;
  /** lundi où commence le premier bloc */
  start: string;
  resume: string;
  objectif_reformule: string;
  echeance?: string;
  points_de_vigilance: string[];
  principes: string[];
  phases: { nom: string; semaines: number; objectif: string }[];
  reperes: { nom: string; comment: string }[];
  blocs: (GuestBlockDef & { start: string; bilan?: string })[];
}
