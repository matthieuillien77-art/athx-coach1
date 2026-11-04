"use client";

import { Fragment, useState } from "react";
import { formatShort } from "@/lib/dates";
import { theoreticalRMs } from "@/lib/rm";
import type { AppData, MaxKey } from "@/lib/types";

const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const HUE: Record<MaxKey, string> = { s2oh: "#9b51e0", squat: "#2f80ed", deadlift: "#e5533d" };

/**
 * RM théoriques : 1RM estimé de chaque mouvement à charge, recalculé après chaque séance
 * à partir de toutes les séries notées. Un tap : la table des RM et ce sur quoi c'est calculé.
 */
export default function RmSection({ data, today }: { data: AppData; today: string }) {
  const rows = theoreticalRMs(data, today);
  const [open, setOpen] = useState<string | null>(null);
  if (!rows.length) {
    return (
      <div className="card">
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>Note tes charges en séance : tes RM théoriques apparaîtront ici après ta première séance.</p>
      </div>
    );
  }
  return (
    <div className="rm-grid">
      {rows.map((r) => {
        const d = r.prev !== undefined ? Math.round((r.est.value - r.prev) * 2) / 2 : undefined;
        const on = open === r.id;
        const best = r.est.best?.perf;
        return (
          <Fragment key={r.id}>
            <button type="button" className={`rm-tile ${on ? "on" : ""}`} aria-expanded={on}
              style={{ ["--lift" as string]: r.athx ? HUE[r.athx] : "var(--ocean)" }} onClick={() => setOpen(on ? null : r.id)}>
              <span className="rm-name">{r.name}</span>
              <span className="rm-val">{fr(r.est.value)}<small>kg</small></span>
              <span className={`rm-delta ${d === undefined ? "new" : d > 0 ? "up" : d < 0 ? "down" : ""}`}>
                {d === undefined ? "1re mesure" : d === 0 ? "stable" : `${d > 0 ? "▲ +" : "▼ −"}${fr(Math.abs(d))} kg`}
              </span>
              <span className="rm-date">séance du {formatShort(r.lastDate)}</span>
            </button>
            {on && (
              <div className="rm-detail" style={{ ["--lift" as string]: r.athx ? HUE[r.athx] : "var(--ocean)" }}>
                <div className="rm-table">
                  {r.table.map((t) => (
                    <span key={t.reps} className={t.reps === 1 ? "one" : ""}><small>{t.reps}RM</small><b>{fr(t.kg)}</b></span>
                  ))}
                </div>
                <p className="caption muted" style={{ margin: "10px 0 0" }}>
                  Fourchette {fr(r.est.low)}–{fr(r.est.high)} kg · confiance {r.est.confidence} · {r.est.basedOn} série{r.est.basedOn > 1 ? "s" : ""} retenue{r.est.basedOn > 1 ? "s" : ""}
                  {best ? ` · la plus parlante : ${fr(best.load)} kg × ${best.reps}${best.rpe ? ` @${fr(best.rpe)}` : ""} le ${formatShort(best.date)}` : "."}
                </p>
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
