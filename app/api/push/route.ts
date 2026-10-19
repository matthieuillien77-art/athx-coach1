import { NextResponse, type NextRequest } from "next/server";
import type { PushSubscription } from "web-push";
import { getPrefs, savePrefs, sendAll, vapidKeys } from "@/lib/push-server";

// Réglages des notifications : clé publique, abonnement de l'appareil, jour de pesée, test.
export async function GET() {
  const keys = await vapidKeys();
  if (!keys) return NextResponse.json({ available: false });
  const p = await getPrefs();
  return NextResponse.json({ available: true, publicKey: keys.publicKey, devices: p.subs.length, weighDay: p.weighDay });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as
    | { action: "subscribe"; subscription: PushSubscription; weighDay?: number }
    | { action: "unsubscribe"; endpoint: string }
    | { action: "day"; weighDay: number }
    | { action: "test" }
    | null;
  if (!body) return NextResponse.json({ error: "requête vide" }, { status: 400 });
  const p = await getPrefs();
  if (body.action === "subscribe") {
    if (!body.subscription?.endpoint) return NextResponse.json({ error: "abonnement invalide" }, { status: 400 });
    const subs = [...p.subs.filter((s) => s.endpoint !== body.subscription.endpoint), body.subscription];
    await savePrefs({ ...p, subs, weighDay: body.weighDay ?? p.weighDay });
    return NextResponse.json({ ok: true, devices: subs.length });
  }
  if (body.action === "unsubscribe") {
    await savePrefs({ ...p, subs: p.subs.filter((s) => s.endpoint !== body.endpoint) });
    return NextResponse.json({ ok: true });
  }
  if (body.action === "day") {
    await savePrefs({ ...p, weighDay: Math.min(7, Math.max(1, Math.round(body.weighDay))) });
    return NextResponse.json({ ok: true });
  }
  if (body.action === "test") {
    const n = await sendAll({ title: "σθένος", body: "Les rappels de pesée sont activés sur cet appareil.", url: "/", tag: "test" });
    return NextResponse.json({ ok: n > 0, sent: n });
  }
  return NextResponse.json({ error: "action inconnue" }, { status: 400 });
}
