import { NextResponse, type NextRequest } from "next/server";
import { freshTokens, readTokens, writeTokens } from "@/lib/strava";

// Crée une activité manuelle sur Strava (nécessite l'autorisation activity:write).
export async function POST(request: NextRequest) {
  const stored = await readTokens(request);
  if (!stored) return NextResponse.json({ error: "not-connected" }, { status: 401 });

  const b = (await request.json().catch(() => null)) as null | {
    name?: string; sport?: string; start?: string; durationS?: number; distanceM?: number; description?: string; trainer?: boolean;
  };
  if (!b?.name?.trim() || !b.sport || !b.start || !b.durationS || b.durationS <= 0) {
    return NextResponse.json({ error: "Nom, sport, date et durée sont obligatoires." }, { status: 400 });
  }

  try {
    const { tokens, changed } = await freshTokens(stored);
    const form = new URLSearchParams({
      name: b.name.trim().slice(0, 200),
      sport_type: b.sport,
      type: b.sport,
      start_date_local: b.start,
      elapsed_time: String(Math.round(b.durationS)),
    });
    if (b.distanceM && b.distanceM > 0) form.set("distance", String(Math.round(b.distanceM)));
    if (b.description?.trim()) form.set("description", b.description.trim().slice(0, 5000));
    if (b.trainer) form.set("trainer", "1");

    const res = await fetch("https://www.strava.com/api/v3/activities", {
      method: "POST",
      headers: { Authorization: `Bearer ${tokens.access_token}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
    });
    const text = await res.text();
    let out: NextResponse;
    if (res.ok) {
      const a = JSON.parse(text) as { id: number };
      out = NextResponse.json({ id: a.id });
    } else if (res.status === 401 || res.status === 403 || /activity:write|Authorization Error/i.test(text)) {
      out = NextResponse.json({ error: "scope" }, { status: 403 });
    } else if (res.status === 429) {
      out = NextResponse.json({ error: "Limite Strava atteinte, réessaie dans 15 minutes." }, { status: 429 });
    } else {
      out = NextResponse.json({ error: `Strava ${res.status}` }, { status: 502 });
    }
    if (changed) await writeTokens(out, tokens);
    return out;
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
