"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getData } from "@/lib/store";
import { importStrava } from "@/lib/strava-client";

const ago = (t?: number) => {
  if (!t) return "jamais";
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "à l'instant";
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  return h < 24 ? `il y a ${h} h` : `il y a ${Math.round(h / 24)} j`;
};

/** Import Strava en un tap depuis l'accueil (nouvelles activités + rattachement automatique). */
export default function StravaSyncButton() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; err?: boolean; link?: boolean } | null>(null);
  const [last, setLast] = useState<number | undefined>();
  useEffect(() => { setLast(getData().stravaLastSync); }, []);

  async function run() {
    setBusy(true); setMsg(null);
    const r = await importStrava();
    setBusy(false);
    setLast(getData().stravaLastSync);
    if (r.ok) setMsg({ text: r.added ? `${r.added} nouvelle${r.added > 1 ? "s" : ""} activité${r.added > 1 ? "s" : ""} importée${r.added > 1 ? "s" : ""}` : "Tout est déjà à jour" });
    else if (r.reason === "not-connected") setMsg({ text: "Strava n'est pas connecté.", err: true, link: true });
    else setMsg({ text: "Strava ne répond pas, réessaie dans un instant.", err: true });
    setTimeout(() => setMsg(null), 5000);
  }

  return (
    <div className="strava-sync">
      <button className="strava-btn" onClick={run} disabled={busy} aria-label="Importer les nouvelles activités Strava">
        <span className={`strava-ic ${busy ? "spin" : ""}`} aria-hidden>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4" />
          </svg>
        </span>
        <span className="strava-txt"><b>{busy ? "Import…" : "Strava"}</b><small>{msg ? msg.text : ago(last)}</small></span>
      </button>
      {msg?.link && <Link href="/reglages" className="caption" style={{ textDecoration: "underline" }}>Connecter</Link>}
    </div>
  );
}
