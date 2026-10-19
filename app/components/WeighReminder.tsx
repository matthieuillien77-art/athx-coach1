"use client";

import { useEffect, useState } from "react";
import { update } from "@/lib/store";
import type { AppData } from "@/lib/types";
import { weighDay, WEEKDAYS } from "@/lib/weight";

function b64ToUint8(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** Rappel de pesée : jour de la semaine + notification push sur cet appareil. */
export default function WeighReminder({ data }: { data: AppData }) {
  const day = weighDay(data);
  const [server, setServer] = useState<{ available: boolean; publicKey?: string; devices?: number } | null>(null);
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [env, setEnv] = useState<{ supported: boolean; standalone: boolean; ios: boolean } | null>(null);

  useEffect(() => {
    const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    setEnv({
      supported,
      standalone: window.matchMedia("(display-mode: standalone)").matches || !!(navigator as Navigator & { standalone?: boolean }).standalone,
      ios: /iPhone|iPad/.test(navigator.userAgent),
    });
    fetch("/api/push", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { available: false })).then(setServer).catch(() => setServer({ available: false }));
    if (!supported) return;
    navigator.serviceWorker.ready.then((reg) => reg.pushManager.getSubscription()).then((s) => setOn(!!s)).catch(() => {});
  }, []);
  const supported = !!env?.supported, standalone = !!env?.standalone, ios = !!env?.ios;

  async function setDay(d: number) {
    update((x) => ({ ...x, settings: { ...x.settings, weighDay: d } }));
    await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "day", weighDay: d }) }).catch(() => {});
  }

  async function enable() {
    setBusy(true); setMsg(null);
    try {
      if (!server?.publicKey) throw new Error("Notifications indisponibles sur le serveur (Supabase requis).");
      const perm = await Notification.requestPermission();
      if (perm !== "granted") throw new Error("Notifications refusées. Autorise-les dans Réglages iPhone › Notifications › σθένος.");
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(server.publicKey) });
      const r = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "subscribe", subscription: sub.toJSON(), weighDay: day }) });
      if (!r.ok) throw new Error("Enregistrement de l'abonnement impossible.");
      setOn(true);
      await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "test" }) });
      setMsg({ text: "Activé : une notification de test vient de partir." });
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Erreur", err: true });
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "unsubscribe", endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setOn(false); setMsg({ text: "Rappels désactivés sur cet appareil." });
    } finally { setBusy(false); }
  }

  return (
    <div className="card stack">
      <div className="field">
        <span>Jour de la pesée</span>
        <div className="chips">
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <button key={d} type="button" className={`chip ${day === d ? "on" : ""}`} onClick={() => void setDay(d)}>
              <b>{WEEKDAYS[d].slice(0, 3)}</b>
            </button>
          ))}
        </div>
      </div>
      {on ? (
        <div className="status-line ok"><span className="status-dot" aria-hidden />Rappel actif · chaque {WEEKDAYS[day]} vers 8 h</div>
      ) : !env ? null : supported && (!ios || standalone) ? (
        <button className="btn primary block" onClick={enable} disabled={busy || server === null}>{busy ? "Activation…" : "Activer le rappel de pesée"}</button>
      ) : (
        <div className="notice warn">
          {ios && !standalone
            ? "Sur iPhone, les notifications ne marchent que depuis l'app installée : ouvre σθένος depuis l'icône de l'écran d'accueil, puis reviens ici."
            : "Ce navigateur ne gère pas les notifications. Le rappel s'affichera quand même sur l'accueil le jour de la pesée."}
        </div>
      )}
      {on && (
        <details className="more">
          <summary>Options</summary>
          <div className="grid2" style={{ marginTop: 10 }}>
            <button className="btn small" disabled={busy} onClick={() => fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "test" }) }).then(() => setMsg({ text: "Notification de test envoyée." }))}>Tester</button>
            <button className="btn small ghost" disabled={busy} onClick={disable}>Désactiver</button>
          </div>
        </details>
      )}
      {msg && <div className={`notice ${msg.err ? "err" : "ok"}`}>{msg.text}</div>}
      <p className="caption faint" style={{ margin: 0 }}>Même sans notification, une carte « Pesée de la semaine » apparaît sur l&apos;accueil ce jour-là tant que tu n&apos;as rien noté.</p>
    </div>
  );
}
