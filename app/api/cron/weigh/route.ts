import { NextResponse, type NextRequest } from "next/server";
import { getRow } from "@/lib/supabase";
import { getPrefs, savePrefs, sendAll } from "@/lib/push-server";

// Appelée chaque matin par Vercel Cron (vercel.json). Le jour de la pesée, si rien n'est noté
// depuis 5 jours, envoie la notification « Pesée de la semaine ».

function parisToday() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(get("weekday")) + 1;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, wd };
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const ua = request.headers.get("user-agent") ?? "";
  if (secret ? request.headers.get("authorization") !== `Bearer ${secret}` : !ua.includes("vercel-cron")) {
    return NextResponse.json({ error: "non autorisé" }, { status: 401 });
  }
  const { date, wd } = parisToday();
  const prefs = await getPrefs();
  if (!prefs.subs.length) return NextResponse.json({ skipped: "aucun appareil abonné" });
  if (wd !== prefs.weighDay) return NextResponse.json({ skipped: "pas le jour de pesée" });
  if (prefs.lastSent === date) return NextResponse.json({ skipped: "déjà envoyé" });
  const main = await getRow<{ profile?: { weightLog?: { date: string }[] } }>("main");
  const recent = (main?.profile?.weightLog ?? []).some((w) => (Date.parse(date) - Date.parse(w.date)) / 864e5 < 5);
  if (recent) return NextResponse.json({ skipped: "pesée déjà notée" });
  const sent = await sendAll({
    title: "⚖️ Pesée de la semaine",
    body: "Le matin, à jeun, après être passé aux toilettes. Note ton poids dans σθένος.",
    url: "/?pesee=1",
    tag: "pesee",
  });
  await savePrefs({ ...prefs, lastSent: date });
  return NextResponse.json({ sent });
}
