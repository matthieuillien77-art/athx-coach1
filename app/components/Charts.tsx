import { diffDays, formatShort } from "@/lib/dates";
import type { MaxPoint } from "@/lib/types";
import type { WeekStat } from "@/lib/progress";

const W = 340;

/** Courbe du max d'entraînement d'un lift, avec l'objectif en pointillés jusqu'à son échéance. */
export function LiftChart({
  points, today, current, goal, what = "Max d'entraînement",
}: {
  points: MaxPoint[];
  today: string;
  current?: number;
  goal?: { target: number; date: string };
  what?: string;
}) {
  const H = 150, L = 34, R = 10, T = 14, B = 22;
  const pts = [...points];
  if (current && (!pts.length || pts[pts.length - 1].date < today)) {
    pts.push({ date: today, key: points[0]?.key ?? "squat", value: current });
  }
  if (!pts.length) return null;

  const start = pts[0].date < today ? pts[0].date : today;
  const end = goal && goal.date > today ? goal.date : today;
  const span = Math.max(1, diffDays(start, end));
  const values = [...pts.map((p) => p.value), ...(goal ? [goal.target] : [])];
  const lo = Math.floor((Math.min(...values) - 5) / 5) * 5;
  const hi = Math.ceil((Math.max(...values) + 5) / 5) * 5;
  const x = (d: string) => L + (diffDays(start, d) / span) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const ticks = [lo, Math.round((lo + hi) / 2 / 5) * 5, hi];
  const last = pts[pts.length - 1];
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`${what} : ${last.value} kg${goal ? `, objectif ${goal.target} kg le ${formatShort(goal.date)}` : ""}`}>
      {ticks.map((t) => (
        <g key={t}>
          <line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
          <text x={L - 6} y={y(t) + 4} textAnchor="end">{t}</text>
        </g>
      ))}
      {goal && (
        <>
          <line className="goal" x1={L} x2={x(goal.date)} y1={y(goal.target)} y2={y(goal.target)} />
          <line className="goal" x1={x(last.date)} y1={y(last.value)} x2={x(goal.date)} y2={y(goal.target)} style={{ opacity: 0.5 }} />
          <circle className="goal-dot" cx={x(goal.date)} cy={y(goal.target)} r={5} fill="var(--surface)" stroke="var(--muted)" strokeWidth={1.5} />
          <text className="goal-txt" x={x(goal.date)} y={y(goal.target) - 9} textAnchor="end">objectif {goal.target}</text>
        </>
      )}
      <path className="series" d={path} />
      {pts.length > 1 && (
        <line className="now-seg" x1={x(pts[pts.length - 2].date)} y1={y(pts[pts.length - 2].value)} x2={x(last.date)} y2={y(last.value)} />
      )}
      {pts.map((p, i) => (
        <circle key={i} className={`dot ${i === pts.length - 1 ? "last" : ""}`} cx={x(p.date)} cy={y(p.value)} r={i === pts.length - 1 ? 6 : 3.5}>
          <title>{`${formatShort(p.date)} : ${p.value.toLocaleString("fr-FR")} kg`}</title>
        </circle>
      ))}
      <text x={L} y={H - 4}>{formatShort(start)}</text>
      <text x={W - R} y={H - 4} textAnchor="end">{formatShort(end)}</text>
    </svg>
  );
}

/** Séances par semaine (barres). */
export function WeeksChart({ weeks }: { weeks: WeekStat[] }) {
  const H = 120, L = 22, R = 4, T = 12, B = 20;
  const max = Math.max(6, ...weeks.map((w) => w.sessions));
  const bw = (W - L - R) / weeks.length;
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Séances par semaine sur 12 semaines">
      {[0, 3, 6].filter((t) => t <= max).map((t) => (
        <g key={t}>
          <line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
          <text x={L - 6} y={y(t) + 4} textAnchor="end">{t}</text>
        </g>
      ))}
      {weeks.map((w, i) => {
        const h = y(0) - y(w.sessions);
        return (
          <g key={w.monday}>
            {w.sessions > 0 && (
              <rect className={`bar ${i === weeks.length - 1 ? "now" : ""}`} x={L + i * bw + 3} y={y(w.sessions)}
                width={bw - 6} height={h} rx={3}>
                <title>{`Semaine du ${formatShort(w.monday)} : ${w.sessions} séances, ${w.minutes} min`}</title>
              </rect>
            )}
            {(i === 0 || i === weeks.length - 1 || i % 3 === 0) && (
              <text x={L + i * bw + bw / 2} y={H - 4} textAnchor="middle">{formatShort(w.monday).replace(/\.$/, "")}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Difficulté moyenne (RPE) par semaine. */
export function RpeChart({ weeks }: { weeks: WeekStat[] }) {
  const H = 110, L = 22, R = 4, T = 10, B = 20;
  const bw = (W - L - R) / weeks.length;
  const cx = (i: number) => L + i * bw + bw / 2;
  const y = (v: number) => T + (1 - (v - 4) / 6) * (H - T - B);
  const pts = weeks.map((w, i) => ({ i, v: w.avgRpe })).filter((p): p is { i: number; v: number } => p.v !== null);
  const path = pts.map((p, k) => `${k ? "L" : "M"}${cx(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ");
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Difficulté moyenne par semaine">
      <rect x={L} y={y(10)} width={W - L - R} height={y(8) - y(10)} fill="var(--danger)" opacity={0.08} />
      {[4, 6, 8, 10].map((t) => (
        <g key={t}>
          <line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
          <text x={L - 6} y={y(t) + 4} textAnchor="end">{t}</text>
        </g>
      ))}
      {pts.length > 1 && <path className="series" d={path} style={{ stroke: "var(--force)" }} />}
      {pts.map((p) => (
        <circle key={p.i} cx={cx(p.i)} cy={y(p.v)} r={4} fill="var(--force)" stroke="var(--surface)" strokeWidth={2}>
          <title>{`Semaine du ${formatShort(weeks[p.i].monday)} : RPE moyen ${p.v}`}</title>
        </circle>
      ))}
      {weeks.map((w, i) => (i === 0 || i === weeks.length - 1 || i % 3 === 0) && (
        <text key={w.monday} x={cx(i)} y={H - 4} textAnchor="middle">{formatShort(w.monday).replace(/\.$/, "")}</text>
      ))}
    </svg>
  );
}

/** Kilomètres courus par semaine. */
export function KmChart({ weeks }: { weeks: { monday: string; km: number; runs: number; footKm?: number; matches?: number }[] }) {
  const H = 120, L = 26, R = 4, T = 12, B = 20;
  const max = Math.max(10, ...weeks.map((w) => w.km + (w.footKm ?? 0)));
  const top = Math.ceil(max / 10) * 10;
  const bw = (W - L - R) / weeks.length;
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Kilomètres de course par semaine">
      {[0, top / 2, top].map((t) => (
        <g key={t}>
          <line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
          <text x={L - 6} y={y(t) + 4} textAnchor="end">{t}</text>
        </g>
      ))}
      {weeks.map((w, i) => {
        const foot = w.footKm ?? 0;
        const total = w.km + foot;
        const tip = `Semaine du ${formatShort(w.monday)} : ${(Math.round(total * 10) / 10).toLocaleString("fr-FR")} km — course ${w.km.toLocaleString("fr-FR")} km (${w.runs} sortie·s)${foot ? `, foot ${foot.toLocaleString("fr-FR")} km (${w.matches ?? 0} match·s)` : ""}`;
        return (
        <g key={w.monday}>
          {w.km > 0 && (
            <rect x={L + i * bw + 3} y={y(w.km)} width={bw - 6} height={y(0) - y(w.km)} rx={foot > 0 ? 0 : 3}
              className={`bar run ${i === weeks.length - 1 ? "now" : ""}`}
              fill="var(--k-endurance)">
              <title>{tip}</title>
            </rect>
          )}
          {foot > 0 && (
            <rect x={L + i * bw + 3} y={y(total)} width={bw - 6} height={y(w.km) - y(total)} rx={w.km > 0 ? 0 : 3}
              className={`bar foot ${i === weeks.length - 1 ? "now" : ""}`} fill="var(--k-foot)">
              <title>{tip}</title>
            </rect>
          )}
          {total > 0 && i === weeks.length - 1 && (
            <text x={L + i * bw + bw / 2} y={y(total) - 3} textAnchor="middle" className="bar-val">{Math.round(total)}</text>
          )}
          {(i === 0 || i === weeks.length - 1 || i % 3 === 0) && (
            <text x={L + i * bw + bw / 2} y={H - 4} textAnchor="middle">{formatShort(w.monday).replace(/\.$/, "")}</text>
          )}
        </g>
        );
      })}
    </svg>
  );
}

const MOIS = ["janv", "févr", "mars", "avr", "mai", "juin", "juil", "août", "sept", "oct", "nov", "déc"];

/** Efficacité cardio (m par battement) mois par mois. */
export function EfficiencyChart({ points }: { points: { month: string; value: number; n: number }[] }) {
  const H = 120, L = 30, R = 8, T = 12, B = 20;
  const vals = points.map((p) => p.value);
  const lo = Math.floor((Math.min(...vals) - 0.05) * 10) / 10;
  const hi = Math.ceil((Math.max(...vals) + 0.05) * 10) / 10;
  const x = (i: number) => L + (points.length === 1 ? (W - L - R) / 2 : (i / (points.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const label = (m: string) => MOIS[Number(m.slice(5, 7)) - 1];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Efficacité cardio par mois">
      {[lo, hi].map((t) => (
        <g key={t}>
          <line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
          <text x={L - 6} y={y(t) + 4} textAnchor="end">{t.toLocaleString("fr-FR")}</text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--p-past, var(--done))" strokeWidth={2.5} strokeLinejoin="round" />
      {points.map((p, i) => (
        <circle key={p.month} cx={x(i)} cy={y(p.value)} r={i === points.length - 1 ? 6 : 4} fill={i === points.length - 1 ? "var(--p-now, var(--done))" : "var(--p-past, var(--done))"} stroke="var(--surface)" strokeWidth={2}>
          <title>{`${label(p.month)} : ${p.value.toLocaleString("fr-FR")} m/battement (${p.n} sorties)`}</title>
        </circle>
      ))}
      {points.map((p, i) => (i === 0 || i === points.length - 1 || points.length <= 6) && (
        <text key={`l${p.month}`} x={x(i)} y={H - 4} textAnchor="middle">{label(p.month)}</text>
      ))}
    </svg>
  );
}

/** Tonnage par semaine (charge × reps × séries), en tonnes. */
export function TonnageChart({ weeks }: { weeks: { monday: string; kg: number; days: number }[] }) {
  const H = 120, L = 30, R = 4, T = 14, B = 20;
  const t = (kg: number) => kg / 1000;
  const max = Math.max(1, ...weeks.map((w) => t(w.kg)));
  const top = max <= 5 ? Math.ceil(max) : Math.ceil(max / 5) * 5;
  const bw = (W - L - R) / weeks.length;
  const y = (v: number) => T + (1 - v / top) * (H - T - B);
  const fmt = (v: number) => v.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Tonnage soulevé par semaine">
      {[0, top / 2, top].map((v) => (
        <g key={v}>
          <line className="grid" x1={L} x2={W - R} y1={y(v)} y2={y(v)} />
          <text x={L - 6} y={y(v) + 4} textAnchor="end">{fmt(v)}</text>
        </g>
      ))}
      {weeks.map((w, i) => (
        <g key={w.monday}>
          {w.kg > 0 && (
            <rect className={`bar ton ${i === weeks.length - 1 ? "now" : ""}`} x={L + i * bw + 3} y={y(t(w.kg))}
              width={bw - 6} height={y(0) - y(t(w.kg))} rx={3}>
              <title>{`Semaine du ${formatShort(w.monday)} : ${fmt(t(w.kg))} t sur ${w.days} séance(s)`}</title>
            </rect>
          )}
          {w.kg > 0 && i === weeks.length - 1 && (
            <text x={L + i * bw + bw / 2} y={y(t(w.kg)) - 3} textAnchor="middle" className="bar-val">{fmt(t(w.kg))}</text>
          )}
          {(i === 0 || i === weeks.length - 1 || i % 3 === 0) && (
            <text x={L + i * bw + bw / 2} y={H - 4} textAnchor="middle">{formatShort(w.monday).replace(/\.$/, "")}</text>
          )}
        </g>
      ))}
    </svg>
  );
}
