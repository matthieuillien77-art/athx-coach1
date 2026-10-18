"use client";

import { useState } from "react";
import { EXERCISE_GROUPS, exerciseStats, makePerf, theoreticalMax, type ExerciseStat } from "@/lib/exercises";
import { uid, update } from "@/lib/store";
import type { AppData } from "@/lib/types";
import { IconLaurel } from "./Icons";

const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

/** Mini-courbe de la charge la plus lourde (ou des reps) par séance. */
function Spark({ stat }: { stat: ExerciseStat }) {
  const byDate = new Map<string, number>();
  for (const p of [...stat.perfs].reverse()) {
    const v = stat.weighted ? p.load ?? 0 : p.reps ?? 0;
    if (v) byDate.set(p.date, Math.max(byDate.get(p.date) ?? 0, v));
  }
  const vals = [...byDate.values()];
  if (vals.length < 2) return null;
  const W = 84, H = 28, lo = Math.min(...vals), hi = Math.max(...vals);
  const x = (i: number) => 2 + (i / (vals.length - 1)) * (W - 4);
  const y = (v: number) => 3 + (1 - (v - lo) / (hi - lo || 1)) * (H - 6);
  const up = vals[vals.length - 1] >= vals[0];
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
      <path d={vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}
        fill="none" stroke={up ? "var(--done)" : "var(--danger)"} strokeWidth={2} strokeLinejoin="round" />
      <circle cx={x(vals.length - 1)} cy={y(vals[vals.length - 1])} r={3} fill={up ? "var(--done)" : "var(--danger)"} />
    </svg>
  );
}

export default function ExerciseList({ data, today }: { data: AppData; today: string }) {
  const stats = exerciseStats(data);
  const [adding, setAdding] = useState(false);

  return (
    <div className="stack">
      {stats.length === 0 && !adding && (
        <div className="card">
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>
            Ici apparaissent tes exercices de force à la barre et d'haltérophilie (bench, strict press, push press, cleans…)
            avec ta meilleure charge et ta progression. Ajoute toi-même un record ou un autre exercice si tu veux le suivre.
          </p>
        </div>
      )}

      {stats.map((s) => (
        <div key={s.name} className="card">
          <div className="between">
            <div style={{ minWidth: 0 }}>
              <div className="item-name">{s.name}</div>
              <div className="item-detail">
                Calculé sur {s.perfs.length} série{s.perfs.length > 1 ? "s" : ""}
              </div>
            </div>
            <div className="row" style={{ gap: 10, flex: "none" }}>
              <Spark stat={s} />
              <div style={{ textAlign: "right" }}>
                {(() => {
                  const th = s.weighted ? theoreticalMax(s, today) : null;
                  return th && th.value > 0 ? (
                    <>
                      <div className="load" style={{ fontSize: 28 }}>{fr(th.value)}<small>kg</small></div>
                      <div className="faint" style={{ fontSize: 12 }}>max théorique</div>
                    </>
                  ) : (
                    <div className="load" style={{ fontSize: 28 }}>{s.best?.reps ?? "–"}<small>reps</small></div>
                  );
                })()}
                <div className="faint" style={{ fontSize: 12 }}>
                  {s.perfs.length > 1 && s.best?.id === s.last.id && <span className="laurel" title="Nouveau record"><IconLaurel size={13} /> </span>}
                  record {s.weighted ? `${fr(s.best?.load ?? 0)} × ${s.best?.reps ?? "?"}` : ""}
                </div>
              </div>
            </div>
          </div>
        </div>
      ))}

      {adding ? (
        <AddPerf today={today} known={stats.map((s) => s.name)} onDone={() => setAdding(false)} />
      ) : (
        <button className="btn small block" onClick={() => setAdding(true)}>Ajouter une perf</button>
      )}
    </div>
  );
}

function AddPerf({ today, known, onDone }: { today: string; known: string[]; onDone: () => void }) {
  const [choice, setChoice] = useState("");
  const [other, setOther] = useState("");
  const [load, setLoad] = useState("");
  const [reps, setReps] = useState("");
  const [rpe, setRpe] = useState<number | undefined>();
  const [date, setDate] = useState(today);
  const num = (s: string) => { const n = Number(s.replace(",", ".")); return n > 0 ? n : undefined; };
  const listed = new Set(EXERCISE_GROUPS.flatMap((g) => g.items));
  const mine = known.filter((k) => !listed.has(k));
  const name = choice === "__autre" ? other.trim() : choice;
  const valid = name && (num(load) || num(reps));

  function save() {
    if (!valid) return;
    const p = makePerf(name, date, num(load), num(reps), rpe, "manuel", `u-${uid()}`);
    update((d) => ({ ...d, exPerfs: [...d.exPerfs, p] }));
    onDone();
  }

  return (
    <div className="card stack">
      <label className="field">
        <span>Exercice</span>
        <select className="input" value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="" disabled>Choisis un exercice</option>
          {mine.length > 0 && (
            <optgroup label="Mes exercices">{mine.map((o) => <option key={o} value={o}>{o}</option>)}</optgroup>
          )}
          {EXERCISE_GROUPS.map((g) => (
            <optgroup key={g.label} label={g.label}>{g.items.map((o) => <option key={o} value={o}>{o}</option>)}</optgroup>
          ))}
          <option value="__autre">Autre exercice…</option>
        </select>
      </label>
      {choice === "__autre" && (
        <label className="field">
          <span>Nom de l&apos;exercice</span>
          <input className="input" value={other} onChange={(e) => setOther(e.target.value)} placeholder="ex. Pause squat" />
        </label>
      )}
      <div className="grid2">
        <label className="field"><span>Charge (kg)</span>
          <input className="input" inputMode="decimal" value={load} onChange={(e) => setLoad(e.target.value)} placeholder="kg" /></label>
        <label className="field"><span>Reps</span>
          <input className="input" inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} /></label>
      </div>
      <label className="field"><span>Date</span>
        <input className="input" type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
      <div className="chips">
        {[6, 7, 8, 9, 10].map((v) => (
          <button key={v} type="button" className={`chip ${rpe === v ? "on" : ""}`} onClick={() => setRpe(rpe === v ? undefined : v)}>
            <b>{v}</b><small>RPE</small>
          </button>
        ))}
      </div>
      <div className="grid2">
        <button className="btn small ghost" onClick={onDone}>Annuler</button>
        <button className="btn small primary" onClick={save} disabled={!valid}>Enregistrer</button>
      </div>
    </div>
  );
}
