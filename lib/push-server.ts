// Notifications push (Web Push) : clés VAPID créées une fois et gardées dans Supabase,
// abonnements des appareils (iPhone en app installée, ordinateur) au même endroit.

import webpush, { type PushSubscription } from "web-push";
import { getRow, putRow } from "./supabase";

type Keys = { publicKey: string; privateKey: string };
export type PushPrefs = { subs: PushSubscription[]; weighDay: number; lastSent?: string };

export async function vapidKeys(): Promise<Keys | null> {
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  }
  const saved = await getRow<Keys>("vapid");
  if (saved?.publicKey) return saved;
  if (!process.env.SUPABASE_URL) return null;
  const k = webpush.generateVAPIDKeys();
  await putRow("vapid", k);
  return (await getRow<Keys>("vapid")) ?? null;
}

export async function getPrefs(): Promise<PushPrefs> {
  return (await getRow<PushPrefs>("push")) ?? { subs: [], weighDay: 1 };
}

export const savePrefs = (p: PushPrefs) => putRow("push", p);

/** Envoie à tous les appareils abonnés ; retire ceux qui ont expiré. */
export async function sendAll(payload: { title: string; body: string; url?: string; tag?: string }): Promise<number> {
  const keys = await vapidKeys();
  if (!keys) return 0;
  webpush.setVapidDetails("mailto:noreply@sthenos.app", keys.publicKey, keys.privateKey);
  const prefs = await getPrefs();
  const alive: PushSubscription[] = [];
  let sent = 0;
  for (const sub of prefs.subs) {
    try {
      await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 12 * 3600 });
      alive.push(sub);
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code !== 404 && code !== 410) alive.push(sub);
    }
  }
  if (alive.length !== prefs.subs.length) await savePrefs({ ...prefs, subs: alive });
  return sent;
}
