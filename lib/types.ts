export type MaxKey = "s2oh" | "squat" | "deadlift";

export type Category = "ATHX" | "PRO";

export interface Settings {
  category: Category;
  parisDate: string;
  madridDate: string;
  sandbagKg: number;
  dbKg: number;
}

export interface TestResult {
  id: string;
  date: string;
  testId: string;
  value: number; // kg, m, cm, score, ou secondes pour les chronos
  note?: string;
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
  strava?: {
    id: number;
    sport: string;
    distanceM: number;
    movingTimeS: number;
    avgHr?: number;
    maxHr?: number;
    elevationM?: number;
  };
}

export type SessionKind =
  | "force"
  | "endurance"
  | "mixte"
  | "mobilite"
  | "test"
  | "repos"
  | "competition";

/** Séance du programme remplacée (validée par le coach ou choisie à la main). */
export interface Override {
  title: string;
  focus: string;
  kind: SessionKind;
  durationMin: number;
  items: { name: string; detail: string }[];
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

export interface AppData {
  version: 1;
  updatedAt: number;
  maxes: Partial<Record<MaxKey, number>>; // 1RM estimés, en kg
  tests: TestResult[];
  sessions: SessionLog[];
  settings: Settings;
  overrides: Record<string, Override>;
  coach: CoachEntry[];
}
