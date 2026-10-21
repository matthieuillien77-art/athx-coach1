"use client";

import Link from "next/link";
import { aerobicEfficiency, fmtPace, fmtTime, hrZonesBpm, runPaces, runSummary, runWeeks } from "@/lib/run-profile";
import { update } from "@/lib/store";
import type { AppData } from "@/lib/types";
import { bestEfforts, fmtDuration, fmtPaceKm, racePredictions, RACE_DISTANCES } from "@/lib/run-records";
import { formatShort } from "@/lib/dates";
import { EfficiencyChart, KmChart } from "./Charts";

export default function RunCardio({ data, today }: { data: AppData; today: string }) {
  const sum = runSummary(data, today);
  const paces = runPaces(data, today);
  const z = hrZonesBpm(data);
  const eff = aerobicEfficiency(data, today);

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

  const effTrend = eff.length >= 2 ? eff[eff.length - 1].value - eff[0].value : 0;

  const best = bestEfforts(data);
  const pred = racePredictions(data, today);
  const km = (d: number) => `${d / 1000} km`;

  return (
    <div className="stack">
      <div className="card">
        <div className="between"><span className="item-name">Tes records</span><span className="chip-state past">Passé</span></div>
        <div className="race-grid race-past" style={{ marginTop: 8 }}>
          {RACE_DISTANCES.map((D) => {
            const b = best.find((x) => x.distance === D);
            return (
              <div key={D} className="race">
                <span className="eyebrow">{km(D)}</span>
                <span className="num race-time">{b ? fmtDuration(b.timeS) : "–"}</span>
                <span className="caption faint">{b ? `${fmtPaceKm(b.timeS, D)} · ${formatShort(b.session.date)}${b.trail ? " · trail" : ""}` : "pas encore couru"}</span>
              </div>
            );
          })}
        </div>
      </div>

      {pred && (
        <div className="card">
          <div className="between"><span className="item-name">Tes perfs théoriques</span><span className="chip-state now">Forme actuelle</span></div>
          <p className="caption faint" style={{ margin: "4px 0 8px" }}>
            Calculées sur tes {pred.basedOn} course{pred.basedOn > 1 ? "s" : ""} des 90 derniers jours (formule de Riegel). Elles bougent avec tes séances.
          </p>
          <div className="race-grid race-now">
            {pred.preds.map((p) => (
              <div key={p.distance} className="race">
                <span className="eyebrow">{km(p.distance)}</span>
                <span className="num race-time">{fmtDuration(p.timeS)}</span>
                <span className="caption faint">{fmtPaceKm(p.timeS, p.distance)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid3">
        <div className="count"><div className="eyebrow">Km / sem.</div><div className="value" style={{ marginTop: 6 }}>{sum.km4.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}</div><div className="faint" style={{ fontSize: 12 }}>4 dernières sem.</div></div>
        <div className="count"><div className="eyebrow">Plus longue</div><div className="value" style={{ marginTop: 6 }}>{sum.longest4Km.toLocaleString("fr-FR")}</div><div className="faint" style={{ fontSize: 12 }}>km, 4 sem.</div></div>
        <div className="count"><div className="eyebrow">Total</div><div className="value" style={{ marginTop: 6 }}>{sum.total}</div><div className="faint" style={{ fontSize: 12 }}>{sum.totalKm.toLocaleString("fr-FR")} km</div></div>
      </div>

      <div className="card">
        <div className="between">
          <span className="item-name">Tes allures cibles</span>
          {paces && <span className="num" style={{ fontSize: 22, color: "var(--endurance)" }}>3 km ≈ {fmtTime(paces.t3k)}</span>}
        </div>
        {paces ? (
          <>
            <p className="faint" style={{ fontSize: 12, margin: "4px 0 10px" }}>Calculées d'après {paces.source}. Elles s'affichent dans tes séances.</p>
            {[
              { l: "Footing / zone 2", v: `${fmtPace(paces.easyLo)}–${fmtPace(paces.easyHi)}`, c: "var(--endurance)" },
              { l: "Seuil", v: fmtPace(paces.seuil), c: "var(--mixte)" },
              { l: "Allure 3 km (compétition)", v: fmtPace(paces.p3k), c: "var(--accent)" },
              { l: "VO2max (3 min)", v: fmtPace(paces.vo2), c: "var(--test)" },
            ].map((r) => (
              <div key={r.l} className="item" style={{ padding: "8px 0", alignItems: "center" }}>
                <span className="row" style={{ gap: 8 }}><span className="kind-dot" style={{ background: r.c }} />{r.l}</span>
                <span className="num" style={{ fontSize: 22 }}>{r.v}<small className="muted" style={{ fontSize: 12 }}> /km</small></span>
              </div>
            ))}
          </>
        ) : (
          <p className="muted" style={{ fontSize: 14, margin: "6px 0 0" }}>
            Pas de course de 2,5 km ou plus ces 4 derniers mois : fais le test 3 km pour obtenir tes allures.
          </p>
        )}
      </div>

      <div className="card">
        <div className="between">
          <span className="item-name">Tes zones cardio</span>
          <label className="row" style={{ gap: 6, fontSize: 12 }}>
            <span className="faint">FC max</span>
            <input className="input" style={{ width: 76, height: 44, fontSize: 16, padding: "0 10px" }} inputMode="numeric"
              defaultValue={data.settings.fcMax ?? ""} placeholder={String(z.max)} key={`fc-${data.settings.fcMax}`}
              aria-label="FC max (laisse vide pour la déduire de Strava)"
              onBlur={(e) => {
                const n = Number(e.target.value);
                update((d) => ({ ...d, settings: { ...d.settings, fcMax: n >= 140 && n <= 230 ? n : undefined } }));
              }} />
          </label>
        </div>
        {[
          { l: "Z2 endurance", v: z.z2, c: "var(--force)" },
          { l: "Z3 tempo", v: z.z3, c: "var(--mobilite)" },
          { l: "Z4 seuil", v: z.z4, c: "var(--endurance)" },
          { l: "Z5 max", v: z.z5, c: "var(--test)" },
        ].map((r) => (
          <div key={r.l} className="item" style={{ padding: "8px 0", alignItems: "center" }}>
            <span className="row" style={{ gap: 8 }}><span className="kind-dot" style={{ background: r.c }} />{r.l}</span>
            <span className="num" style={{ fontSize: 22 }}>{r.v[0]}–{r.v[1]}<small className="muted" style={{ fontSize: 12 }}> bpm</small></span>
          </div>
        ))}
      </div>


      {eff.length >= 2 && (
        <div className="card">
          <div className="item-name">Efficacité cardio</div>
          <p className="faint" style={{ fontSize: 12, margin: "2px 0 8px" }}>
            Mètres parcourus par battement de cœur sur tes sorties faciles.
            {effTrend > 0.02 ? " Ça monte : tu cours plus vite pour le même cardio." : effTrend < -0.02 ? " En baisse : fatigue ou manque de zone 2 ?" : " Stable sur la période."}
          </p>
          <EfficiencyChart points={eff} />
        </div>
      )}
    </div>
  );
}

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
