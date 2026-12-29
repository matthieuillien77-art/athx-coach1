"use client";

import { useState } from "react";
import type { PlanItem } from "@/lib/program";
import { plannedLoad, plannedReps } from "@/lib/sets";
import { setsOf } from "@/lib/timing";
import { update } from "@/lib/store";

type Edit = { name: string; detail: string; sets?: number; reps?: number; load?: number };

/** Change un exercice pour cette séance seulement (null : retour à ce qui était prévu). */
export function editExercise(date: string, item: PlanItem, edit: Edit | null) {
  const of = item.edited ?? item.name;
  update((d) => ({
    ...d,
    edits: { ...(d.edits ?? {}), [`${date}|${item.key}`]: { of, at: Date.now(), ...(edit ?? { off: true, name: of, detail: "" }) } },
  }));
}

const fr = (n?: number) => (n === undefined ? "" : String(n).replace(".", ","));

/** Exercice à charge ou en séries × reps : trois champs. Le reste (WOD, cardio, gainage) : le texte, tel quel. */
const bySets = (it: PlanItem) => it.load !== undefined || !!it.liftKey || !!it.setPlan || (!it.circuit && /^\d+\s*[×x]\s*\d+(?!\d*\s*(?:s|sec|min|km|m|cal)\b)/.test(it.detail));

export default function EditExerciseForm({ item, date, onClose }: { item: PlanItem; date: string; onClose: () => void }) {
  const strength = bySets(item);
  const [name, setName] = useState(item.name);
  const [sets, setSets] = useState(String(setsOf(item)));
  const [reps, setReps] = useState(fr(plannedReps(item)));
  const [load, setLoad] = useState(fr(plannedLoad(item)));
  const [text, setText] = useState(item.detail);
  const n = (s: string) => { const v = Number(s.replace(",", ".")); return Number.isFinite(v) && v > 0 ? v : undefined; };
  const ok = name.trim().length > 0 && (strength ? !!n(sets) && reps.trim().length > 0 : text.trim().length > 0);

  function save() {
    if (!ok) return;
    if (!strength) editExercise(date, item, { name: name.trim(), detail: text.trim() });
    else {
      const s = Math.min(12, Math.round(n(sets)!)), kg = n(load);
      const rest = item.rx?.rest ?? item.detail.match(/(?:repos|récup)[^·,(]*/i)?.[0].trim();
      editExercise(date, item, {
        name: name.trim(), sets: s, reps: n(reps), load: kg,
        detail: [`${s} × ${reps.trim()}`, kg ? `${fr(kg)} kg` : "", rest ?? ""].filter(Boolean).join(" · "),
      });
    }
    onClose();
  }

  return (
    <form className="add-ex" onSubmit={(e) => { e.preventDefault(); save(); }} onClick={(e) => e.stopPropagation()}>
      <div className="eyebrow">Modifier pour cette séance</div>
      <label className="field"><span>Exercice</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></label>
      {strength ? (
        <div className="add-ex-row">
          <label><span>Séries</span><input className="input" inputMode="numeric" value={sets} onChange={(e) => setSets(e.target.value)} /></label>
          <label><span>Reps / temps</span><input className="input" value={reps} onChange={(e) => setReps(e.target.value)} /></label>
          <label><span>kg</span><input className="input" inputMode="decimal" value={load} onChange={(e) => setLoad(e.target.value)} placeholder="—" /></label>
        </div>
      ) : (
        <label className="field"><span>Ce que tu fais</span><textarea className="input" rows={4} value={text} onChange={(e) => setText(e.target.value)} /></label>
      )}
      <div className="grid2">
        <button type="button" className="btn small ghost" onClick={onClose}>Annuler</button>
        <button type="submit" className="btn small primary" disabled={!ok}>Enregistrer</button>
      </div>
      {item.edited && (
        <button type="button" className="btn small ghost block" onClick={() => { editExercise(date, item, null); onClose(); }}>Revenir à l&apos;exercice prévu</button>
      )}
    </form>
  );
}
