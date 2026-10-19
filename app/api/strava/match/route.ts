import { NextResponse, type NextRequest } from "next/server";
import { analyzeMatch } from "@/lib/match";
import { freshTokens, readTokens, writeTokens } from "@/lib/strava";

// Analyse d'un match de foot : flux Strava (temps, distance, vitesse, FC, mouvement) → stats de match.
export async function GET(request: NextRequest) {
  const stored = await readTokens(request);
  if (!stored) return NextResponse.json({ error: "Strava non connecté" }, { status: 401 });
  const id = request.nextUrl.searchParams.get("id");
  const fcMax = Number(request.nextUrl.searchParams.get("fcmax")) || 190;
  if (!id || !/^\d+$/.test(id)) return NextResponse.json({ error: "id invalide" }, { status: 400 });
  try {
    const { tokens, changed } = await freshTokens(stored);
    const res = await fetch(
      `https://www.strava.com/api/v3/activities/${id}/streams?keys=time,distance,velocity_smooth,heartrate,moving&key_by_type=true`,
      { headers: { Authorization: `Bearer ${tokens.access_token}` }, cache: "no-store" },
    );
    if (res.status === 404) return NextResponse.json({ match: null });
    if (!res.ok) throw new Error(`Strava ${res.status}`);
    const j = (await res.json()) as Record<string, { data: unknown[] } | undefined>;
    const match = analyzeMatch({
      time: (j.time?.data ?? []) as number[],
      distance: j.distance?.data as number[] | undefined,
      velocity: j.velocity_smooth?.data as number[] | undefined,
      hr: j.heartrate?.data as number[] | undefined,
      moving: j.moving?.data as boolean[] | undefined,
    }, fcMax);
    const out = NextResponse.json({ match });
    if (changed) await writeTokens(out, tokens);
    return out;
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
