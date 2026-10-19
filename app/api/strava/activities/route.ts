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
  average_speed?: number;
  max_speed?: number;
  suffer_score?: number;
}

export async function GET(request: NextRequest) {
  const stored = await readTokens(request);
  if (!stored) return NextResponse.json({ error: "Strava non connecté" }, { status: 401 });

  // ?after=<epoch> (0 = tout l'historique ; par défaut les 60 derniers jours)
  // ?page=<n> : une seule page de 200 (l'app enchaîne les pages pour l'historique complet)
  const sp = request.nextUrl.searchParams;
  const after = sp.has("after") ? Number(sp.get("after")) || 0 : Math.floor(Date.now() / 1000) - 60 * 86_400;
  const onePage = sp.has("page") ? Math.max(1, Number(sp.get("page")) || 1) : null;
  const perPage = onePage ? 200 : 100;

  try {
    const { tokens, changed } = await freshTokens(stored);
    const all: RawActivity[] = [];
    const pages = onePage ? [onePage] : [1, 2, 3, 4, 5];
    let more = false;
    for (const page of pages) {
      const res = await fetch(
        `https://www.strava.com/api/v3/athlete/activities?after=${after}&per_page=${perPage}&page=${page}`,
        { headers: { Authorization: `Bearer ${tokens.access_token}` }, cache: "no-store" },
      );
      if (res.status === 429) {
        return NextResponse.json({ error: "Limite Strava atteinte, réessaie dans 15 minutes." }, { status: 429 });
      }
      if (!res.ok) throw new Error(`Strava ${res.status}`);
      const batch = (await res.json()) as RawActivity[];
      all.push(...batch);
      more = batch.length === perPage;
      if (!more) break;
    }
    const activities = all.map((a) => ({
      id: a.id,
      name: a.name,
      sport: a.sport_type ?? a.type,
      date: a.start_date_local.slice(0, 10),
      time: a.start_date_local.slice(11, 16),
      distanceM: Math.round(a.distance),
      movingTimeS: a.moving_time,
      elevationM: a.total_elevation_gain ? Math.round(a.total_elevation_gain) : undefined,
      avgHr: a.average_heartrate ? Math.round(a.average_heartrate) : undefined,
      maxHr: a.max_heartrate ? Math.round(a.max_heartrate) : undefined,
      avgSpeed: a.average_speed ? Math.round(a.average_speed * 1000) / 1000 : undefined,
      maxSpeed: a.max_speed ? Math.round(a.max_speed * 100) / 100 : undefined,
      effort: a.suffer_score ? Math.round(a.suffer_score) : undefined,
    }));
    const res = NextResponse.json({ activities, more });
    if (changed) await writeTokens(res, tokens);
    return res;
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
