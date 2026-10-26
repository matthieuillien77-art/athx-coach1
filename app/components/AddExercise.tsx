"use client";

import { useMemo, useState } from "react";
import { LIFTS } from "@/lib/progress";
import { uid, update, useData } from "@/lib/store";

/** Ajoute un exercice dans la séance du jour, juste après l'exercice `after`. Renvoie la clé du nouvel exo. */
export function addExercise(date: string, after: string, ex: { name: string; detail: string; sets?: number; load?: number }): string {
  const id = uid();
  update((d) => ({ ...d, added: { ...(d.added ?? {}), [date]: [...(d.added?.[date] ?? []), { id, after, ...ex }] } }));
  return `x-${id}`;
}

export function removeExercise(date: string, id: string) {
  update((d) => {
    // ce qui était inséré après l'exo retiré se raccroche à sa place
    const list = d.added?.[date] ?? [];
    const gone = list.find((x) => x.id === id);
    const next = list.filter((x) => x.id !== id).map((x) => (gone && x.after === `x-${id}` ? { ...x, after: gone.after } : x));
    const checks = { ...(d.checks[date] ?? {}) };
    delete checks[`x-${id}`];
    return { ...d, added: { ...(d.added ?? {}), [date]: next }, checks: { ...d.checks, [date]: checks } };
  });
}

const COMMON = [
  "Gainage", "Planche", "Pompes", "Tractions", "Dips", "Burpees", "Corde à sauter", "Rameur", "SkiErg", "BikeErg",
  "Fentes", "Fentes sandbag", "Sandbag squats", "DB ground to overhead", "DB bench", "Rowing haltère", "Hip thrust",
  "Soulevé de terre roumain", "Goblet squat", "Wall balls", "Kettlebell swing", "Farmer carry", "Mobilité",
];

/** Petit formulaire : exercice (liste de ceux déjà suivis dans Progrès), séries, reps ou temps, charge. */
export default function AddExerciseForm({ onAdd, onCancel, title = "Ajouter un exercice" }: {
  onAdd: (ex: { name: string; detail: string; sets?: number; load?: number }) => void;
  onCancel: () => void;
  title?: string;
}) {
  const data = useData();
  const known = useMemo(() => {
    const seen = new Map<string, number>();
    for (const p of data.exPerfs) seen.set(p.name, (seen.get(p.name) ?? 0) + 1);
    const fromProgress = [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);
    return [...new Set([...fromProgress, ...LIFTS.map((l) => l.name), ...COMMON])];
  }, [data.exPerfs]);
  const [name, setName] = useState("");
  const [sets, setSets] = useState("3");
  const [reps, setReps] = useState("10");
  const [load, setLoad] = useState("");
  const ok = name.trim().length > 0;
  const n = (s: string) => { const v = Number(s.replace(",", ".")); return Number.isFinite(v) && v > 0 ? v : undefined; };
  function submit() {
    if (!ok) return;
    const s = n(sets), kg = n(load);
    const r = reps.trim();
    const scheme = s && r ? `${s} × ${r}` : r || (s ? `${s} séries` : "");
    const detail = [scheme, kg ? `${String(kg).replace(".", ",")} kg` : ""].filter(Boolean).join(" · ") || "à ta sensation";
    onAdd({ name: name.trim(), detail, sets: s && s <= 12 ? s : undefined, load: kg });
  }
  return (
    <form className="add-ex" onSubmit={(e) => { e.preventDefault(); submit(); }} onClick={(e) => e.stopPropagation()}>
      <div className="eyebrow">{title}</div>
      <select className="input" value={known.includes(name) ? name : ""} onChange={(e) => setName(e.target.value)} aria-label="Exercice">
        <option value="">Choisir un exercice…</option>
        {known.map((k) => <option key={k} value={k}>{k}</option>)}
      </select>
      <input className="input" placeholder="ou un autre exercice" value={known.includes(name) ? "" : name} onChange={(e) => setName(e.target.value)} />
      <div className="add-ex-row">
        <label><span>Séries</span><input className="input" inputMode="numeric" value={sets} onChange={(e) => setSets(e.target.value)} /></label>
        <label><span>Reps / temps</span><input className="input" value={reps} onChange={(e) => setReps(e.target.value)} placeholder="10 ou 30 s" /></label>
        <label><span>kg</span><input className="input" inputMode="decimal" value={load} onChange={(e) => setLoad(e.target.value)} placeholder="—" /></label>
      </div>
      <div className="grid2">
        <button type="button" className="btn small ghost" onClick={onCancel}>Annuler</button>
        <button type="submit" className="btn small primary" disabled={!ok}>Ajouter</button>
      </div>
    </form>
  );
}
