"use client";

import { useEscape } from "./useEscape";
import { useState } from "react";
import type { PlanSession } from "@/lib/program";
import { uid, update } from "@/lib/store";
import type { SessionKind, SessionLog, SetLog } from "@/lib/types";
import { KIND_LABEL } from "./SessionCard";

type Props = {
  date: string;
  plan?: PlanSession;
  existing?: SessionLog;
  onClose: () => void;
};

const RPE_HINT: Record<number, string> = {
  1: "très facile", 2: "facile", 3: "facile", 4: "modéré", 5: "modéré",
  6: "soutenu", 7: "dur", 8: "très dur", 9: "quasi max", 10: "max",
};

export default function LogSheet({ date, plan, existing, onClose }: Props) {
  useEscape(onClose);
  const initialItems: SetLog[] =
    existing?.items ??
    plan?.sections.flatMap((s) =>
      s.items
        .filter((i) => !i.testId)
        .map((i) => ({
          name: i.name,
          planned: i.load ? `${i.detail} · ${i.load} kg` : i.detail,
          load: i.load,
          done: "",
        })),
    ) ??
    [];

  const [title, setTitle] = useState(existing?.title ?? plan?.title ?? "");
  const [kind, setKind] = useState<SessionKind>(existing?.kind ?? plan?.kind ?? "mixte");
  const [items, setItems] = useState<SetLog[]>(initialItems);
  const [rpe, setRpe] = useState(existing?.rpe ?? 7);
  const [duration, setDuration] = useState(String(existing?.durationMin ?? plan?.durationMin ?? 60));
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [day, setDay] = useState(existing?.date ?? date);

  function save() {
    const log: SessionLog = {
      id: existing?.id ?? uid(),
      date: day,
      title: title.trim() || "Séance",
      kind,
      source: existing?.source ?? (plan ? "plan" : "manual"),
      rpe,
      durationMin: Number(duration) || undefined,
      notes: notes.trim() || undefined,
      items: items.filter((i) => i.name.trim()),
      strava: existing?.strava,
      stravaId: existing?.stravaId,
      part: existing?.part ?? plan?.part,
    };
    update((d) => ({
      ...d,
      sessions: [...d.sessions.filter((s) => s.id !== log.id), log].sort((a, b) => b.date.localeCompare(a.date)),
    }));
    onClose();
  }

  const setItem = (i: number, patch: Partial<SetLog>) =>
    setItems((arr) => arr.map((it, j) => (j === i ? { ...it, ...patch } : it)));

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Valider la séance">
        <div className="between" style={{ marginBottom: 14 }}>
          <h3 className="display">{existing ? "Modifier la séance" : "Valider la séance"}</h3>
          <button className="btn small ghost" onClick={onClose}>Fermer</button>
        </div>

        <div className="stack">
          <label className="field">
            <span>Titre</span>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>

          {!plan && (
            <label className="field">
              <span>Date</span>
              <input className="input" type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
            </label>
          )}

          {!plan && (
            <label className="field">
              <span>Type</span>
              <select className="input" value={kind} onChange={(e) => setKind(e.target.value as SessionKind)}>
                {(Object.keys(KIND_LABEL) as SessionKind[]).map((k) => (
                  <option key={k} value={k}>{KIND_LABEL[k]}</option>
                ))}
              </select>
            </label>
          )}

          {items.map((it, i) => (
            <div key={i} className="card" style={{ padding: 12, background: "var(--bg)" }}>
              {plan ? (
                <div className="item-name">{it.name}</div>
              ) : (
                <input className="input" placeholder="Exercice" value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} />
              )}
              {it.planned && <div className="item-detail">Prévu : {it.planned}</div>}
              <input
                className="input"
                style={{ marginTop: 8 }}
                placeholder={it.load ? `Fait (ex. 4×6 @ ${it.load} kg)` : "Fait (charges, reps, temps…)"}
                value={it.done}
                onChange={(e) => setItem(i, { done: e.target.value })}
              />
            </div>
          ))}
          {!plan && (
            <button className="btn small" onClick={() => setItems((a) => [...a, { name: "", done: "" }])}>
              + Ajouter un exercice
            </button>
          )}

          <label className="field">
            <span>
              Effort ressenti (RPE) : <b style={{ color: "var(--text)" }}>{rpe}/10</b> · {RPE_HINT[rpe]}
            </span>
            <input type="range" min={1} max={10} value={rpe} onChange={(e) => setRpe(Number(e.target.value))} />
          </label>

          <label className="field">
            <span>Durée (min)</span>
            <input className="input" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} />
          </label>

          <label className="field">
            <span>Ressenti, douleurs, remarques</span>
            <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>

          <button className="btn primary block" onClick={save}>Enregistrer</button>
        </div>
      </div>
    </div>
  );
}
