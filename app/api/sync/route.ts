import { NextResponse, type NextRequest } from "next/server";

// Une seule ligne dans Supabase : toutes tes données d'entraînement en JSON.
// Table créée par supabase/schema.sql. La clé service_role ne quitte jamais le serveur.

const ROW_ID = "main";

function config() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return {
    endpoint: `${url.replace(/\/$/, "")}/rest/v1/athx_state`,
    // Nouvelles clés « secret » (sb_secret_…) : en-tête apikey seul. Anciennes clés JWT service_role : aussi en Bearer.
    headers: {
      apikey: key,
      ...(key.startsWith("eyJ") ? { Authorization: `Bearer ${key}` } : {}),
      "Content-Type": "application/json",
    } as Record<string, string>,
  };
}

export async function GET() {
  const c = config();
  if (!c) return NextResponse.json({ configured: false, data: null });
  const res = await fetch(`${c.endpoint}?id=eq.${ROW_ID}&select=data`, { headers: c.headers, cache: "no-store" });
  if (!res.ok) return NextResponse.json({ error: await res.text() }, { status: 502 });
  const rows = (await res.json()) as { data: unknown }[];
  return NextResponse.json({ data: rows[0]?.data ?? null });
}

export async function PUT(request: NextRequest) {
  const c = config();
  if (!c) return NextResponse.json({ error: "Supabase non configuré" }, { status: 501 });
  const body = (await request.json().catch(() => null)) as { data?: unknown } | null;
  if (!body?.data || typeof body.data !== "object") {
    return NextResponse.json({ error: "données manquantes" }, { status: 400 });
  }
  const res = await fetch(c.endpoint, {
    method: "POST",
    headers: { ...c.headers, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ id: ROW_ID, data: body.data, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) return NextResponse.json({ error: await res.text() }, { status: 502 });
  return NextResponse.json({ ok: true });
}
