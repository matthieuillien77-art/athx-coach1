// Registre des profils (côté serveur uniquement) : une ligne « profiles » dans la table athx_state de Supabase.
// Chaque profil : identifiant, prénom, empreinte PBKDF2 de son code (sel aléatoire), date de création.
// Ses données d'entraînement vivent dans leur propre ligne (profile-<id>), voir /api/sync.

import { getRow, readRow, writeRow } from "./supabase";
import { OWNER } from "./auth";

export interface StoredProfile { id: string; name: string; salt: string; hash: string; createdAt: string }
interface Registry { list: StoredProfile[] }

const ROW = "profiles";
const ITER = 120_000;
const hex = (buf: ArrayBuffer | Uint8Array) => Array.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => new Uint8Array(s.match(/../g)!.map((h) => parseInt(h, 16)));

async function derive(password: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: ITER }, key, 256);
  return hex(bits);
}

/** Comparaison à temps constant (deux empreintes hexadécimales de même longueur). */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function listProfiles(): Promise<StoredProfile[]> {
  return (await getRow<Registry>(ROW))?.list ?? [];
}

export async function findProfile(id: string): Promise<StoredProfile | null> {
  if (id === OWNER) return null;
  return (await listProfiles()).find((p) => p.id === id) ?? null;
}

/** Profil dont c'est le code, ou null. */
export async function profileForPassword(password: string): Promise<StoredProfile | null> {
  for (const p of await listProfiles()) {
    if (same(await derive(password, unhex(p.salt)), p.hash)) return p;
  }
  return null;
}

/** Registre lu sans tolérance : si la lecture échoue, on n'écrit rien (sinon on effacerait les autres profils). */
async function registry(): Promise<{ list: StoredProfile[] } | { error: string }> {
  const r = await readRow<Registry>(ROW);
  return r.ok ? { list: r.data?.list ?? [] } : { error: r.error };
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string; status: number };
const fail = (error: string, status = 502) => ({ ok: false as const, error, status });

export async function createProfile(name: string, password: string): Promise<Result<StoredProfile>> {
  const reg = await registry();
  if ("error" in reg) return fail(reg.error);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const id = hex(crypto.getRandomValues(new Uint8Array(6)));
  const p: StoredProfile = { id, name, salt: hex(salt), hash: await derive(password, salt), createdAt: new Date().toISOString() };
  const err = await writeRow(ROW, { list: [...reg.list, p] } satisfies Registry);
  if (err) return fail(err);
  // relecture : on ne dit « créé » que si Supabase l'a vraiment gardé
  const check = await registry();
  if ("error" in check) return fail(check.error);
  if (!check.list.some((x) => x.id === id)) return fail("Supabase a accepté l'envoi mais le profil n'apparaît pas à la relecture. Vérifie que la colonne id de la table athx_state est bien la clé primaire (supabase/schema.sql).");
  return { ok: true, value: p };
}

export async function setProfilePassword(id: string, password: string): Promise<Result<true>> {
  const reg = await registry();
  if ("error" in reg) return fail(reg.error);
  const p = reg.list.find((x) => x.id === id);
  if (!p) return fail("Profil introuvable.", 404);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  p.salt = hex(salt);
  p.hash = await derive(password, salt);
  const err = await writeRow(ROW, { list: reg.list } satisfies Registry);
  return err ? fail(err) : { ok: true, value: true };
}

/** Retire le profil du registre : sa session ne passe plus. Ses données restent dans Supabase (profile-<id>). */
export async function removeProfile(id: string): Promise<Result<true>> {
  const reg = await registry();
  if ("error" in reg) return fail(reg.error);
  const err = await writeRow(ROW, { list: reg.list.filter((p) => p.id !== id) } satisfies Registry);
  return err ? fail(err) : { ok: true, value: true };
}

/** Ligne Supabase des données d'un profil. */
export const dataRow = (profile: string) => (profile === OWNER ? "main" : `profile-${profile}`);
export const backupPrefix = (profile: string) => (profile === OWNER ? "backup-" : `profile-${profile}-backup-`);
