"use client";

import { useState } from "react";
import { formatShort } from "@/lib/dates";
import { footStats } from "@/lib/foot";
import type { AppData } from "@/lib/types";
import FootMatch from "./FootMatch";

const fr = (n: number, d = 1) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });

/** Tes matchs de foot (Strava) : le dernier comparé à ta moyenne, et la charge match après match. */
export default function FootStats({ data, today }: { data: AppData; today: string }) {
  const f = footStats(data, today);
  const [open, setOpen] = useState(false);
  if (!f) {
    return (
      <div className="card"><p className="muted" style={{ margin: 0, fontSize: 14 }}>
        Aucun match importé. Enregistre ton foot du lundi sur Strava : l&apos;app le récupère et le rattache tout seul.
      </p></div>
    );
  }
  const ratio = f.lastLoad / (f.avgLoad || 1);
  const H = 90, W = 340, bw = W / f.loads.length;
  const top = Math.max(...f.loads.map((l) => l.load), f.avgLoad) * 1.1;
  const y = (v: number) => H - (v / top) * (H - 14);
  return (
    <div className="stack">
      <button type="button" className="card foot-last" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <div className="between">
          <span className="item-name">Dernier match · {formatShort(f.last.date)}</span>
          <span className="lift-more">{open ? "Masquer" : "Détails"} <span aria-hidden>{open ? "▴" : "▾"}</span></span>
        </div>
        <FootMatch data={data} activity={f.last} compact />
      </button>
      {open && <>
      <FootMatch data={data} activity={f.last} />
      <div className={`notice ${ratio >= 1.3 ? "err" : "ok"}`}>
        <b>Charge {f.lastLoad}</b> (moyenne {f.avgLoad}) ·{" "}
        {ratio >= 1.3
          ? `match ${Math.round((ratio - 1) * 100)} % plus dur que d'habitude : la force bas du corps du lendemain est allégée d'une série.`
          : ratio >= 0.85 ? "dans ta moyenne : le programme du lendemain reste tel quel." : "plus léger que d'habitude."}
      </div>

      <div className="card">
        <div className="between"><span className="item-name">Charge match après match</span><span className="chip-state past">{f.games.length} matchs</span></div>
        <svg className="chart" viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label="Charge des 10 derniers matchs" style={{ marginTop: 10 }}>
          <line x1={0} x2={W} y1={y(f.avgLoad)} y2={y(f.avgLoad)} className="goal" />
          <text x={2} y={y(f.avgLoad) - 5} textAnchor="start" className="goal-txt">moyenne {f.avgLoad}</text>
          {f.loads.map((l, i) => (
            <g key={l.date}>
              <rect className={`bar ${i === f.loads.length - 1 ? "now" : ""}`} x={i * bw + 4} y={y(l.load)} width={bw - 8} height={H - y(l.load)} rx={3}>
                <title>{`${formatShort(l.date)} : charge ${l.load}`}</title>
              </rect>
              {(i === 0 || i === f.loads.length - 1) && <text x={i * bw + bw / 2} y={H + 14} textAnchor="middle">{formatShort(l.date)}</text>}
            </g>
          ))}
        </svg>
      </div>

      <div className="grid3">
        <div className="count"><div className="eyebrow">Durée moy.</div><div className="value" style={{ marginTop: 6 }}>{f.avgMin}</div><div className="faint" style={{ fontSize: 12 }}>min</div></div>
        <div className="count"><div className="eyebrow">Intensité</div><div className="value" style={{ marginTop: 6 }}>{f.avgHrPct ?? "–"}</div><div className="faint" style={{ fontSize: 12 }}>% FC max moy.</div></div>
        <div className="count"><div className="eyebrow">Pointe max</div><div className="value" style={{ marginTop: 6 }}>{f.topSpeedKmh ? fr(f.topSpeedKmh) : "–"}</div><div className="faint" style={{ fontSize: 12 }}>km/h</div></div>
      </div>
      </>}
    </div>
  );
}
