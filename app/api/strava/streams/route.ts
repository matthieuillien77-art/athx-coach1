import { NextResponse, type NextRequest } from "next/server";
import { freshTokens, readTokens, writeTokens } from "@/lib/strava";

// Fréquence cardiaque seconde par seconde d'une activité, réduite à un point toutes les 5 s.

export async function GET(request: NextRequest) {
  const stored = await readTokens(request);
  if (!stored) return NextResponse.json({ error: "Strava non connecté" }, { status: 401 });
  const id = request.nextUrl.searchParams.get("id");
  if (!id || !/^\d+$/.test(id)) return NextResponse.json({ error: "id invalide" }, { status: 400 });

  try {
    const { tokens, changed } = await freshTokens(stored);
    const res = await fetch(
      `https://www.strava.com/api/v3/activities/${id}/streams?keys=time,heartrate&key_by_type=true`,
      { headers: { Authorization: `Bearer ${tokens.access_token}` }, cache: "no-store" },
    );
    if (res.status === 404) return NextResponse.json({ t: [], hr: [] });
    if (!res.ok) throw new Error(`Strava ${res.status}`);
    const j = (await res.json()) as { time?: { data: number[] }; heartrate?: { data: number[] } };
    const time = j.time?.data ?? [];
    const hr = j.heartrate?.data ?? [];
    const t: number[] = [];
    const h: number[] = [];
    let next = 0;
    for (let i = 0; i < Math.min(time.length, hr.length); i++) {
      if (time[i] >= next) {
        t.push(time[i]);
        h.push(hr[i]);
        next = time[i] + 5;
      }
    }
    const out = NextResponse.json({ t, hr: h });
    if (changed) await writeTokens(out, tokens);
    return out;
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
