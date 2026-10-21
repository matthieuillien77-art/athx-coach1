"use client";

import { getData, uid, update } from "./store";
import { autoLinkStrava } from "./strava-link";
import type { SessionKind, SessionLog } from "./types";

type StravaActivity = {
  id: number; name: string; sport: string; date: string; distanceM: number;
  movingTimeS: number; elevationM?: number; avgHr?: number; maxHr?: number; avgSpeed?: number; time?: string; maxSpeed?: number; effort?: number;
};

function toLog(a: StravaActivity): SessionLog {
  return {
    id: uid(),
    date: a.date,
    title: a.name,
    kind: stravaKind(a.sport),
    source: "strava",
    durationMin: Math.round(a.movingTimeS / 60),
    strava: {
      id: a.id, sport: a.sport, distanceM: a.distanceM, movingTimeS: a.movingTimeS,
      avgHr: a.avgHr, maxHr: a.maxHr, elevationM: a.elevationM, avgSpeed: a.avgSpeed, time: a.time, maxSpeed: a.maxSpeed, effort: a.effort,
    },
  };
}

/** Ajoute les activités inconnues et complète celles déjà importées (ex. allure manquante). */
function mergeActivities(activities: StravaActivity[]): number {
  let added = 0;
  update((d) => {
    const byId = new Map(d.sessions.filter((s) => s.strava?.id).map((s) => [s.strava!.id, s]));
    const dead = new Set(d.deleted ?? []);
    const fresh: SessionLog[] = [];
    const refreshed = new Map<string, SessionLog>();
    for (const a of activities) {
      const known = byId.get(a.id);
      if (dead.has(`strava:${a.id}`)) continue; // supprimée exprès du journal
      if (!known) fresh.push(toLog(a));
      else if (known.strava && ((known.strava.avgSpeed === undefined && a.avgSpeed !== undefined) || (known.strava.avgHr === undefined && a.avgHr !== undefined) || (!known.strava.time && a.time) || (known.strava.effort === undefined && a.effort !== undefined))) {
        // complète une activité déjà connue (ex. importée sans cardio) avec ce que l'API renvoie
        refreshed.set(known.id, { ...known, strava: { ...known.strava, avgSpeed: known.strava.avgSpeed ?? a.avgSpeed, avgHr: a.avgHr ?? known.strava.avgHr, maxHr: a.maxHr ?? known.strava.maxHr, time: known.strava.time ?? a.time, maxSpeed: known.strava.maxSpeed ?? a.maxSpeed, effort: known.strava.effort ?? a.effort } });
      }
    }
    added = fresh.length;
    if (!fresh.length && !refreshed.size) return { ...d, stravaLastSync: Date.now() };
    const sessions = d.sessions.map((s) => refreshed.get(s.id) ?? s);
    return {
      ...d,
      stravaLastSync: Date.now(),
      sessions: [...sessions, ...fresh].sort((x, y) => y.date.localeCompare(x.date)),
    };
  });
  return added;
}

export type ImportResult =
  | { ok: true; added: number }
  | { ok: false; reason: "not-connected" | "error" };

export function stravaKind(sport: string): SessionKind {
  const s = sport.toLowerCase();
  if (s.includes("soccer") || s.includes("football")) return "foot";
  if (s.includes("weight") || s.includes("crossfit") || s.includes("workout") || s.includes("hiit")) return "mixte";
  if (s.includes("yoga") || s.includes("pilates")) return "mobilite";
  return "endurance";
}

let running: Promise<ImportResult> | null = null;

/** Version de l'import complet automatique : on la monte pour tout réimporter une fois chez toi. */
export const FULL_IMPORT = 1;

const SPORT_FR: Record<string, string> = {
  Run: "Course", TrailRun: "Trail", VirtualRun: "Course (tapis)", Walk: "Marche", Hike: "Randonnée",
  Ride: "Vélo", VirtualRide: "Vélo (home trainer)", MountainBikeRide: "VTT", GravelRide: "Gravel", EBikeRide: "Vélo électrique",
  Swim: "Natation", Rowing: "Aviron", VirtualRow: "Rameur", WeightTraining: "Musculation", Workout: "Entraînement",
  Crossfit: "CrossFit", HighIntensityIntervalTraining: "HIIT", Yoga: "Yoga", Pilates: "Pilates", Soccer: "Foot",
  AlpineSki: "Ski", BackcountrySki: "Ski de rando", NordicSki: "Ski de fond", Snowboard: "Snowboard", Surfing: "Surf",
  Tennis: "Tennis", Padel: "Padel", Squash: "Squash", Badminton: "Badminton", Basketball: "Basket", Elliptical: "Elliptique",
  StairStepper: "Stepper", RockClimbing: "Escalade", Golf: "Golf", Kayaking: "Kayak", StandUpPaddling: "Paddle",
  IceSkate: "Patin", InlineSkate: "Roller", Skateboard: "Skate", Boxing: "Boxe", Volleyball: "Volley",
};

/** Nom du sport Strava en français. */
export function sportLabel(sport: string): string {
  return SPORT_FR[sport] ?? sport.replace(/([a-z])([A-Z])/g, "$1 $2");
}

/** Importe les nouvelles activités Strava (sans doublons). Un seul import à la fois. */
export function importStrava(): Promise<ImportResult> {
  if (running) return running;
  running = (async (): Promise<ImportResult> => {
    try {
      const data = getData();
      const last = data.sessions.filter((s) => s.source === "strava").map((s) => s.date).sort().pop();
      const after = last ? Math.floor(new Date(`${last}T00:00:00`).getTime() / 1000) - 7 * 86_400 : undefined;
      const res = await fetch(`/api/strava/activities${after ? `?after=${after}` : ""}`, { cache: "no-store" });
      if (res.status === 401) return { ok: false, reason: "not-connected" };
      if (!res.ok) return { ok: false, reason: "error" };
      const { activities } = (await res.json()) as { activities: StravaActivity[] };
      const added = mergeActivities(activities);
      autoLinkStrava();
      return { ok: true, added };
    } catch {
      return { ok: false, reason: "error" };
    } finally {
      running = null;
    }
  })();
  return running;
}

/**
 * Importe TOUT l'historique Strava, page par page (200 activités par page).
 * onProgress reçoit le nombre d'activités lues jusqu'ici.
 */
export async function importStravaHistory(onProgress?: (read: number) => void): Promise<ImportResult & { read?: number }> {
  let read = 0;
  let added = 0;
  try {
    for (let page = 1; page <= 40; page++) {
      const res = await fetch(`/api/strava/activities?after=0&page=${page}`, { cache: "no-store" });
      if (res.status === 401) return { ok: false, reason: "not-connected" };
      if (!res.ok) return { ok: false, reason: "error", read };
      const { activities, more } = (await res.json()) as { activities: StravaActivity[]; more: boolean };
      read += activities.length;
      added += mergeActivities(activities);
      onProgress?.(read);
      if (!more) break;
    }
    update((d) => ({ ...d, stravaHistoryAt: Date.now(), stravaFullImport: FULL_IMPORT }));
    autoLinkStrava();
    return { ok: true, added, read };
  } catch {
    return { ok: false, reason: "error", read };
  }
}

// ── Fréquence cardiaque ────────────────────────────────────────

export { fcMax } from "./run-profile";

export const ZONES = [
  { n: 1, label: "Récup", from: 0, to: 0.6, color: "#7c80b0" },
  { n: 2, label: "Endurance", from: 0.6, to: 0.7, color: "#3ea6ff" },
  { n: 3, label: "Tempo", from: 0.7, to: 0.8, color: "#3ddc97" },
  { n: 4, label: "Seuil", from: 0.8, to: 0.9, color: "#ffb020" },
  { n: 5, label: "Max", from: 0.9, to: 9, color: "#ff5b2e" },
];

export function zoneOf(hr: number, max: number) {
  const r = hr / max;
  return ZONES.find((z) => r >= z.from && r < z.to) ?? ZONES[4];
}

/** RPE suggéré à partir de la FC moyenne (indicatif : à corriger selon ton ressenti). */
export function suggestRpe(avgHr: number | undefined, max: number, kind: SessionKind): number | undefined {
  if (!avgHr) return undefined;
  const r = avgHr / max;
  // en force, la FC moyenne reste basse même quand c'est dur : on décale d'un cran
  const bonus = kind === "force" ? 1 : 0;
  const base = r < 0.65 ? 5 : r < 0.72 ? 6 : r < 0.8 ? 7 : r < 0.86 ? 8 : r < 0.91 ? 9 : 10;
  return Math.min(10, base + bonus);
}

export interface HrStream {
  t: number[]; // secondes depuis le début
  hr: number[];
}

const streamCache = new Map<number, HrStream | null>();

export async function fetchHr(activityId: number): Promise<HrStream | null> {
  if (streamCache.has(activityId)) return streamCache.get(activityId)!;
  const res = await fetch(`/api/strava/streams?id=${activityId}`, { cache: "no-store" });
  if (!res.ok) return null;
  const j = (await res.json()) as { t?: number[]; hr?: number[] };
  const s = j.t && j.hr && j.hr.length ? { t: j.t, hr: j.hr } : null;
  streamCache.set(activityId, s);
  return s;
}

/**
 * Pics d'effort : passages au-dessus de 85 % de la FC max, séparés d'au moins 60 s.
 * Sur une séance de force ou un metcon, chaque pic correspond en général à une série ou un round.
 */
export function detectEfforts(s: HrStream, max: number) {
  const thr = 0.85 * max;
  const efforts: { start: number; end: number; peak: number }[] = [];
  let cur: { start: number; end: number; peak: number } | null = null;
  for (let i = 0; i < s.hr.length; i++) {
    if (s.hr[i] >= thr) {
      if (cur && s.t[i] - cur.end <= 60) {
        cur.end = s.t[i];
        cur.peak = Math.max(cur.peak, s.hr[i]);
      } else {
        if (cur) efforts.push(cur);
        cur = { start: s.t[i], end: s.t[i], peak: s.hr[i] };
      }
    }
  }
  if (cur) efforts.push(cur);
  return efforts;
}

export function timeInZones(s: HrStream, max: number) {
  const secs = ZONES.map(() => 0);
  for (let i = 1; i < s.hr.length; i++) {
    const dt = Math.min(30, s.t[i] - s.t[i - 1]);
    secs[zoneOf(s.hr[i], max).n - 1] += dt;
  }
  return secs;
}
