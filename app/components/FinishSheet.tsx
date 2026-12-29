"use client";

import { useEscape } from "./useEscape";
import Link from "next/link";
import { useState } from "react";
import { todayISO } from "@/lib/dates";
import { theoreticalRMs } from "@/lib/rm";
import type { PlanSession } from "@/lib/program";
import { applyPerfs, LIFTS, type MaxChange } from "@/lib/progress";
import { getData, uid, update } from "@/lib/store";
import type { SessionLog } from "@/lib/types";
import { dayPerfs, syncDay } from "@/lib/day-perfs";
import { itemKeys, partLog } from "@/lib/parts";
import { checkSummary, itemKey } from "./LiveSession";
import type { StravaPrefill } from "./StravaDayCard";
import { IconLaurel } from "./Icons";

const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

const FEEL = [
  { rpe: 5, label: "Facile", hint: "J'aurais pu en faire beaucoup plus" },
  { rpe: 7, label: "Correct", hint: "Exigeant mais maîtrisé" },
  { rpe: 8, label: "Dur", hint: "J'ai dû serrer les dents" },
  { rpe: 10, label: "À bloc", hint: "Rien dans le réservoir" },
];

export default function FinishSheet({ session, onClose, prefill }: {
  session: PlanSession;
  onClose: () => void;
  prefill?: StravaPrefill;
}) {
  useEscape(onClose);
  const data = getData();
  const checks = data.checks[session.date] ?? {};
  // journée en double : la séance de cette partie seulement (matin ou soir)
  const existing = partLog(data, session.date, session, session.part);
  const [rpe, setRpe] = useState<number | undefined>(existing?.rpe ?? prefill?.rpe);
  const [duration, setDuration] = useState(String(prefill?.durationMin ?? existing?.durationMin ?? session.durationMin ?? ""));
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [changes, setChanges] = useState<MaxChange[] | null>(null);
  const [rms, setRms] = useState<{ name: string; value: number; before?: number }[]>([]);

  const items = session.sections.flatMap((sec, si) =>
    sec.items.map((it, ii) => ({ it, c: checks[it.key ?? itemKey(si, ii)] })),
  );
  const doneCount = items.filter((x) => x.c?.done).length;
  const skippedCount = items.filter((x) => x.c?.skipped).length;

  function save() {
    const today = todayISO();
    const before = theoreticalRMs(getData(), today);
    // perfs du jour (déjà enregistrées au fil des séries) : on les recalcule une dernière fois
    const day = dayPerfs(getData(), session.date);
    // journée en double : seules les séries de cette séance comptent (l'autre a son propre bilan)
    const keys = itemKeys(session);
    const mine = (id: string) => !session.part || [...keys].some((k) => id.startsWith(`ck-${session.date}-${k}-`) || id.startsWith(`cx-${session.date}-${k}-`));
    const perfs = day.perfs.filter((p) => mine(p.id));
    const exPerfs = day.exPerfs.filter((p) => mine(p.id));
    const log: SessionLog = {
      id: existing?.id ?? uid(),
      date: session.date,
      title: session.title,
      kind: session.kind,
      source: "plan",
      rpe,
      durationMin: Number(duration) || undefined,
      notes: notes.trim() || undefined,
      items: items.map(({ it, c }) => ({
        name: it.name,
        planned: it.load ? `${it.detail} · ${it.load} kg` : it.detail,
        load: c?.load,
        done: c?.done ? checkSummary(c) || "fait" : (c?.skipped && checkSummary({ ...c, done: true })) || "non fait",
      })),
      coach: existing?.coach,
      stravaId: prefill?.stravaId ?? existing?.stravaId,
      part: session.part ?? existing?.part,
    };
    let result: MaxChange[] = [];
    update((d) => {
      // séance déjà validée une fois : on n'ajuste pas le max deux fois
      const { maxes, maxHistory, changes } = existing
        ? { maxes: d.maxes, maxHistory: d.maxHistory, changes: [] as MaxChange[] }
        : applyPerfs(d, perfs, session.date);
      result = changes;
      return {
        ...syncDay(d, session.date),
        maxes,
        maxHistory,
        sessions: [...d.sessions.filter((s) => s.id !== log.id), log].sort((a, b) => b.date.localeCompare(a.date)),
      };
    });
    setChanges(result);
    // RM théoriques recalculés : ceux des mouvements de cette séance, avant → après
    const touched = new Set<string>([...perfs.map((p) => p.key), ...(exPerfs.some((p) => /strict press|push jerk|split jerk/i.test(p.name)) ? ["s2oh"] : [])]);
    const after = theoreticalRMs(getData(), today).filter((r) => touched.has(r.id));
    setRms(after.map((r) => ({ name: r.name, value: r.est.value, before: before.find((b) => b.id === r.id)?.est.value })));
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Terminer la séance">
        {changes ? (
          <div className="stack">
            <h3 className="display">Séance enregistrée</h3>
            {changes.length > 0 ? (
              <>
                <p className="muted" style={{ margin: 0 }}>Ton programme s'adapte à ce que tu viens de faire :</p>
                {changes.map((c) => (
                  <div key={c.key} className="notice" style={c.to > c.from ? { borderLeftColor: "var(--gold)" } : undefined}>
                    {c.to > c.from && <span className="laurel" style={{ marginRight: 6 }}><IconLaurel size={16} /></span>}
                    <b style={{ color: "var(--text)" }}>{LIFTS.find((l) => l.key === c.key)?.name}</b> : max d'entraînement{" "}
                    {c.from.toLocaleString("fr-FR")} → <b style={{ color: c.to > c.from ? "var(--gold)" : "var(--danger)" }}>{c.to.toLocaleString("fr-FR")} kg</b>
                    <div style={{ fontSize: 12, marginTop: 4 }}>
                      {c.to > c.from
                        ? `Ta série vaut un 1RM estimé de ${c.e1rm.toLocaleString("fr-FR")} kg : les prochaines charges montent.`
                        : `Séance en dessous de ton niveau habituel : on allège un peu les prochaines charges.`}
                    </div>
                  </div>
                ))}
              </>
            ) : (
              <p className="muted" style={{ margin: 0 }}>
                Charges cohérentes avec ton niveau : le programme continue comme prévu.
              </p>
            )}
            {rms.length > 0 && (
              <div className="rm-recap">
                <div className="eyebrow">RM théoriques recalculés</div>
                {rms.map((r) => {
                  const d = r.before !== undefined ? Math.round((r.value - r.before) * 2) / 2 : undefined;
                  return (
                    <div key={r.name} className="rm-recap-row">
                      <span>{r.name}</span>
                      <b>{fr(r.value)} kg</b>
                      <em className={d === undefined ? "new" : d > 0 ? "up" : d < 0 ? "down" : ""}>
                        {d === undefined ? "nouveau" : d === 0 ? "=" : `${d > 0 ? "+" : "−"}${fr(Math.abs(d))}`}
                      </em>
                    </div>
                  );
                })}
                <Link href="/progres" className="caption" style={{ color: "var(--accent)", fontWeight: 700 }}>Voir tous mes RM ›</Link>
              </div>
            )}
            <button className="btn primary block" onClick={onClose}>Fermer</button>
          </div>
        ) : (
          <div className="stack">
            <div className="between">
              <h3 className="display">Terminer la séance</h3>
              <button className="btn small ghost" onClick={onClose}>Fermer</button>
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>
              {doneCount}/{items.length} exercices faits{skippedCount ? `, ${skippedCount} laissé${skippedCount > 1 ? "s" : ""} de côté` : ""}. C'était comment ?
            </p>
            {prefill && (
              <div className="notice">
                Durée reprise de Strava{prefill.avgHr ? ` · FC moyenne ${prefill.avgHr} bpm` : ""}
                {prefill.rpe ? ` · ressenti suggéré d'après ton cardio : RPE ${prefill.rpe}. Corrige-le si besoin.` : "."}
              </div>
            )}
            <div className="grid2">
              {rpe !== undefined && !FEEL.some((f) => f.rpe === rpe) && (
                <button className="feel on" onClick={() => setRpe(rpe)}>
                  <b>RPE {rpe}</b>
                  <small>Suggéré par ton cardio</small>
                </button>
              )}
              {FEEL.map((f) => (
                <button key={f.rpe} className={`feel ${rpe === f.rpe ? "on" : ""}`} onClick={() => setRpe(f.rpe)}>
                  <b>{f.label}</b>
                  <small>{f.hint}</small>
                </button>
              ))}
            </div>
            <label className="field">
              <span>Durée (min)</span>
              <input className="input" inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} />
            </label>
            <label className="field">
              <span>Remarques (douleur, sensations…)</span>
              <textarea className="input" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
            <button className="btn primary block" onClick={save} disabled={!rpe}>
              Enregistrer la séance
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
