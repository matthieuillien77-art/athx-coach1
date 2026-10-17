import { diffDays, formatShort } from "@/lib/dates";
import type { MaxPoint } from "@/lib/types";
import type { WeekStat } from "@/lib/progress";

const W = 340;

/** Courbe du max d'entraînement d'un lift, avec l'objectif en pointillés jusqu'à son échéance. */
export function LiftChart({
  points, today, current, goal,
}: {
  points: MaxPoint[];
  today: string;
  current?: number;
  goal?: { target: number; date: string };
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
      aria-label={`Max d'entraînement : ${last.value} kg${goal ? `, objectif ${goal.target} kg le ${formatShort(goal.date)}` : ""}`}>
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
          <circle cx={x(goal.date)} cy={y(goal.target)} r={4} fill="var(--surface)" stroke="var(--muted)" strokeWidth={1.5} />
          <text x={x(goal.date)} y={y(goal.target) - 8} textAnchor="end">objectif {goal.target}</text>
        </>
      )}
      <path className="series" d={path} />
      {pts.map((p, i) => (
        <circle key={i} className="dot" cx={x(p.date)} cy={y(p.value)} r={i === pts.length - 1 ? 5 : 3.5}>
          <title>{`${formatShort(p.date)} : ${p.value.toLocaleString("fr-FR")} kg`}</title>
        </circle>
      ))}
      <text x={x(last.date)} y={y(last.value) + 18} textAnchor="middle" style={{ fill: "var(--text)", fontWeight: 600 }}>
        {last.value.toLocaleString("fr-FR")}
      </text>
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
