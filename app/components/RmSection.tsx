"use client";

import { useState } from "react";
import { formatShort } from "@/lib/dates";
import { trendPerWeek } from "@/lib/progress";
import { theoreticalRMs } from "@/lib/rm";
import type { AppData, MaxKey } from "@/lib/types";
import { LiftChart } from "./Charts";

const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const HUE: Record<MaxKey, string> = { s2oh: "#9b51e0", squat: "#2f80ed", deadlift: "#e5533d" };

/**
 * Max théoriques des trois lifts ATHX, recalculés après chaque séance à partir de toutes les séries notées.
 * Un tap : la progression (courbe du max théorique), la table des RM, et pour le S2OH le détail par mouvement.
 */
export default function RmSection({ data, today }: { data: AppData; today: string }) {
  const rows = theoreticalRMs(data, today);
  const [open, setOpen] = useState<MaxKey | null>(null);
  if (!rows.length) {
    return (
      <div className="card">
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>Note tes charges en séance : tes max théoriques apparaîtront ici après ta première séance.</p>
      </div>
    );
  }
  const r = rows.find((x) => x.id === open);
  return (
    <>
      <div className="rm-grid three">
        {rows.map((x) => {
          const d = x.prev !== undefined ? Math.round((x.est.value - x.prev) * 2) / 2 : undefined;
          const on = open === x.id;
          return (
            <button key={x.id} type="button" className={`rm-tile ${on ? "on" : ""}`} aria-expanded={on}
              style={{ ["--lift" as string]: HUE[x.id] }} onClick={() => setOpen(on ? null : x.id)}>
              <span className="rm-name">{x.short}</span>
              <span className="rm-val">{fr(x.est.value)}<small>kg</small></span>
              <span className={`rm-delta ${d === undefined ? "new" : d > 0 ? "up" : d < 0 ? "down" : ""}`}>
                {d === undefined ? "1re mesure" : d === 0 ? "stable" : `${d > 0 ? "▲ +" : "▼ −"}${fr(Math.abs(d))}`}
              </span>
            </button>
          );
        })}
      </div>
      {r && (() => {
        const first = r.series[0];
        const gain = first ? Math.round((r.est.value - first.value) * 2) / 2 : 0;
        const trend = trendPerWeek(r.series, today);
        const best = r.est.best?.perf;
        return (
          <div className="rm-detail" style={{ ["--lift" as string]: HUE[r.id] }}>
            <div className="between" style={{ alignItems: "flex-start" }}>
              <div style={{ minWidth: 0 }}>
                <div className="eyebrow">{r.short} · max théorique</div>
                {first && first.date < r.lastDate ? (
                  <p className="rm-prog">
                    Depuis le {formatShort(first.date)} : {fr(first.value)} → <b>{fr(r.est.value)} kg</b>{" "}
                    <span className={gain > 0 ? "p-now-c" : gain < 0 ? "p-down-c" : ""}>({gain >= 0 ? "+" : "−"}{fr(Math.abs(gain))} kg)</span>
                    {trend !== null && Math.abs(trend) >= 0.1 && <> · {trend > 0 ? "+" : "−"}{fr(Math.abs(trend))} kg/sem.</>}
                  </p>
                ) : (
                  <p className="rm-prog">Première estimation : la courbe se dessine au fil des séances.</p>
                )}
              </div>
              <div className="rm-val" style={{ marginTop: 0 }}>{fr(r.est.value)}<small>kg</small></div>
            </div>
            <div style={{ marginTop: 10 }}>
              <LiftChart points={r.series} today={today} current={r.est.value} goal={data.goals[r.id]} what="Max théorique" />
            </div>
            {r.parts && (
              <>
                <div className="eyebrow" style={{ marginTop: 14 }}>Par mouvement</div>
                <div className="rm-parts">
                  {r.parts.map((p) => (
                    <span key={p.name}>
                      <small>{p.name}</small>
                      <b>{p.est ? `${fr(p.est.value)} kg` : "–"}</b>
                      <em>{p.lastDate ? formatShort(p.lastDate) : "pas encore noté"}</em>
                    </span>
                  ))}
                </div>
              </>
            )}
            <div className="eyebrow" style={{ marginTop: 14 }}>Tes RM</div>
            <div className="rm-table">
              {r.table.map((t) => (
                <span key={t.reps} className={t.reps === 1 ? "one" : ""}><small>{t.reps}RM</small><b>{fr(t.kg)}</b></span>
              ))}
            </div>
            <p className="caption muted" style={{ margin: "10px 0 0" }}>
              {r.est.basedOn} série{r.est.basedOn > 1 ? "s" : ""} retenue{r.est.basedOn > 1 ? "s" : ""} · confiance {r.est.confidence}
              {best ? ` · la plus parlante : ${fr(best.load)} kg × ${best.reps}${best.rpe ? ` @${fr(best.rpe)}` : ""} le ${formatShort(best.date)}` : ""}
            </p>
          </div>
        );
      })()}
    </>
  );
}
