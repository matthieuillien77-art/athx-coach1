"use client";

import Link from "next/link";
import { useState } from "react";
import { fmtPace, fmtTime, hrZonesBpm, runPaces, runSummary, runWeeks } from "@/lib/run-profile";
import { update } from "@/lib/store";
import type { AppData } from "@/lib/types";
import { bestEfforts, fmtDuration, fmtPaceKm, racePredictions, RACE_DISTANCES, type Prediction } from "@/lib/run-records";
import { formatShort } from "@/lib/dates";
import { KmChart } from "./Charts";

export default function RunCardio({ data, today }: { data: AppData; today: string }) {
  const [openPred, setOpenPred] = useState<number | null>(null);
  const [openRec, setOpenRec] = useState<number | null>(null);
  const [openPaces, setOpenPaces] = useState(false);
  const [openZones, setOpenZones] = useState(false);
  const sum = runSummary(data, today);
  const paces = runPaces(data, today);
  const z = hrZonesBpm(data);

  if (!sum.total) {
    return (
      <div className="card">
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          Aucune course importée pour l'instant. Connecte Strava et importe ton historique dans{" "}
          <Link href="/reglages" style={{ textDecoration: "underline" }}>Profil</Link> : l'app calculera tes allures et tes zones.
        </p>
      </div>
    );
  }

  const best = bestEfforts(data);
  const pred = racePredictions(data, today);
  const km = (d: number) => `${d / 1000} km`;
  const recOpen = openRec !== null ? best.find((x) => x.distance === openRec) : undefined;
  const zones = [
    { l: "Z2", name: "endurance", v: z.z2, c: "#2ec4b6" },
    { l: "Z3", name: "tempo", v: z.z3, c: "#f2c94c" },
    { l: "Z4", name: "seuil", v: z.z4, c: "#f2994a" },
    { l: "Z5", name: "max", v: z.z5, c: "#e5533d" },
  ];

  return (
    <div className="stack">
      {/* records : des médailles, le détail au tap */}
      <div className="card">
        <div className="between"><span className="item-name">🏅 Tes records</span><span className="caption faint">touche une médaille</span></div>
        <div className="medal-grid" style={{ marginTop: 10 }}>
          {RACE_DISTANCES.map((D, i) => {
            const b = best.find((x) => x.distance === D);
            return (
              <button key={D} type="button" disabled={!b} className={`medal ${openRec === D ? "on" : ""}`}
                style={{ ["--h" as string]: MEDAL[i % MEDAL.length] }} aria-expanded={openRec === D}
                onClick={() => setOpenRec(openRec === D ? null : D)}>
                <span className="medal-d">{km(D)}</span>
                <span className="num medal-t">{b ? fmtDuration(b.timeS) : "—"}</span>
              </button>
            );
          })}
        </div>
        {recOpen && (
          <div className="pred-detail">
            <div className="pred-row">
              <div><span className="eyebrow">Allure</span><b className="num">{fmtPaceKm(recOpen.timeS, recOpen.distance)}</b></div>
              <div><span className="eyebrow">Le</span><b className="num">{formatShort(recOpen.session.date)}</b></div>
              <div><span className="eyebrow">Terrain</span><b className="num">{recOpen.trail ? "Trail" : "Route"}</b></div>
            </div>
            <p className="caption muted" style={{ margin: "8px 0 0" }}>Pris dans « {recOpen.session.title} ».</p>
          </div>
        )}
      </div>

      {pred && (
        <div className="card">
          <div className="between"><span className="item-name">⚡ Tes perfs théoriques</span><span className="chip-state now">Forme actuelle</span></div>
          <div className="medal-grid" style={{ marginTop: 10 }}>
            {pred.preds.map((p) => {
              const b = best.find((x) => x.distance === p.distance);
              const beat = b && p.timeS < b.timeS;
              return (
                <button key={p.distance} type="button" className={`medal now ${openPred === p.distance ? "on" : ""}`}
                  aria-expanded={openPred === p.distance} onClick={() => setOpenPred(openPred === p.distance ? null : p.distance)}>
                  <span className="medal-d">{km(p.distance)}</span>
                  <span className="num medal-t">{fmtDuration(p.timeS)}</span>
                  {beat && <span className="medal-tag">🔓 record à battre</span>}
                </button>
              );
            })}
          </div>
          {(() => {
            const p = pred.preds.find((x) => x.distance === openPred);
            return p ? <PredDetail p={p} best={best.find((x) => x.distance === p.distance)} /> : null;
          })()}
        </div>
      )}

      {/* allures : la barre de couleurs, le détail au tap */}
      <button type="button" className="card fold-card" aria-expanded={openPaces} onClick={() => setOpenPaces((v) => !v)}>
        <div className="between">
          <span className="item-name">🎯 Tes allures cibles</span>
          <span className="lift-more">{paces ? `3 km ≈ ${fmtTime(paces.t3k)}` : ""} <span aria-hidden>{openPaces ? "▴" : "▾"}</span></span>
        </div>
        {paces ? (
          <div className="pace-strip">
            {[
              { l: "Z2", v: `${fmtPace(paces.easyLo)}`, c: "#2ec4b6" },
              { l: "Seuil", v: fmtPace(paces.seuil), c: "#f2c94c" },
              { l: "3 km", v: fmtPace(paces.p3k), c: "#f2994a" },
              { l: "VO2", v: fmtPace(paces.vo2), c: "#e5533d" },
            ].map((r) => <span key={r.l} style={{ ["--c" as string]: r.c }}><small>{r.l}</small><b className="num">{r.v}</b></span>)}
          </div>
        ) : <p className="muted" style={{ fontSize: 14, margin: "6px 0 0" }}>Fais le test 3 km pour obtenir tes allures.</p>}
        {openPaces && paces && (
          <div style={{ marginTop: 10 }}>
            <p className="faint" style={{ fontSize: 12, margin: "0 0 6px" }}>Calculées d'après {paces.source}. Elles s'affichent dans tes séances.</p>
            {[
              { l: "Footing / zone 2", v: `${fmtPace(paces.easyLo)}–${fmtPace(paces.easyHi)}`, c: "#2ec4b6" },
              { l: "Seuil", v: fmtPace(paces.seuil), c: "#f2c94c" },
              { l: "Allure 3 km (compétition)", v: fmtPace(paces.p3k), c: "#f2994a" },
              { l: "VO2max (3 min)", v: fmtPace(paces.vo2), c: "#e5533d" },
            ].map((r) => (
              <div key={r.l} className="item" style={{ padding: "8px 0", alignItems: "center" }}>
                <span className="row" style={{ gap: 8 }}><span className="kind-dot" style={{ background: r.c }} />{r.l}</span>
                <span className="num" style={{ fontSize: 20 }}>{r.v}<small className="muted" style={{ fontSize: 12 }}> /km</small></span>
              </div>
            ))}
          </div>
        )}
      </button>

      {/* zones cardio : un dégradé de couleurs, le détail au tap */}
      <div className="card">
        <button type="button" className="fold-head" aria-expanded={openZones} onClick={() => setOpenZones((v) => !v)}>
          <div className="between">
            <span className="item-name">❤️ Tes zones cardio</span>
            <span className="lift-more">FC max {z.max} <span aria-hidden>{openZones ? "▴" : "▾"}</span></span>
          </div>
          <div className="zone-strip">
            {zones.map((r) => <span key={r.l} style={{ ["--c" as string]: r.c }}><b>{r.l}</b><small>{r.v[0]}+</small></span>)}
          </div>
        </button>
        {openZones && (
          <div style={{ marginTop: 10 }}>
            {zones.map((r) => (
              <div key={r.l} className="item" style={{ padding: "8px 0", alignItems: "center" }}>
                <span className="row" style={{ gap: 8 }}><span className="kind-dot" style={{ background: r.c }} />{r.l} {r.name}</span>
                <span className="num" style={{ fontSize: 20 }}>{r.v[0]}–{r.v[1]}<small className="muted" style={{ fontSize: 12 }}> bpm</small></span>
              </div>
            ))}
            <label className="row" style={{ gap: 8, fontSize: 13, marginTop: 8 }}>
              <span className="faint">Ta FC max</span>
              <input className="input" style={{ width: 84, height: 44, fontSize: 16, padding: "0 10px" }} inputMode="numeric"
                defaultValue={data.settings.fcMax ?? ""} placeholder={String(z.max)} key={`fc-${data.settings.fcMax}`}
                aria-label="FC max (laisse vide pour la déduire de Strava)"
                onBlur={(e) => {
                  const n = Number(e.target.value);
                  update((d) => ({ ...d, settings: { ...d.settings, fcMax: n >= 140 && n <= 230 ? n : undefined } }));
                }} />
            </label>
          </div>
        )}
      </div>
    </div>
  );
}

/** Une teinte par médaille. */
const MEDAL = ["#f2c94c", "#2f80ed", "#9b51e0", "#2ec4b6", "#f2994a", "#ec5fa8"];

function KmLegend({ weeks }: { weeks: ReturnType<typeof runWeeks> }) {
  const last = weeks[weeks.length - 1];
  const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString("fr-FR");
  return (
    <div className="row wrap faint" style={{ gap: 14, fontSize: 12, margin: "2px 0 8px" }}>
      <span className="row" style={{ gap: 6 }}><span className="kind-dot" style={{ background: "var(--k-endurance)" }} />Course</span>
      <span className="row" style={{ gap: 6 }}><span className="kind-dot" style={{ background: "var(--k-foot)" }} />Foot</span>
      {last && last.km + last.footKm > 0 && (
        <span>Cette semaine : <b style={{ color: "var(--text)" }}>{fmt(last.km + last.footKm)} km</b>{last.footKm ? ` dont ${fmt(last.footKm)} au foot` : ""}</span>
      )}
    </div>
  );
}

/** Km par semaine : course + foot empilés. */
export function KmCard({ data, today }: { data: AppData; today: string }) {
  const weeks = runWeeks(data, today, 12);
  return (
    <div className="card">
      <div className="item-name">Kilomètres par semaine</div>
      <KmLegend weeks={weeks} />
      <KmChart weeks={weeks} />
    </div>
  );
}

/** Détail d'une perf théorique : allure, vitesse, temps de passage, écart au record, courses de référence. */
function PredDetail({ p, best }: { p: Prediction; best?: { timeS: number; session: { date: string } } }) {
  const perKm = p.timeS / (p.distance / 1000);
  const kmh = (p.distance / 1000) / (p.timeS / 3600);
  const n = Math.floor(p.distance / 1000);
  const marks = n <= 5 ? Array.from({ length: n }, (_, i) => i + 1) : n <= 10 ? [1, 2, 3, 5, 8, 10].filter((k) => k <= n) : [5, 10, 15, 21.1, 30, 42.2].filter((k) => k <= p.distance / 1000);
  const gap = best ? p.timeS - best.timeS : null;
  return (
    <div className="pred-detail">
      <div className="pred-row">
        <div><span className="eyebrow">Allure</span><b className="num">{fmtPaceKm(p.timeS, p.distance)}</b></div>
        <div><span className="eyebrow">Vitesse</span><b className="num">{kmh.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}<small> km/h</small></b></div>
        <div><span className="eyebrow">Record</span><b className={`num ${gap !== null && gap < 0 ? "p-now-c" : ""}`}>{best ? fmtDuration(best.timeS) : "–"}</b></div>
      </div>
      {gap !== null && (
        <p className="caption muted" style={{ margin: "8px 0 0" }}>
          {gap < 0 ? `Ta forme actuelle vaut ${fmtDuration(-gap)} de mieux que ton record (${formatShort(best!.session.date)}).`
            : `À ${fmtDuration(gap)} de ton record du ${formatShort(best!.session.date)}.`}
        </p>
      )}
      {marks.length > 0 && (
        <>
          <div className="eyebrow" style={{ marginTop: 12 }}>Temps de passage</div>
          <div className="pred-splits">
            {marks.map((k) => <span key={k}><small>{String(k).replace(".", ",")} km</small><b className="num">{fmtDuration(perKm * k)}</b></span>)}
          </div>
        </>
      )}
      <div className="eyebrow" style={{ marginTop: 12 }}>Calculé à partir de</div>
      {p.from.map((r, i) => (
        <div key={i} className="item" style={{ padding: "6px 0" }}>
          <span style={{ minWidth: 0 }}>{r.title} · {formatShort(r.date)}</span>
          <span className="faint" style={{ whiteSpace: "nowrap" }}>{(r.distanceM / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} km en {fmtDuration(r.timeS)}</span>
        </div>
      ))}
    </div>
  );
}
