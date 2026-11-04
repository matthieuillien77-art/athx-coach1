"use client";

import Link from "next/link";
import { useState } from "react";
import { todayISO } from "@/lib/dates";
import { theoreticalRMs } from "@/lib/rm";
import { bestSet } from "@/lib/sets";
import type { PlanSession } from "@/lib/program";
import { applyPerfs, e1rmFromSet, LIFTS, type MaxChange } from "@/lib/progress";
import { getData, uid, update } from "@/lib/store";
import type { ItemCheck, LiftPerf, SessionLog } from "@/lib/types";
import { makePerf, WARMUP_NAME } from "@/lib/exercises";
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
  const data = getData();
  const checks = data.checks[session.date] ?? {};
  const existing = data.sessions.find((s) => s.date === session.date && s.source !== "strava");
  const [rpe, setRpe] = useState<number | undefined>(existing?.rpe ?? prefill?.rpe);
  const [duration, setDuration] = useState(String(prefill?.durationMin ?? existing?.durationMin ?? session.durationMin ?? ""));
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [changes, setChanges] = useState<MaxChange[] | null>(null);
  const [rms, setRms] = useState<{ name: string; value: number; before?: number }[]>([]);

  const items = session.sections.flatMap((sec, si) =>
    sec.items.map((it, ii) => ({ it, c: checks[it.key ?? itemKey(si, ii)] })),
  );
  const doneCount = items.filter((x) => x.c?.done).length;

  function save() {
    const today = todayISO();
    const before = theoreticalRMs(getData(), today);
    // chaque série notée compte (le RPE va à la meilleure série) ; sinon la meilleure série seule
    const setsOfCheck = (c: ItemCheck) => {
      const list = (c.sets ?? []).filter((x) => x.load && x.reps) as { load: number; reps: number }[];
      if (!list.length) return c.load && c.reps ? [{ load: c.load, reps: c.reps, rpe: c.rpe }] : [];
      const best = bestSet(list);
      return list.map((x) => ({ ...x, rpe: x === best ? c.rpe : undefined }));
    };
    const perfs: LiftPerf[] = items
      .filter(({ it, c }) => it.liftKey && c?.done)
      .flatMap(({ it, c }) => setsOfCheck(c!).map((x) => ({
        id: uid(),
        date: session.date,
        key: it.liftKey!,
        load: x.load,
        reps: x.reps,
        rpe: x.rpe,
        e1rm: e1rmFromSet(x.load, x.reps, x.rpe),
        source: "seance" as const,
        note: it.name,
      })));
    // tous les autres exercices notés (charge et/ou reps) : suivis dans « Tous mes exercices »
    const exPerfs = items
      .filter(({ it, c }) => !it.liftKey && !it.testId && !it.warmup && !WARMUP_NAME.test(it.name) && c?.done && (c.load || c.reps))
      .flatMap(({ it, c }) => {
        const list = setsOfCheck(c!);
        return list.length
          ? list.map((x) => makePerf(it.name, session.date, x.load, x.reps, x.rpe, "seance", uid()))
          : [makePerf(it.name, session.date, c!.load, c!.reps, c!.rpe, "seance", uid())];
      });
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
        done: c?.done ? checkSummary(c) || "fait" : "non fait",
      })),
      coach: existing?.coach,
      stravaId: prefill?.stravaId ?? existing?.stravaId,
    };
    let result: MaxChange[] = [];
    update((d) => {
      // on remplace les perfs déjà enregistrées pour ce jour (si on revalide la séance)
      const others = d.perfs.filter((p) => !(p.date === session.date && p.source === "seance"));
      const already = others.length !== d.perfs.length; // séance déjà validée : on n'ajuste pas deux fois
      const { maxes, maxHistory, changes } = already
        ? { maxes: d.maxes, maxHistory: d.maxHistory, changes: [] as MaxChange[] }
        : applyPerfs(d, perfs, session.date);
      result = changes;
      return {
        ...d,
        maxes,
        maxHistory,
        perfs: [...others, ...perfs],
        exPerfs: [...d.exPerfs.filter((p) => !(p.date === session.date && p.source === "seance")), ...exPerfs],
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
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Terminer la séance">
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
              {doneCount}/{items.length} exercices faits. C'était comment ?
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
