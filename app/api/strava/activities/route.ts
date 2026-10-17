import { NextResponse, type NextRequest } from "next/server";
import { freshTokens, readTokens, writeTokens } from "@/lib/strava";

interface RawActivity {
  id: number;
  name: string;
  sport_type?: string;
  type: string;
  start_date_local: string;
  distance: number;
  moving_time: number;
  elapsed_time: number;
  total_elevation_gain?: number;
  average_heartrate?: number;
  max_heartrate?: number;
}

export async function GET(request: NextRequest) {
  const stored = readTokens(request);
  if (!stored) return NextResponse.json({ error: "Strava non connecté" }, { status: 401 });

  // Par défaut : les 60 derniers jours
  const after =
    Number(request.nextUrl.searchParams.get("after")) ||
    Math.floor(Date.now() / 1000) - 60 * 86_400;

  try {
    const { tokens, changed } = await freshTokens(stored);
    const all: RawActivity[] = [];
    for (let page = 1; page <= 5; page++) {
      const res = await fetch(
        `https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=100&page=${page}`,
        { headers: { Authorization: `Bearer ${tokens.access_token}` }, cache: "no-store" },
      );
      if (!res.ok) throw new Error(`Strava ${res.status}`);
      const batch = (await res.json()) as RawActivity[];
      all.push(...batch);
      if (batch.length < 100) break;
    }
    const activities = all.map((a) => ({
      id: a.id,
      name: a.name,
      sport: a.sport_type ?? a.type,
      date: a.start_date_local.slice(0, 10),
      distanceM: Math.round(a.distance),
      movingTimeS: a.moving_time,
      elevationM: a.total_elevation_gain ? Math.round(a.total_elevation_gain) : undefined,
      avgHr: a.average_heartrate ? Math.round(a.average_heartrate) : undefined,
      maxHr: a.max_heartrate ? Math.round(a.max_heartrate) : undefined,
    }));
    const res = NextResponse.json({ activities });
    if (changed) writeTokens(res, tokens);
    return res;
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
