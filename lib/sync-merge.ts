// Fusion prudente entre deux versions des données (téléphone ↔ Supabase).
//
// La version la plus récente gagne, MAIS on ne perd jamais ce que tu as saisi toi-même :
// objectifs, ambitions, pesées, séances du journal, tests et perfs présents dans l'autre version
// sont conservés, sauf si tu les as supprimés exprès (ils sont alors notés dans `deleted`).
// Ça évite qu'un appareil « vide » (nouvelle installation, stockage effacé par iOS, session expirée)
// écrase tout en se synchronisant.

import type { AppData } from "./types";

export const tomb = {
  session: (id: string) => `s:${id}`,
  goal: (key: string) => `goal:${key}`,
  weight: (date: string) => `w:${date}`,
  test: (id: string) => `t:${id}`,
  perf: (id: string) => `p:${id}`,
  strava: (id: number) => `strava:${id}`,
};

function unionBy<T>(newer: T[], older: T[], key: (x: T) => string, dead: Set<string>, tag: (k: string) => string): T[] {
  const alive = (x: T) => !dead.has(tag(key(x)));
  const kept = newer.filter(alive);
  const seen = new Set(kept.map(key));
  const extra = older.filter((x) => !seen.has(key(x)) && alive(x));
  return extra.length || kept.length !== newer.length ? [...kept, ...extra] : newer;
}

/** `newer` gagne en cas de conflit ; ce qui n'existe que dans `older` est récupéré. */
export function unite(newer: AppData, older: AppData): AppData {
  const deleted = [...new Set([...(newer.deleted ?? []), ...(older.deleted ?? [])])];
  const dead = new Set(deleted);

  const sessionKey = (s: AppData["sessions"][number]) => (s.strava?.id ? `strava-${s.strava.id}` : s.id);
  const live = (s: AppData["sessions"][number]) => !dead.has(tomb.session(s.id)) && !(s.strava && dead.has(tomb.strava(s.strava.id)));
  const sessions = unionBy(newer.sessions.filter(live), older.sessions.filter(live), sessionKey, new Set(), (k) => k)
    .sort((a, b) => b.date.localeCompare(a.date));

  const goals = { ...newer.goals };
  for (const k of Object.keys(goals)) if (dead.has(tomb.goal(k))) delete (goals as Record<string, unknown>)[k];
  for (const [k, g] of Object.entries(older.goals ?? {})) {
    if (g && !(k in goals) && !dead.has(tomb.goal(k))) (goals as Record<string, typeof g>)[k] = g;
  }

  const weightLog = unionBy(newer.profile.weightLog ?? [], older.profile?.weightLog ?? [], (w) => w.date, dead, tomb.weight)
    .sort((a, b) => a.date.localeCompare(b.date));

  // séances sautées / échangées : par jour, la décision la plus récente gagne (annulations comprises)
  const latest = <T extends { at: number }>(a?: Record<string, T>, b?: Record<string, T>) => {
    const out: Record<string, T> = { ...(b ?? {}) };
    for (const [k, v] of Object.entries(a ?? {})) if (!out[k] || v.at >= out[k].at) out[k] = v;
    return Object.keys(out).length ? out : undefined;
  };

  const checks = { ...older.checks };
  for (const [day, items] of Object.entries(newer.checks ?? {})) checks[day] = { ...(older.checks?.[day] ?? {}), ...items };

  return {
    ...newer,
    sessions,
    goals,
    ambitions: newer.ambitions?.trim() ? newer.ambitions : older.ambitions ?? "",
    tests: unionBy(newer.tests, older.tests ?? [], (t) => t.id, dead, tomb.test),
    perfs: unionBy(newer.perfs, older.perfs ?? [], (p) => p.id, dead, tomb.perf),
    maxes: { ...older.maxes, ...newer.maxes },
    coach: unionBy(newer.coach, older.coach ?? [], (c) => c.id, dead, (k) => `c:${k}`).sort((a, b) => b.at - a.at),
    checks,
    overrides: { ...older.overrides, ...newer.overrides },
    skipped: latest(newer.skipped, older.skipped),
    swaps: latest(newer.swaps, older.swaps),
    dayMode: latest(newer.dayMode, older.dayMode),
    edits: latest(newer.edits, older.edits),
    profile: { ...older.profile, ...newer.profile, weightLog },
    stravaDismissed: [...new Set([...(newer.stravaDismissed ?? []), ...(older.stravaDismissed ?? [])])],
    seeds: [...new Set([...(newer.seeds ?? []), ...(older.seeds ?? [])])],
    stravaHistoryAt: Math.max(newer.stravaHistoryAt ?? 0, older.stravaHistoryAt ?? 0) || undefined,
    stravaFullImport: Math.max(newer.stravaFullImport ?? 0, older.stravaFullImport ?? 0) || undefined,
    deleted,
    updatedAt: Math.max(newer.updatedAt, older.updatedAt),
  };
}

/** Résumé comparable : sert à savoir si la fusion a apporté quelque chose à renvoyer au serveur. */
export function fingerprint(d: AppData): string {
  return [
    d.sessions.length, Object.keys(d.goals).sort().join(","), d.ambitions.length, d.profile.weightLog.length,
    d.tests.length, d.perfs.length, d.coach.length, Object.keys(d.checks).length, Object.keys(d.overrides).length,
    (d.deleted ?? []).length, (d.seeds ?? []).length, (d.stravaDismissed ?? []).length,
    Object.values(d.skipped ?? {}).map((x) => x.at).join("."), Object.values(d.swaps ?? {}).map((x) => x.at).join("."),
    Object.values(d.dayMode ?? {}).map((x) => x.at).join("."), Object.values(d.edits ?? {}).map((x) => x.at).join("."),
  ].join("|");
}
