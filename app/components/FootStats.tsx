import { formatShort } from "@/lib/dates";
import { footStats } from "@/lib/foot";
import { fcMax } from "@/lib/run-profile";
import type { AppData } from "@/lib/types";

const fr = (n: number, d = 1) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });

/** Tes matchs de foot (Strava) : le dernier comparé à ta moyenne, et la charge match après match. */
export default function FootStats({ data, today }: { data: AppData; today: string }) {
  const f = footStats(data, today);
  if (!f) {
    return (
      <div className="card"><p className="muted" style={{ margin: 0, fontSize: 14 }}>
        Aucun match importé. Enregistre ton foot du lundi sur Strava : l&apos;app le récupère et le rattache tout seul.
      </p></div>
    );
  }
  const st = f.last.strava!;
  const ratio = f.lastLoad / (f.avgLoad || 1);
  const H = 90, W = 340, bw = W / f.loads.length;
  const top = Math.max(...f.loads.map((l) => l.load), f.avgLoad) * 1.1;
  const y = (v: number) => H - (v / top) * (H - 14);
  return (
    <div className="stack">
      <div className="card">
        <div className="between" style={{ gap: 8 }}>
          <span className="item-name">Dernier match · {formatShort(f.last.date)}</span>
          <span className={`chip-state ${ratio >= 1.3 ? "down" : ratio >= 0.85 ? "now" : "past"}`}>
            {ratio >= 1.3 ? "Très intense" : ratio >= 0.85 ? "Dans ta moyenne" : "Plus léger"}
          </span>
        </div>
        <div className="race-grid race-now" style={{ marginTop: 8 }}>
          <div className="race"><span className="eyebrow">Durée</span><span className="num race-time">{Math.round(st.movingTimeS / 60)}<small style={{ fontSize: 14 }}> min</small></span></div>
          <div className="race"><span className="eyebrow">Distance</span><span className="num race-time">{st.distanceM >= 2000 ? fr(st.distanceM / 1000) : "–"}<small style={{ fontSize: 14 }}> km</small></span></div>
          <div className="race"><span className="eyebrow">Charge</span><span className="num race-time">{f.lastLoad}</span><span className="caption faint">moy. {f.avgLoad}</span></div>
          <div className="race"><span className="eyebrow">FC moy.</span><span className="num race-time">{st.avgHr ?? "–"}</span><span className="caption faint">{st.avgHr ? `${Math.round((st.avgHr / fcMax(data)) * 100)} % FC max` : ""}</span></div>
          <div className="race"><span className="eyebrow">FC max</span><span className="num race-time">{st.maxHr ?? "–"}</span></div>
          <div className="race"><span className="eyebrow">Pointe</span><span className="num race-time">{f.lastTopKmh ? fr(f.lastTopKmh) : "–"}<small style={{ fontSize: 14 }}> km/h</small></span></div>
        </div>
        <p className="caption muted" style={{ margin: "10px 0 0" }}>
          {ratio >= 1.3
            ? `Match ${Math.round((ratio - 1) * 100)} % plus dur que ta moyenne : la séance de force bas du corps du lendemain est allégée d'une série.`
            : "Charge habituelle : le programme du lendemain reste tel quel."}
        </p>
      </div>

      <div className="card">
        <div className="between"><span className="item-name">Charge match après match</span><span className="chip-state past">{f.games.length} matchs</span></div>
        <svg className="chart" viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label="Charge des 10 derniers matchs" style={{ marginTop: 10 }}>
          <line x1={0} x2={W} y1={y(f.avgLoad)} y2={y(f.avgLoad)} className="goal" />
          <text x={W} y={y(f.avgLoad) - 4} textAnchor="end" className="goal-txt">moyenne {f.avgLoad}</text>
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
    </div>
  );
}
