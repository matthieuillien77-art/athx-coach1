"use client";

import { useSyncExternalStore } from "react";
import { applySeeds } from "./history-seed";
import type { AppData } from "./types";

const KEY = "athx-coach:v1";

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
    parisDate: "2027-02-14",
    madridDate: "2027-05-16",
    sandbagKg: 50,
    dbKg: 20,
  },
};

let state: AppData = DEFAULT_DATA;
let loaded = false;
const listeners = new Set<() => void>();
let pushTimer: ReturnType<typeof setTimeout> | undefined;

export type SyncStatus = "off" | "idle" | "syncing" | "ok" | "error" | "locked";
let syncStatus: SyncStatus = "idle";
const syncListeners = new Set<() => void>();

function setSyncStatus(s: SyncStatus) {
  syncStatus = s;
  syncListeners.forEach((l) => l());
}

function merge(raw: Partial<AppData>): AppData {
  return applySeeds({
    ...DEFAULT_DATA,
    ...raw,
    maxes: { ...DEFAULT_DATA.maxes, ...raw.maxes },
    settings: { ...DEFAULT_DATA.settings, ...raw.settings },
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
    profile: { ...DEFAULT_DATA.profile, ...raw.profile, weightLog: raw.profile?.weightLog ?? [] },
  });
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    const seeded = !raw || ((JSON.parse(raw) as AppData).seeds?.length ?? 0) < 2;
    state = merge(raw ? JSON.parse(raw) : {});
    if (seeded) persist();
  } catch {
    // stockage indisponible : on reste en mémoire
  }
  void pull();
}

function persist() {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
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
    if (!res.ok) throw new Error(String(res.status));
    const body = (await res.json()) as { configured?: boolean; data: AppData | null };
    if (body.configured === false) return setSyncStatus("off");
    if (body.data && body.data.updatedAt > state.updatedAt) {
      state = merge(body.data);
      persist();
      emit();
      // l'import ponctuel vient d'être ajouté aux données du serveur : on le renvoie
      if ((body.data.seeds?.length ?? 0) < 2) { await push(); return; }
    } else if (state.updatedAt > (body.data?.updatedAt ?? 0)) {
      await push();
      return;
    }
    setSyncStatus("ok");
  } catch {
    setSyncStatus("error");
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
    if (!res.ok) throw new Error(String(res.status));
    setSyncStatus("ok");
  } catch {
    setSyncStatus("error");
  }
}

function schedulePush() {
  if (syncStatus === "off") return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void push(), 1500);
}

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
