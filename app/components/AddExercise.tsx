"use client";

import { useState } from "react";
import { uid, update } from "@/lib/store";

/** Ajoute un exercice dans la séance du jour, juste après l'exercice `after`. Renvoie la clé du nouvel exo. */
export function addExercise(date: string, after: string, ex: { name: string; detail: string; sets?: number }): string {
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

const QUICK = ["Gainage", "Pompes", "Tractions", "Burpees", "Corde à sauter", "Rameur", "SkiErg", "Mobilité"];

/** Petit formulaire : nom, détail (« 3 × 10 », « 2 min », « 500 m »), séries. */
export default function AddExerciseForm({ onAdd, onCancel, title = "Ajouter un exercice" }: {
  onAdd: (ex: { name: string; detail: string; sets?: number }) => void;
  onCancel: () => void;
  title?: string;
}) {
  const [name, setName] = useState("");
  const [detail, setDetail] = useState("");
  const ok = name.trim().length > 0;
  function submit() {
    if (!ok) return;
    const d = detail.trim();
    const sets = Number(d.match(/^(\d+)\s*[×x]/i)?.[1]) || undefined;
    onAdd({ name: name.trim(), detail: d || "à ta sensation", sets: sets && sets <= 12 ? sets : undefined });
  }
  return (
    <form className="add-ex" onSubmit={(e) => { e.preventDefault(); submit(); }} onClick={(e) => e.stopPropagation()}>
      <div className="eyebrow">{title}</div>
      <div className="add-ex-quick">
        {QUICK.map((q) => (
          <button key={q} type="button" className={`pill ${name === q ? "on" : ""}`} onClick={() => setName(q)}>{q}</button>
        ))}
      </div>
      <input className="input" placeholder="Exercice (ex. Fentes sandbag)" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      <input className="input" placeholder="Détail (ex. 3 × 10 · 20 kg, 2 min, 500 m)" value={detail} onChange={(e) => setDetail(e.target.value)} />
      <div className="grid2">
        <button type="button" className="btn small ghost" onClick={onCancel}>Annuler</button>
        <button type="submit" className="btn small primary" disabled={!ok}>Ajouter</button>
      </div>
    </form>
  );
}
