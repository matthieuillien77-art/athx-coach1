import { NextResponse, type NextRequest } from "next/server";
import { OWNER, sessionProfile } from "@/lib/auth";
import { backupPrefix, dataRow, findProfile } from "@/lib/profiles-server";
import { explainSupabase, supabaseConfig } from "@/lib/supabase";

// Toutes tes données d'entraînement en JSON dans Supabase (table athx_state, créée par supabase/schema.sql).
// - ligne "main" : l'état courant ;
// - lignes "backup-AAAA-MM-JJ" : une copie par jour, pour pouvoir revenir en arrière quoi qu'il arrive.
// Autres profils : « profile-<id> » et « profile-<id>-backup-AAAA-MM-JJ », jamais visibles depuis un autre profil.
// La clé secrète ne quitte jamais le serveur. Les redéploiements Vercel ne touchent pas à ces données.

/** Profil de la requête, encore inscrit au registre (un profil retiré n'a plus accès à ses données). */
async function who(request: NextRequest): Promise<string | NextResponse> {
  const id = await sessionProfile(request.cookies);
  if (!id) return NextResponse.json({ error: "non autorisé" }, { status: 401 });
  if (id !== OWNER && process.env.APP_PASSWORD && !(await findProfile(id))) {
    return NextResponse.json({ error: "Ce profil a été retiré." }, { status: 401 });
  }
  return id;
}
const KEEP_BACKUPS = 30;

const config = supabaseConfig;
const explain = explainSupabase;

async function call(url: string, init: RequestInit, key: string) {
  let res: Response;
  try {
    res = await fetch(url, { ...init, cache: "no-store" });
  } catch {
    return { ok: false as const, error: "Impossible de joindre Supabase : projet en pause ou SUPABASE_URL erronée. Ouvre supabase.com › ton projet › Restore project." };
  }
  if (!res.ok) return { ok: false as const, error: explain(res.status, await res.text().catch(() => ""), key) };
  return { ok: true as const, res };
}

export async function GET(request: NextRequest) {
  const c = config();
  if (!c) return NextResponse.json({ configured: false, data: null });
  const profile = await who(request);
  if (profile instanceof NextResponse) return profile;
  const prefix = backupPrefix(profile);
  const sp = request.nextUrl.searchParams;

  // liste des sauvegardes quotidiennes (celles du profil connecté seulement)
  if (sp.get("backups") === "1") {
    const r = await call(`${c.endpoint}?id=like.${prefix}*&select=id,updated_at&order=id.desc&limit=${KEEP_BACKUPS}`, { headers: c.headers }, c.key);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 502 });
    return NextResponse.json({ backups: await r.res.json() });
  }
  const id = sp.get("backup");
  const rowId = id && id.startsWith(prefix) && /^\d{4}-\d{2}-\d{2}$/.test(id.slice(prefix.length)) ? id : dataRow(profile);
  const r = await call(`${c.endpoint}?id=eq.${rowId}&select=data`, { headers: c.headers }, c.key);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 502 });
  const rows = (await r.res.json()) as { data: unknown }[];
  return NextResponse.json({ data: rows[0]?.data ?? null });
}

export async function PUT(request: NextRequest) {
  const c = config();
  if (!c) return NextResponse.json({ error: "Supabase non configuré" }, { status: 501 });
  const profile = await who(request);
  if (profile instanceof NextResponse) return profile;
  const prefix = backupPrefix(profile);
  const body = (await request.json().catch(() => null)) as { data?: unknown } | null;
  if (!body?.data || typeof body.data !== "object") {
    return NextResponse.json({ error: "données manquantes" }, { status: 400 });
  }
  const now = new Date().toISOString();
  const rows = [
    { id: dataRow(profile), data: body.data, updated_at: now },
    { id: `${prefix}${now.slice(0, 10)}`, data: body.data, updated_at: now },
  ];
  const r = await call(c.endpoint, {
    method: "POST",
    headers: { ...c.headers, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(rows),
  }, c.key);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 502 });

  // ménage : on garde les 30 dernières sauvegardes quotidiennes (sans bloquer la réponse en cas d'échec)
  const cutoff = new Date(Date.now() - KEEP_BACKUPS * 86400_000).toISOString().slice(0, 10);
  await call(`${c.endpoint}?id=like.${prefix}*&id=lt.${prefix}${cutoff}`, { method: "DELETE", headers: c.headers }, c.key).catch(() => null);
  return NextResponse.json({ ok: true, at: now });
}
