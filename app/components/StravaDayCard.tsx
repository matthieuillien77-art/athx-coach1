"use client";

import { useState } from "react";
import {
  detectEfforts, fcMax, fetchHr, suggestRpe, timeInZones, ZONES, zoneOf, type HrStream,
} from "@/lib/strava-client";
import type { PlanSession } from "@/lib/program";
import type { AppData, SessionLog } from "@/lib/types";

export interface StravaPrefill {
  stravaId: number;
  durationMin: number;
  rpe?: number;
  avgHr?: number;
}

const SPORT_FR: Record<string, string> = {
  Run: "Course", TrailRun: "Trail", VirtualRun: "Course (tapis)", Walk: "Marche", Hike: "Randonnée",
  Ride: "Vélo", VirtualRide: "Vélo (home trainer)", Rowing: "Rameur", VirtualRow: "Rameur",
  WeightTraining: "Musculation", Workout: "Entraînement", Crossfit: "CrossFit", HighIntensityIntervalTraining: "HIIT",
  NordicSki: "Ski nordique", Swim: "Natation", Yoga: "Yoga", Elliptical: "Elliptique", StairStepper: "Stepper",
};

const fmtDur = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
};

export default function StravaDayCard({
  data, activities, plan, linkedId, links, allLinked, useLabel, onUse,
}: {
  data: AppData;
  activities: SessionLog[];
  plan: PlanSession;
  /** journée simple : l'activité rattachée à la séance */
  linkedId?: number;
  /** journée en double : activités rattachées, et à quelle séance (id → « Séance du matin ») */
  links?: Map<number, string>;
  /** toutes les séances du jour ont leur activité : les autres sont en plus */
  allLinked?: boolean;
  useLabel?: (a: SessionLog) => string;
  onUse: (p: StravaPrefill, a: SessionLog) => void;
}) {
  const max = fcMax(data);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 14 }}>
      {activities.map((a) => {
        const other = a.strava ? links?.get(a.strava.id) : undefined;
        const linked = linkedId === a.strava?.id;
        const extra = !!(allLinked ?? linkedId) && !linked && !other;
        return (
          <section key={a.id} className="card strava-card" style={{ margin: 0 }}>
            <div className="between" style={{ marginBottom: 4 }}>
              <span className="strava-title"><span className="strava-dot" aria-hidden />
                {linked ? "Ta séance" : other ?? (extra ? "Activité en plus" : "Strava ce jour-là")}
              </span>
              {a.strava?.time ? <span className="faint" style={{ fontSize: 13 }}>{a.strava.time.replace(":", "h")}</span> : null}
            </div>
            <Activity a={a} max={max} plan={plan} linked={linked || !!other} extra={extra}
              label={useLabel?.(a) ?? "Valider avec Strava"} onUse={(p) => onUse(p, a)} />
          </section>
        );
      })}
    </div>
  );
}

function Activity({ a, max, plan, linked, extra, label, onUse }: {
  a: SessionLog; max: number; plan: PlanSession; linked: boolean; extra: boolean; label: string; onUse: (p: StravaPrefill) => void;
}) {
  const s = a.strava!;
  const [open, setOpen] = useState(false);
  const [stream, setStream] = useState<HrStream | null | undefined>(undefined);

  async function toggle() {
    setOpen((o) => !o);
    if (stream === undefined) setStream(await fetchHr(s.id));
  }

  const rpe = suggestRpe(s.avgHr, max, plan.kind);
  const canUse = plan.kind !== "competition";

  return (
    <div className="strava-act">
      <div className="between" style={{ alignItems: "flex-start" }}>
        <div style={{ minWidth: 0 }}>
          <div className="item-name">{a.title}</div>
          <div className="item-detail">
            {SPORT_FR[s.sport] ?? s.sport}
            {s.distanceM > 0 ? ` · ${(s.distanceM / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} km` : ""}
            {` · ${fmtDur(s.movingTimeS)}`}
          </div>
        </div>
        {s.avgHr && (
          <div className="hr-badge" style={{ borderColor: zoneOf(s.avgHr, max).color }}>
            <b>{s.avgHr}</b>
            <small>bpm moy.{s.maxHr ? ` · ${s.maxHr} max` : ""}</small>
          </div>
        )}
      </div>

      <div className="grid2" style={{ marginTop: 10 }}>
        <button className="btn small" onClick={toggle} disabled={!s.avgHr && !open}>
          {open ? "Masquer le cardio" : s.avgHr ? "Voir le cardio" : "Pas de cardio"}
        </button>
        {linked ? (
          <span className="btn small ghost" style={{ color: "var(--done)", cursor: "default" }}>✓ Rattachée</span>
        ) : extra ? (
          <span className="btn small ghost" style={{ color: "var(--done)", cursor: "default" }}>✓ Comptée</span>
        ) : canUse ? (
          <button className="btn small primary"
            onClick={() => onUse({ stravaId: s.id, durationMin: Math.round(s.movingTimeS / 60), rpe, avgHr: s.avgHr })}>
            {label}
          </button>
        ) : <span />}
      </div>

      {open && (
        <div style={{ marginTop: 12 }}>
          {stream === undefined && <p className="muted" style={{ fontSize: 14 }}>Chargement du cardio…</p>}
          {stream === null && <p className="muted" style={{ fontSize: 14 }}>Pas de fréquence cardiaque sur cette activité.</p>}
          {stream && <HrPanel s={stream} max={max} />}
        </div>
      )}
    </div>
  );
}

function HrPanel({ s, max }: { s: HrStream; max: number }) {
  const efforts = detectEfforts(s, max);
  const zones = timeInZones(s, max);
  const total = zones.reduce((a, b) => a + b, 0) || 1;
  const W = 340, H = 140, L = 30, R = 6, T = 8, B = 20;
  const tMax = s.t[s.t.length - 1] || 1;
  const lo = Math.min(Math.floor(Math.min(...s.hr) / 10) * 10, Math.round(max * 0.5));
  const hi = Math.max(Math.ceil(Math.max(...s.hr) / 10) * 10, Math.round(max));
  const x = (t: number) => L + (t / tMax) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const path = s.t.map((t, i) => `${i ? "L" : "M"}${x(t).toFixed(1)},${y(s.hr[i]).toFixed(1)}`).join(" ");
  const bands = ZONES.slice(1).map((z) => ({ ...z, y1: y(Math.min(hi, z.to * max)), y2: y(Math.max(lo, z.from * max)) }));

  return (
    <>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label={`Fréquence cardiaque, ${efforts.length} pics d'effort au-dessus de 85 % de la FC max`}>
        {bands.map((b) => b.y2 > b.y1 && (
          <rect key={b.n} x={L} y={b.y1} width={W - L - R} height={b.y2 - b.y1} fill={b.color} opacity={0.1} />
        ))}
        {[lo, Math.round((lo + hi) / 2), hi].map((v) => (
          <text key={v} x={L - 5} y={y(v) + 4} textAnchor="end">{v}</text>
        ))}
        <path d={path} fill="none" stroke="var(--test)" strokeWidth={1.6} strokeLinejoin="round" />
        {efforts.map((e, i) => (
          <g key={i}>
            <circle cx={x((e.start + e.end) / 2)} cy={y(e.peak)} r={4} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2}>
              <title>{`Pic ${i + 1} : ${e.peak} bpm`}</title>
            </circle>
          </g>
        ))}
        <text x={L} y={H - 4}>0</text>
        <text x={W - R} y={H - 4} textAnchor="end">{Math.round(tMax / 60)} min</text>
      </svg>

      <p className="muted" style={{ fontSize: 14, margin: "6px 0 10px" }}>
        {efforts.length
          ? `${efforts.length} pic${efforts.length > 1 ? "s" : ""} d'effort au-dessus de ${Math.round(max * 0.85)} bpm (85 % de ta FC max) : en force ou en metcon, chacun correspond en général à une série ou un round.`
          : `Aucun passage au-dessus de ${Math.round(max * 0.85)} bpm : séance restée sous le seuil.`}
      </p>

      <div className="zonebar" aria-label="Temps passé par zone">
        {zones.map((sec, i) => sec > 0 && (
          <span key={i} style={{ width: `${(sec / total) * 100}%`, background: ZONES[i].color }} title={`Z${i + 1} ${ZONES[i].label}`} />
        ))}
      </div>
      <div className="zonelegend">
        {ZONES.map((z, i) => (
          <span key={z.n}><i style={{ background: z.color }} />Z{z.n} {z.label} <b>{Math.round(zones[i] / 60)}′</b></span>
        ))}
      </div>
    </>
  );
}
