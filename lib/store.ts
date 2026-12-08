"use client";

import { useSyncExternalStore } from "react";
import { applySeeds } from "./history-seed";
import { configurePlan } from "./program";
import { floorMaxes } from "./progress";
import { todayISO } from "./dates";
import { fingerprint, unite } from "./sync-merge";
import type { AppData } from "./types";

import { currentProfile, OWNER } from "./who";

/** Données de chaque profil rangées à part sur l'appareil (Matthieu garde sa clé d'origine). */
const keyFor = () => (currentProfile() === OWNER ? "athx-coach:v1" : `athx-coach:v1:${currentProfile()}`);

export const DEFAULT_DATA: AppData = {
  version: 1,
  updatedAt: 0,
  maxes: { deadlift: 180 },
  tests: [],
  sessions: [],
  overrides: {},
  coach: [],
  checks: {},
  perfs: [],
  maxHistory: [],
  goals: {},
  ambitions: "",
  exPerfs: [],
  profile: { firstName: "Matthieu", lastName: "Illien", heightCm: 183, weightKg: 95, weightLog: [] },
  settings: {
    category: "ATHX",
    parisDate: "2027-02-13",
    madridDate: "2027-05-08",
    testComp: "paris",
    testDate: "2027-02-13",
    sandbagKg: 50,
    dbKg: 20,
  },
};

let state: AppData = DEFAULT_DATA;
let ready = false; // le serveur a été lu au moins une fois depuis l'ouverture
let loaded = false;
const listeners = new Set<() => void>();
let pushTimer: ReturnType<typeof setTimeout> | undefined;

export type SyncStatus = "off" | "idle" | "syncing" | "ok" | "error" | "locked";
let syncStatus: SyncStatus = "idle";
let syncError = "";
let lastSyncAt = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let retryDelay = 15_000;
const syncListeners = new Set<() => void>();

function setSyncStatus(s: SyncStatus, err = "") {
  syncStatus = s;
  syncError = s === "error" ? err : "";
  if (s === "ok") { lastSyncAt = Date.now(); retryDelay = 15_000; clearTimeout(retryTimer); }
  if (s === "error") {
    // nouvel essai automatique : 15 s, 30 s, 1 min… jusqu'à 5 min
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => void push(), retryDelay);
    retryDelay = Math.min(retryDelay * 2, 300_000);
  }
  syncListeners.forEach((l) => l());
}

export function getSyncInfo() {
  return { status: syncStatus, error: syncError, lastSyncAt };
}

async function errorOf(res: Response) {
  const j = (await res.json().catch(() => ({}))) as { error?: string };
  if (res.status === 401) return "Session expirée : reconnecte-toi avec ton mot de passe.";
  return j.error ?? `Erreur serveur (${res.status}).`;
}

/** Réglages : Paris complet en solo → compétition test au choix (Bruxelles par défaut), Madrid le 8 mai. */
function migrateSettings(st: Partial<AppData["settings"]> | undefined): AppData["settings"] {
  const s = { ...DEFAULT_DATA.settings, ...st };
  if (!st?.testComp) { s.testComp = "paris"; s.testDate = "2027-02-13"; }
  if (s.madridDate === "2027-05-16") s.madridDate = "2027-05-08";
  // 26/10 : ATHX Paris en duo le 14 février devient la première échéance (Bruxelles abandonné)
  if ((s.planV ?? 0) < 2) { s.testComp = "paris"; s.testDate = "2027-02-13"; s.planV = 2; }
  // 08/12 : ATHX Paris duo, c'est le samedi 13 février, pas le dimanche 14
  if ((s.planV ?? 0) < 3) {
    if (s.testDate === "2027-02-14") s.testDate = "2027-02-13";
    if (s.parisDate === "2027-02-14") s.parisDate = "2027-02-13";
    s.planV = 3;
  }
  return s;
}

/** 26/10 : séance du jour enregistrée par erreur par le coach (rien n'a été fait) : on l'efface une fois. */
function fixOct26(d: AppData): AppData {
  const ID = "fix-2026-10-26-seance";
  if (d.seeds?.includes(ID)) return d;
  const day = "2026-10-26";
  const gone = d.sessions.filter((s) => s.date === day && s.source !== "strava");
  const checks = { ...d.checks };
  delete checks[day];
  return {
    ...d,
    sessions: d.sessions.filter((s) => !(s.date === day && s.source !== "strava")),
    checks,
    perfs: d.perfs.filter((p) => !(p.date === day && p.source !== "strava")),
    exPerfs: d.exPerfs.filter((p) => p.date !== day),
    coach: d.coach.filter((c) => !(c.date === day && c.mode === "seance")),
    deleted: [...(d.deleted ?? []), ...gone.map((s) => `s:${s.id}`),
      ...d.perfs.filter((p) => p.date === day && p.source !== "strava").map((p) => `p:${p.id}`),
      ...d.coach.filter((c) => c.date === day && c.mode === "seance").map((c) => `c:${c.id}`)],
    seeds: [...(d.seeds ?? []), ID],
  };
}

/**
 * 18/11 : le max d'entraînement baissait après les séances de volume à RPE modéré (le squat était passé
 * sous 175 kg alors que Matthieu progresse). Une fois : chaque max revient à sa plus haute valeur depuis
 * le dernier test de ce lift, et le squat à 175 kg minimum.
 */
function fixMaxesNov18(d: AppData): AppData {
  const ID = "fix-2026-11-18-maxes";
  if (d.seeds?.includes(ID)) return d;
  const day = "2026-11-18";
  const maxes = { ...d.maxes };
  const maxHistory = [...d.maxHistory];
  for (const key of ["s2oh", "squat", "deadlift"] as const) {
    const lastTest = d.perfs.filter((p) => p.key === key && p.source === "test").map((p) => p.date).sort().pop() ?? "";
    const peak = Math.max(0, ...d.maxHistory.filter((h) => h.key === key && h.date >= lastTest).map((h) => h.value));
    const floor = key === "squat" ? 175 : 0;
    const want = Math.max(peak, floor);
    if (want && (maxes[key] ?? 0) < want) {
      maxes[key] = want;
      maxHistory.push({ date: day, key, value: want });
    }
  }
  return { ...d, maxes, maxHistory, seeds: [...(d.seeds ?? []), ID] };
}

/** Point de départ d'un autre profil : rien de Matthieu (ni historique, ni maxima, ni compétitions). */
export const GUEST_DATA: AppData = {
  ...DEFAULT_DATA,
  maxes: {},
  profile: { firstName: "", lastName: "", weightLog: [] },
  settings: { ...DEFAULT_DATA.settings, guest: true, testComp: "aucune", testDate: undefined, parisDate: "", madridDate: "" },
};

function merge(raw: Partial<AppData>): AppData {
  if (currentProfile() !== OWNER) {
    // autre profil : pas de migrations ni d'imports propres à Matthieu
    const settings = { ...GUEST_DATA.settings, ...raw.settings, guest: true };
    configurePlan(settings, raw.coachPlan);
    return floorMaxes(fill(GUEST_DATA, raw, settings), todayISO());
  }
  const settings = migrateSettings(raw.settings);
  configurePlan(settings);
  return floorMaxes(fixMaxesNov18(fixOct26(applySeeds(fill(DEFAULT_DATA, raw, settings)))), todayISO());
}

function fill(base: AppData, raw: Partial<AppData>, settings: AppData["settings"]): AppData {
  return {
    ...base,
    ...raw,
    maxes: { ...base.maxes, ...raw.maxes },
    settings,
    tests: raw.tests ?? [],
    sessions: raw.sessions ?? [],
    overrides: raw.overrides ?? {},
    coach: raw.coach ?? [],
    checks: raw.checks ?? {},
    perfs: raw.perfs ?? [],
    maxHistory: raw.maxHistory ?? [],
    goals: raw.goals ?? {},
    ambitions: raw.ambitions ?? "",
    exPerfs: raw.exPerfs ?? [],
    profile: { ...base.profile, ...raw.profile, weightLog: raw.profile?.weightLog ?? [] },
  };
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(keyFor());
    state = merge(raw ? JSON.parse(raw) : {});
    persist();
  } catch {
    // stockage indisponible : on reste en mémoire
  }
  // demande au navigateur de ne jamais effacer les données de l'app (iPhone : évite le ménage automatique)
  void navigator.storage?.persist?.().catch(() => {});
  // resynchronise quand on revient dans l'app ou que le réseau revient
  window.addEventListener("online", () => void pull());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && syncStatus !== "off" && Date.now() - lastSyncAt > 60_000) void pull();
  });
  void pull();
}

function persist() {
  try {
    window.localStorage.setItem(keyFor(), JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

function emit() {
  listeners.forEach((l) => l());
}

export function getData(): AppData {
  load();
  return state;
}

export function update(fn: (d: AppData) => AppData) {
  load();
  state = { ...fn(state), updatedAt: Date.now() };
  configurePlan(state.settings, state.coachPlan);
  persist();
  emit();
  schedulePush();
}

export function replaceAll(data: Partial<AppData>) {
  state = { ...merge(data), updatedAt: Date.now() };
  persist();
  emit();
  schedulePush();
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useData(): AppData {
  return useSyncExternalStore(subscribe, getData, () => DEFAULT_DATA);
}

export function useSyncInfo() {
  useSyncStatus();
  return getSyncInfo();
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (l) => {
      syncListeners.add(l);
      return () => syncListeners.delete(l);
    },
    () => syncStatus,
    () => "idle" as SyncStatus,
  );
}

// ── Synchronisation avec Supabase (via /api/sync) ─────────────

export async function pull(): Promise<void> {
  if (typeof window === "undefined") return;
  setSyncStatus("syncing");
  try {
    const res = await fetch("/api/sync", { cache: "no-store" });
    if (res.status === 501) return setSyncStatus("off");
    if (res.status === 401) return setSyncStatus("locked");
    if (!res.ok) return setSyncStatus("error", await errorOf(res));
    const body = (await res.json()) as { configured?: boolean; data: AppData | null };
    if (body.configured === false) return setSyncStatus("off");
    const remote = body.data ? merge(body.data) : null;
    ready = true;
    if (!remote) { await push(); void rescueGoals(); return; }
    // fusion prudente : la version la plus récente gagne, sans jamais perdre objectifs, pesées, séances…
    const united = remote.updatedAt >= state.updatedAt ? unite(remote, state) : unite(state, remote);
    const changed = fingerprint(united) !== fingerprint(remote) || state.updatedAt > remote.updatedAt
      || (body.data!.seeds?.length ?? 0) < (united.seeds?.length ?? 0);
    state = merge({ ...united, updatedAt: changed ? Math.max(Date.now(), united.updatedAt) : united.updatedAt });
    persist();
    emit();
    void rescueGoals();
    if (changed) { await push(); return; }
    setSyncStatus("ok");
  } catch {
    setSyncStatus("error", "Pas de réseau : tes données restent sur le téléphone et partiront dès que la connexion revient.");
  }
}

export async function push(): Promise<void> {
  setSyncStatus("syncing");
  try {
    const res = await fetch("/api/sync", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: state }),
    });
    if (res.status === 501) return setSyncStatus("off");
    if (res.status === 401) return setSyncStatus("locked");
    if (!res.ok) return setSyncStatus("error", await errorOf(res));
    setSyncStatus("ok");
  } catch {
    setSyncStatus("error", "Pas de réseau : tes données restent sur le téléphone et partiront dès que la connexion revient.");
  }
}

function schedulePush() {
  // tant que le serveur n'a pas été lu, on n'envoie rien : un téléphone « vide » ne doit jamais écraser tes données
  if (syncStatus === "off" || !ready) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void push(), 1500);
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

/**
 * Objectifs perdus (écrasés par un appareil vide avant la fusion prudente) :
 * on les recherche une fois dans les sauvegardes quotidiennes, de la plus récente à la plus ancienne.
 */
async function rescueGoals() {
  const FLAG = "athx-coach:goal-rescue";
  try {
    if (state.settings.guest || Object.keys(state.goals).length || window.localStorage.getItem(FLAG)) return;
    const r = await fetch("/api/sync?backups=1", { cache: "no-store" });
    if (!r.ok) return;
    const { backups } = (await r.json()) as { backups?: { id: string }[] };
    for (const b of backups ?? []) {
      const res = await fetch(`/api/sync?backup=${b.id}`, { cache: "no-store" });
      if (!res.ok) continue;
      const { data } = (await res.json()) as { data: Partial<AppData> | null };
      const goals = data?.goals ?? {};
      if (!Object.keys(goals).length) continue;
      update((d) => {
        const dead = new Set(d.deleted ?? []);
        const keep = Object.fromEntries(Object.entries(goals).filter(([k]) => !dead.has(`goal:${k}`)));
        return {
          ...d,
          goals: { ...keep, ...d.goals },
          ambitions: d.ambitions.trim() ? d.ambitions : data?.ambitions ?? "",
          goalsRestoredFrom: b.id.replace(/^.*backup-/, ""),
        };
      });
      break;
    }
    window.localStorage.setItem(FLAG, String(Date.now()));
  } catch {
    /* on réessaiera à la prochaine ouverture */
  }
}
