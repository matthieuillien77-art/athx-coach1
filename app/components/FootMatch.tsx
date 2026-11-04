"use client";

import { useEffect, useState } from "react";
import { fcMax } from "@/lib/run-profile";
import { update } from "@/lib/store";
import type { AppData, SessionLog } from "@/lib/types";

const fr = (n: number, d = 1) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });
const ZC = ["var(--k-repos)", "var(--k-endurance)", "var(--k-mobilite)", "var(--k-mixte)", "var(--k-force)"];

/** Le match de foot de ce jour, lu sur Strava : distance, temps actif, FC, pointe, sprints, mi-temps. */
export default function FootMatch({ data, activity, compact }: { data: AppData; activity: SessionLog; compact?: boolean }) {
  const st = activity.strava!;
  const m = st.match;
  const [state, setState] = useState<"idle" | "busy" | "err">("idle");

  // analyse détaillée récupérée une fois sur Strava, puis gardée avec l'activité
  useEffect(() => {
    if (m || state !== "idle") return;
    setState("busy");
    fetch(`/api/strava/match?id=${st.id}&fcmax=${fcMax(data)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j: { match: SessionLog["strava"] extends infer S ? S extends { match?: infer M } ? M : never : never }) => {
        if (!j.match) { setState("err"); return; }
        update((d) => ({ ...d, sessions: d.sessions.map((s) => (s.strava?.id === st.id ? { ...s, strava: { ...s.strava!, match: j.match } } : s)) }));
        setState("idle");
      })
      .catch(() => setState("err"));
  }, [m, st.id, state, data]);

  const km = m?.km ?? st.distanceM / 1000;
  const active = m?.activeMin ?? Math.round(st.movingTimeS / 60);
  const top = m?.topKmh ?? (st.maxSpeed ? Math.round(st.maxSpeed * 36) / 10 : undefined);
  const avgHr = m?.avgHr ?? st.avgHr;
  const maxHr = m?.maxHr ?? st.maxHr;

  if (compact) {
    return (
      <div className="match-mini">
        <span><b>{fr(km)}</b> km</span>
        <span><b>{active}</b> min actif</span>
        {avgHr ? <span>FC <b>{avgHr}</b></span> : null}
        {top ? <span>pointe <b>{fr(top)}</b> km/h</span> : null}
      </div>
    );
  }

  return (
    <div className="card match">
      <div className="between" style={{ gap: 8 }}>
        <span className="item-name">Ton match{st.time ? ` · ${st.time.replace(":", "h")}` : ""}</span>
        <span className="caption faint"><span className="strava-dot" style={{ display: "inline-block", marginRight: 6 }} />Strava</span>
      </div>
      <div className="race-grid race-now" style={{ marginTop: 8 }}>
        <div className="race"><span className="eyebrow">Distance</span><span className="num race-time">{fr(km)}<small> km</small></span>
          {m ? <span className="caption faint">{m.mPerMin} m/min</span> : null}</div>
        <div className="race"><span className="eyebrow">Temps actif</span><span className="num race-time">{active}<small> min</small></span>
          {m ? <span className="caption faint">sur {m.totalMin} min</span> : null}</div>
        <div className="race"><span className="eyebrow">Pointe</span><span className="num race-time">{top ? fr(top) : "–"}<small> km/h</small></span></div>
        <div className="race"><span className="eyebrow">FC moy.</span><span className="num race-time">{avgHr ?? "–"}<small> bpm</small></span>
          {avgHr ? <span className="caption faint">{Math.round((avgHr / fcMax(data)) * 100)} % FC max</span> : null}</div>
        <div className="race"><span className="eyebrow">FC max</span><span className="num race-time">{maxHr ?? "–"}<small> bpm</small></span></div>
        <div className="race"><span className="eyebrow">Sprints</span><span className="num race-time">{m ? m.sprints : "–"}</span>
          {m ? <span className="caption faint">&gt; 18 km/h</span> : null}</div>
      </div>

      {m && m.halves.length > 0 && (
        <div className="match-halves">
          {m.halves.map((h, i) => (
            <div key={i}>
              <span className="eyebrow">{m.halves.length === 2 ? `${i + 1}re mi-temps`.replace("2re", "2e") : `Période ${i + 1}`}</span>
              <b>{h.min} min</b><span className="caption faint">{fr(h.km)} km{h.avgHr ? ` · FC ${h.avgHr}` : ""}</span>
            </div>
          ))}
        </div>
      )}

      {m && (
        <>
          <div className="eyebrow" style={{ marginTop: 14 }}>Distance par allure</div>
          <div className="match-bands" aria-label="Distance par allure">
            {([["Marche", m.bands.marche, "var(--p-past)"], ["Trot 7-14", m.bands.trot, "var(--k-endurance)"], ["Course 14-18", m.bands.course, "var(--k-mixte)"], ["Sprint 18+", m.bands.sprint, "var(--k-force)"]] as const).map(([l, v, c]) => (
              <div key={l} style={{ flex: Math.max(v, 0.05), background: c }} title={`${l} : ${fr(v)} km`} />
            ))}
          </div>
          <div className="match-legend">
            <span>Marche {fr(m.bands.marche)} km</span><span>Trot {fr(m.bands.trot)}</span><span>Course {fr(m.bands.course)}</span><span>Sprint {fr(m.bands.sprint)}</span>
          </div>
          {m.zones && (
            <>
              <div className="eyebrow" style={{ marginTop: 14 }}>Temps par zone cardio</div>
              <div className="match-bands">
                {m.zones.map((z, i) => <div key={i} style={{ flex: Math.max(z, 0.5), background: ZC[i] }} title={`Z${i + 1} : ${z} %`} />)}
              </div>
              <div className="match-legend">{m.zones.map((z, i) => <span key={i}>Z{i + 1} {z} %</span>)}</div>
            </>
          )}
        </>
      )}
      {!m && state === "busy" && <p className="caption faint" style={{ margin: "10px 0 0" }}>Analyse du match sur Strava…</p>}
      {!m && state === "err" && <p className="caption faint" style={{ margin: "10px 0 0" }}>Détail seconde par seconde indisponible (Strava non connecté ?) : chiffres du résumé Strava.</p>}
    </div>
  );
}
