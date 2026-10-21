"use client";

import { useEffect, useRef, useState } from "react";
import { formatShort } from "@/lib/dates";
import { update } from "@/lib/store";
import type { AppData } from "@/lib/types";
import { addWeight, weighCardDue, weighDay, weightStats, WEEKDAYS } from "@/lib/weight";

const fr = (n: number, d = 1) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });
const sign = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${fr(Math.abs(n))}`;
const num = (s: string) => { const n = Number(s.replace(",", ".")); return n >= 30 && n <= 250 ? Math.round(n * 10) / 10 : undefined; };

/** Saisie rapide de la pesée (accueil le jour J, et page Progrès). */
export function WeighInput({ data, today, compact }: { data: AppData; today: string; compact?: boolean }) {
  const [kg, setKg] = useState("");
  const [date, setDate] = useState(today);
  const [done, setDone] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (compact && typeof window !== "undefined" && new URLSearchParams(window.location.search).get("pesee") === "1") {
      setTimeout(() => { ref.current?.scrollIntoView({ behavior: "smooth", block: "center" }); ref.current?.focus(); }, 400);
    }
  }, [compact]);
  const prev = data.profile.weightLog.filter((w) => w.date < date).sort((a, b) => b.date.localeCompare(a.date))[0];
  function save() {
    const v = num(kg);
    if (!v) return;
    update((d) => addWeight(d, date, v));
    setDone(prev ? `Noté : ${fr(v)} kg (${sign(Math.round((v - prev.kg) * 10) / 10)} kg depuis le ${formatShort(prev.date)})` : `Noté : ${fr(v)} kg`);
    setKg("");
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="weigh-row">
        <label className="field" style={{ flex: 1, minWidth: 0 }}>
          <span>Poids (kg)</span>
          <input ref={ref} className="input" inputMode="decimal" placeholder={prev ? fr(prev.kg) : "ex. 94,6"} value={kg}
            onChange={(e) => setKg(e.target.value)} onKeyDown={(e) => e.key === "Enter" && save()} />
        </label>
        {!compact && (
          <label className="field" style={{ flex: 1, minWidth: 0 }}>
            <span>Date</span>
            <input className="input" type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>
        )}
        <button className="btn primary" style={{ alignSelf: "flex-end", minHeight: 50 }} onClick={save} disabled={!num(kg)}>Noter</button>
      </div>
      {done && <div className="caption" style={{ color: "var(--p-now)", fontWeight: 700 }}>{done}</div>}
    </div>
  );
}

/** Carte de l'accueil : apparaît le jour de la pesée tant qu'elle n'est pas notée. */
export function WeighCard({ data, today }: { data: AppData; today: string }) {
  const due = weighCardDue(data, today);
  const [wasDue, setWasDue] = useState(due);
  const [thanks, setThanks] = useState(false);
  // dès que la pesée est notée, la carte disparaît (petit ✓ pendant 2 s)
  useEffect(() => {
    if (due) { setWasDue(true); return; }
    if (!wasDue) return;
    setWasDue(false);
    setThanks(true);
  }, [due, wasDue]);
  useEffect(() => {
    if (!thanks) return;
    const t = setTimeout(() => setThanks(false), 2200);
    return () => clearTimeout(t);
  }, [thanks]);
  if (thanks) return <div className="notice ok weigh-done">✓ Pesée notée. Rendez-vous la semaine prochaine.</div>;
  if (!due) return null;
  return (
    <div className="card weigh-card">
      <div className="between" style={{ gap: 8 }}>
        <span className="item-name">⚖️ Pesée de la semaine</span>
        <span className="caption faint">{WEEKDAYS[weighDay(data)]}</span>
      </div>
      <p className="caption muted" style={{ margin: "4px 0 10px" }}>Le matin, à jeun, après les toilettes, même balance. Une fois par semaine suffit.</p>
      <WeighInput data={data} today={today} compact />
    </div>
  );
}

/** Section Poids de la page Progrès : courbe, évolution, tendance. */
export function WeightSection({ data, today }: { data: AppData; today: string }) {
  const st = weightStats(data, today);
  const [all, setAll] = useState(false);
  return (
    <div className="stack">
      {st ? (
        <div className="card">
          <div className="between" style={{ alignItems: "flex-start" }}>
            <div>
              <div className="item-name">Poids</div>
              <div className="caption faint">dernière pesée le {formatShort(st.last.date)}</div>
            </div>
            <div className="load" style={{ fontSize: 36 }}>{fr(st.last.kg)}<small>kg</small></div>
          </div>
          <div className="race-grid" style={{ marginTop: 10 }}>
            <div className="race"><span className="eyebrow">4 semaines</span>
              <span className={`num race-time ${st.delta4w === null ? "" : "p-now-c"}`}>{st.delta4w === null ? "–" : `${sign(st.delta4w)}`}<small style={{ fontSize: 13 }}> kg</small></span></div>
            <div className="race"><span className="eyebrow">Tendance</span>
              <span className="num race-time p-now-c">{st.perWeek === null ? "–" : sign(st.perWeek)}<small style={{ fontSize: 13 }}> kg/sem.</small></span></div>
            <div className="race"><span className="eyebrow">Départ</span>
              <span className="num race-time p-past-c">{fr(st.first.kg)}<small style={{ fontSize: 13 }}> kg</small></span>
              <span className="caption faint">{formatShort(st.first.date)}</span></div>
          </div>
          {st.log.length >= 2 && <WeightChart log={st.log} />}
          {st.perWeek !== null && Math.abs(st.perWeek) > 0.7 && (
            <div className="notice warn" style={{ marginTop: 10 }}>
              Tu {st.perWeek < 0 ? "perds" : "prends"} plus de 0,7 kg par semaine : à ce rythme, la force et l&apos;énergie en séance peuvent en pâtir. Parles-en au coach.
            </div>
          )}
        </div>
      ) : (
        <div className="card"><p className="muted" style={{ margin: 0, fontSize: 14 }}>Note ta première pesée : la courbe apparaîtra dès la deuxième semaine.</p></div>
      )}

      <div className="card stack">
        <div className="item-name">Noter une pesée</div>
        <WeighInput data={data} today={today} />
        {st && st.log.length > 0 && (
          <div>
            {(all ? [...st.log].reverse() : [...st.log].reverse().slice(0, 4)).map((w) => (
              <div key={w.date} className="between weigh-line">
                <span className="text-sm">{formatShort(w.date)}</span>
                <span className="row" style={{ gap: 6 }}>
                  <b>{fr(w.kg)} kg</b>
                  <button className="icon-btn" aria-label={`Supprimer la pesée du ${formatShort(w.date)}`}
                    onClick={() => update((d) => ({ ...d, profile: { ...d.profile, weightLog: d.profile.weightLog.filter((x) => x.date !== w.date) }, deleted: [...(d.deleted ?? []), `w:${w.date}`] }))}>✕</button>
                </span>
              </div>
            ))}
            {st.log.length > 4 && <button className="btn small ghost block" onClick={() => setAll((a) => !a)}>{all ? "Moins" : `Toutes les pesées (${st.log.length})`}</button>}
          </div>
        )}
      </div>
    </div>
  );
}

function WeightChart({ log }: { log: { date: string; kg: number }[] }) {
  const W = 340, H = 130, L = 34, R = 10, T = 12, B = 20;
  const pts = log.slice(-26);
  const lo = Math.floor(Math.min(...pts.map((p) => p.kg)) - 1), hi = Math.ceil(Math.max(...pts.map((p) => p.kg)) + 1);
  const t0 = Date.parse(pts[0].date), t1 = Math.max(Date.parse(pts[pts.length - 1].date), t0 + 864e5);
  const x = (d: string) => L + ((Date.parse(d) - t0) / (t1 - t0)) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B);
  const path = pts.map((p, i) => `${i ? "L" : "M"}${x(p.date).toFixed(1)},${y(p.kg).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Courbe de poids, dernier ${last.kg} kg`} style={{ marginTop: 12 }}>
      {[lo, Math.round((lo + hi) / 2), hi].map((t) => (
        <g key={t}><line className="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} /><text x={L - 6} y={y(t) + 4} textAnchor="end">{t}</text></g>
      ))}
      <path className="series" d={path} />
      {pts.map((p, i) => <circle key={p.date} className={`dot ${i === pts.length - 1 ? "last" : ""}`} cx={x(p.date)} cy={y(p.kg)} r={i === pts.length - 1 ? 5.5 : 3.5}><title>{`${formatShort(p.date)} : ${p.kg} kg`}</title></circle>)}
      <text className="now-txt" x={x(last.date)} y={y(last.kg) - 10} textAnchor="end">{fr(last.kg)}</text>
      <text x={L} y={H - 4}>{formatShort(pts[0].date)}</text>
      <text x={W - R} y={H - 4} textAnchor="end">{formatShort(last.date)}</text>
    </svg>
  );
}
