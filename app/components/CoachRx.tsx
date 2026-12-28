"use client";

import { useState } from "react";
import { MODE_LABEL, type DayMode } from "@/lib/coach-rx";
import { setDayMode } from "@/lib/day-options";
import { EVENING_STEP, eveningKey, type PlanItem, type PlanSession } from "@/lib/program";
import type { SetRx } from "@/lib/coach-rx";

const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

export const RPE_CHOICES: { v: number; hint: string }[] = [
  { v: 6, hint: "4 en réserve" },
  { v: 7, hint: "3 en réserve" },
  { v: 7.5, hint: "2-3" },
  { v: 8, hint: "2 en réserve" },
  { v: 8.5, hint: "1-2" },
  { v: 9, hint: "1 en réserve" },
  { v: 9.5, hint: "peut-être 1" },
  { v: 10, hint: "à bloc" },
];

/** Choix du RPE : 6 à 10 par demi-points, avec les reps qu'il restait. */
export function RpePicker({ value, onPick, target }: { value?: number; onPick: (v: number) => void; target?: number }) {
  return (
    <div className="rpe-pick" role="group" aria-label="RPE">
      {RPE_CHOICES.map((c) => (
        <button key={c.v} type="button" className={`chip ${value === c.v ? "on" : ""} ${target !== undefined && c.v >= target && c.v <= target + 1 ? "aim" : ""}`}
          onClick={() => onPick(c.v)}>
          <b>{fr(c.v)}</b><small>{c.hint}</small>
        </button>
      ))}
    </div>
  );
}

/** Fin d'exercice : le coach demande le RPE (ça pilote les charges des prochaines séances). */
export function RpeAsk({ item, onPick, onSkip }: { item: PlanItem; onPick: (v: number) => void; onSkip: () => void }) {
  return (
    <div className="rpe-ask">
      <div className="eyebrow">Fin de l&apos;exo · RPE ?</div>
      <p className="muted" style={{ margin: "6px 0 10px", fontSize: 14 }}>
        Sur ta série la plus dure de « {item.name} », il te restait combien de reps ?
        {item.rpeTarget ? <> Visé : <b style={{ color: "var(--text)" }}>{item.rpeTarget >= 10 ? "10" : `${fr(item.rpeTarget)}–${fr(Math.min(10, item.rpeTarget + 1))}`}</b>.</> : null}
      </p>
      <RpePicker onPick={onPick} target={item.rpeTarget} />
      <button type="button" className="btn small ghost block" style={{ marginTop: 8 }} onClick={onSkip}>Passer</button>
    </div>
  );
}

/** Séries prévues quand elles ne sont pas toutes à la même charge. */
export function SetPlanChips({ plan, done }: { plan: SetRx[]; done?: number }) {
  if (plan.every((s) => s.load === plan[0].load && s.reps === plan[0].reps)) return null;
  return (
    <div className="setplan" aria-label="Séries prévues">
      {plan.map((s, i) => (
        <span key={i} className={i < (done ?? 0) ? "on" : ""}><small>S{i + 1}</small>{s.load ? fr(s.load) : "–"}<em>×{s.reps}</em></span>
      ))}
    </div>
  );
}

const EVENING_HINT: Record<DayMode, string> = {
  leger: `${EVENING_STEP} min de moins, même allure facile`,
  prevu: "La durée du programme, à allure facile",
  fort: `${EVENING_STEP} min de plus, même allure facile`,
};

/** Option du jour : allégée / prévue / en forme, + ce que le coach a lu dans tes dernières perfs. */
export function DayModePicker({ session, locked }: { session: PlanSession; locked?: boolean }) {
  const [open, setOpen] = useState(false);
  const evening = session.part === "soir";
  if (!session.rxCount && !evening) return null;
  const mode = session.mode ?? "prevu";
  const notes = session.sections.flatMap((s) => s.items).filter((i) => i.coachNote).map((i) => ({ name: i.name, note: i.coachNote! }));
  return (
    <div className="mode-box">
      <div className="mode-pick" role="radiogroup" aria-label="Option de la séance">
        {(["leger", "prevu", "fort"] as DayMode[]).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} disabled={locked && mode !== m}
            className={`mode-opt ${m} ${mode === m ? "on" : ""}`} onClick={() => setDayMode(evening ? eveningKey(session.date) : session.date, m)}>
            <b>{MODE_LABEL[m].label}</b>
            {session.suggest === m && mode !== m && <span className="mode-tip">conseillé</span>}
          </button>
        ))}
      </div>
      <p className="caption muted" style={{ margin: "6px 2px 0" }}>
        {evening ? EVENING_HINT[mode] : session.deload && session.mode === "fort" ? "Semaine allégée : même en forme, on garde les charges prévues." : MODE_LABEL[mode].hint}
      </p>
      {notes.length > 0 && (
        <>
          <button type="button" className="mode-notes-toggle" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            {open ? "Masquer" : "Ce que le coach a lu dans tes dernières perfs"} <span aria-hidden>{open ? "▴" : "▾"}</span>
          </button>
          {open && (
            <ul className="mode-notes">
              {notes.map((n) => <li key={n.name}><b>{n.name}</b> · {n.note}</li>)}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
