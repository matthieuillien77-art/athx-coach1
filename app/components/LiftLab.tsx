"use client";

import { useState } from "react";
import { buildCoachContext } from "@/lib/coach-context";
import type { MaxResult } from "@/lib/coach-schemas";
import { formatShort } from "@/lib/dates";
import { estimateMax, estimateSet } from "@/lib/estimate";
import { LIFTS } from "@/lib/progress";
import { getData, uid, update } from "@/lib/store";
import type { AppData, LiftPerf, MaxKey } from "@/lib/types";
import DictationButton from "./DictationButton";

const fr = (n: number, d = 1) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });
const num = (s: string) => { const n = Number(s.replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : undefined; };

/** Fixe le max d'entraînement : toutes les charges du programme se recalent dessus. */
export function setTrainingMax(key: MaxKey, value: number, date: string) {
  update((d) => {
    if (d.maxes[key] === value) return d;
    return { ...d, maxes: { ...d.maxes, [key]: value }, maxHistory: [...d.maxHistory, { date, key, value }] };
  });
}

function toPerf(key: MaxKey, date: string, load: number, reps: number, rpe: number | undefined, source: LiftPerf["source"], today: string): LiftPerf {
  const p: LiftPerf = { id: uid(), date, key, load, reps, rpe, e1rm: 0, source };
  p.e1rm = Math.round(estimateSet(p, today).e1rm * 10) / 10;
  return p;
}

/** Ajoute des séries puis recale le max sur l'estimation (sans jamais descendre de plus de 5 % d'un coup). */
function addPerfsAndRecalibrate(key: MaxKey, perfs: LiftPerf[], today: string): { from?: number; to?: number } {
  update((d) => ({ ...d, perfs: [...d.perfs, ...perfs] }));
  const d = getData();
  const est = estimateMax(d.perfs, key, today);
  const cur = d.maxes[key];
  if (!est) return {};
  const to = cur ? Math.max(est.value, Math.round(cur * 0.95 * 2) / 2) : est.value;
  if (to !== cur) setTrainingMax(key, to, today);
  return { from: cur, to };
}

type Row = { load: string; reps: string; rpe: string };
const emptyRow = (): Row => ({ load: "", reps: "", rpe: "" });

export default function LiftLab({ liftKey, data, today }: { liftKey: MaxKey; data: AppData; today: string }) {
  const lift = LIFTS.find((l) => l.key === liftKey)!;
  const est = estimateMax(data.perfs, liftKey, today);
  const cur = data.maxes[liftKey];
  const [adding, setAdding] = useState(false);
  const [ai, setAi] = useState(false);
  const [note, setNote] = useState("");
  const [showAll, setShowAll] = useState(false);

  const perfs = data.perfs.filter((p) => p.key === liftKey).sort((a, b) => b.date.localeCompare(a.date) || b.e1rm - a.e1rm);
  const dates = [...new Set(perfs.map((p) => p.date))];
  const shownDates = showAll ? dates : dates.slice(0, 4);

  return (
    <div className="lab">
      <div className="lab-est">
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow">Max théorique</div>
          {est ? (
            <div className="caption muted" style={{ marginTop: 2 }}>
              {fr(est.low)}–{fr(est.high)} kg · confiance {est.confidence} · {est.basedOn} série{est.basedOn > 1 ? "s" : ""}
            </div>
          ) : (
            <div className="caption muted" style={{ marginTop: 2 }}>Ajoute une séance pour le calculer</div>
          )}
        </div>
        <div className="load" style={{ fontSize: 34 }}>{est ? fr(est.value) : "–"}<small>kg</small></div>
      </div>

      {est && cur !== undefined && Math.abs(est.value - cur) >= 1 && (
        <button className="btn small block" style={{ marginTop: 10 }} onClick={() => { setTrainingMax(liftKey, est.value, today); setNote(`Charges recalées sur ${fr(est.value)} kg.`); }}>
          Caler mes charges sur {fr(est.value)} kg (actuellement {fr(cur)} kg)
        </button>
      )}
      {note && <div className="notice" style={{ marginTop: 10 }}>{note}</div>}

      <div className="grid2" style={{ marginTop: 10 }}>
        <button className="btn small" onClick={() => { setAdding((a) => !a); setAi(false); }}>{adding ? "Fermer" : "+ Séance"}</button>
        <button className="btn small" onClick={() => { setAi((a) => !a); setAdding(false); }}>{ai ? "Fermer" : "Coach IA"}</button>
      </div>

      {adding && (
        <SetsForm liftKey={liftKey} today={today} onDone={(msg) => { setAdding(false); setNote(msg); }} />
      )}
      {ai && <AiMax liftKey={liftKey} data={data} today={today} onNote={setNote} />}

      {dates.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div className="eyebrow" style={{ marginBottom: 4 }}>Tes séances de {lift.short}</div>
          {perfs.some((p) => p.note?.startsWith("strict")) && (
            <p className="caption faint" style={{ margin: "0 0 4px" }}>
              SP = strict press. En attendant tes premiers jerks notés, ton S2OH est estimé à strict press ÷ 0,75.
            </p>
          )}
          {shownDates.map((d) => (
            <div key={d} className="lab-day">
              <div className="caption muted lab-date">
                {formatShort(d)}
                {perfs.some((p) => p.date === d && p.source === "strava") && <><br />Strava</>}
                {perfs.some((p) => p.date === d && p.note === "déclaré") && <><br />déclaré</>}
              </div>
              <div className="lab-sets">
                {perfs.filter((p) => p.date === d).map((p) => (
                  <span key={p.id} className="lab-set">
                    {p.note?.startsWith("strict") ? `SP ${p.note.match(/\d+/)?.[0]} × ${p.reps}` : `${fr(p.load)} × ${p.reps}`}{p.rpe ? ` @${fr(p.rpe)}` : ""}
                    <span className="faint"> → {fr(p.e1rm, 0)}</span>
                    <button className="lab-del" aria-label={`Supprimer ${fr(p.load)} × ${p.reps}`}
                      onClick={() => update((x) => ({ ...x, perfs: x.perfs.filter((q) => q.id !== p.id) }))}>×</button>
                  </span>
                ))}
              </div>
            </div>
          ))}
          {dates.length > 4 && (
            <button className="btn small ghost block" style={{ marginTop: 6 }} onClick={() => setShowAll((s) => !s)}>
              {showAll ? "Voir moins" : `Voir les ${dates.length} séances`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function SetsForm({ liftKey, today, onDone }: { liftKey: MaxKey; today: string; onDone: (msg: string) => void }) {
  const [date, setDate] = useState(today);
  const [rows, setRows] = useState<Row[]>([emptyRow(), emptyRow()]);
  const valid = rows.filter((r) => num(r.load) && num(r.reps));
  const set = (i: number, k: keyof Row, v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  function save() {
    if (!valid.length) return;
    const perfs = valid.map((r) => toPerf(liftKey, date, num(r.load)!, Math.round(num(r.reps)!), num(r.rpe), "manuel", today));
    const { from, to } = addPerfsAndRecalibrate(liftKey, perfs, today);
    onDone(to && to !== from
      ? `${perfs.length} série${perfs.length > 1 ? "s" : ""} ajoutée${perfs.length > 1 ? "s" : ""}. Max recalé : ${from ? `${fr(from)} → ` : ""}${fr(to)} kg, toutes tes charges suivent.`
      : `${perfs.length} série${perfs.length > 1 ? "s" : ""} ajoutée${perfs.length > 1 ? "s" : ""}. Ton max ne bouge pas.`);
  }

  return (
    <div className="liftform stack">
      <label className="field">
        <span>Date de la séance</span>
        <input className="input" type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </label>
      <div className="lab-grid caption muted" aria-hidden><span>Charge (kg)</span><span>Reps</span><span>RPE</span></div>
      {rows.map((r, i) => (
        <div key={i} className="lab-grid">
          <input className="input" inputMode="decimal" aria-label={`Série ${i + 1} : charge`} placeholder="kg" value={r.load} onChange={(e) => set(i, "load", e.target.value)} />
          <input className="input" inputMode="numeric" aria-label={`Série ${i + 1} : reps`} placeholder="reps" value={r.reps} onChange={(e) => set(i, "reps", e.target.value)} />
          <select className="input" aria-label={`Série ${i + 1} : RPE`} value={r.rpe} onChange={(e) => set(i, "rpe", e.target.value)}>
            <option value="">?</option>
            {[6, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => <option key={v} value={v}>{fr(v)}</option>)}
          </select>
        </div>
      ))}
      <p className="caption faint" style={{ margin: 0 }}>
        RPE = difficulté : 10 = plus aucune rep possible, 9 = il en restait une, 8 = deux. Laisse « ? » si tu ne sais plus.
      </p>
      <div className="grid2">
        <button className="btn small" type="button" onClick={() => setRows((rs) => [...rs, emptyRow()])}>+ Série</button>
        <button className="btn small primary" type="button" disabled={!valid.length} onClick={save}>Enregistrer</button>
      </div>
    </div>
  );
}

function AiMax({ liftKey, data, today, onNote }: { liftKey: MaxKey; data: AppData; today: string; onNote: (s: string) => void }) {
  const lift = LIFTS.find((l) => l.key === liftKey)!;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [res, setRes] = useState<MaxResult | null>(null);
  const [added, setAdded] = useState(0);

  async function ask() {
    setBusy(true); setError(""); setRes(null);
    try {
      const est = estimateMax(data.perfs, liftKey, today);
      const context = {
        ...buildCoachContext(data, today, today),
        lift_cible: lift.name,
        max_entrainement_actuel: data.maxes[liftKey],
        objectif: data.goals[liftKey],
        estimation_formules: est ? { max: est.value, fourchette: [est.low, est.high], confiance: est.confidence } : null,
        series_connues: data.perfs.filter((p) => p.key === liftKey).slice(-60)
          .map((p) => ({ date: p.date, charge: p.load, reps: p.reps, rpe: p.rpe ?? null, source: p.source })),
      };
      const r = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "max", text: text.trim() || `Estime mon max théorique au ${lift.name} à partir de mes séries.`, context }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "Le coach n'a pas pu répondre.");
      const out = j.result as MaxResult;
      // les séries extraites du texte rejoignent ton historique
      const fresh = out.series.filter((s) => s.charge > 0 && s.reps > 0 && /^\d{4}-\d{2}-\d{2}$/.test(s.date) && s.date <= today)
        .map((s) => toPerf(liftKey, s.date, s.charge, Math.round(s.reps), s.rpe >= 6 ? s.rpe : undefined, "ia", today));
      if (fresh.length) update((d) => ({ ...d, perfs: [...d.perfs, ...fresh] }));
      setAdded(fresh.length);
      setRes(out);
      setText("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="liftform stack">
      <label className="field">
        <span>Raconte ou colle tes séances de {lift.short} (facultatif)</span>
        <textarea className="input" value={text} onChange={(e) => setText(e.target.value)}
          placeholder={`Ex. : le 3 octobre, ${liftKey === "deadlift" ? "deadlift 5 × 3 à 150, la dernière dure" : liftKey === "squat" ? "squat 4 × 5 à 120, il en restait 2" : "push jerk 5 × 2 à 85, propre"}. La semaine d'avant…`} />
      </label>
      <div className="grid2">
        <DictationButton onText={(t) => setText((x) => (x ? `${x} ${t}` : t))} />
        <button className="btn small primary" onClick={ask} disabled={busy}>{busy ? "Analyse…" : "Estimer avec l'IA"}</button>
      </div>
      {error && <div className="notice err">{error}</div>}
      {res && (
        <div className="lab-ai">
          <div className="between">
            <div>
              <div className="eyebrow">Estimation du coach</div>
              <div className="caption muted">{fr(res.basse)}–{fr(res.haute)} kg · confiance {res.confiance}</div>
            </div>
            <div className="load" style={{ fontSize: 34 }}>{fr(res.max_estime)}<small>kg</small></div>
          </div>
          <p className="text-sm" style={{ margin: "10px 0 0" }}>{res.explication}</p>
          <p className="text-sm" style={{ margin: "8px 0 0" }}><b>Prochaine séance :</b> {res.conseil_charge}</p>
          {added > 0 && <p className="caption faint" style={{ margin: "8px 0 0" }}>{added} série{added > 1 ? "s" : ""} tirée{added > 1 ? "s" : ""} de ton texte ajoutée{added > 1 ? "s" : ""} à ton historique.</p>}
          <button className="btn small primary block" style={{ marginTop: 10 }}
            onClick={() => { setTrainingMax(liftKey, Math.round(res.max_estime * 2) / 2, today); onNote(`Charges recalées sur l'estimation du coach : ${fr(res.max_estime)} kg.`); setRes(null); }}>
            Utiliser {fr(res.max_estime)} kg comme max
          </button>
        </div>
      )}
    </div>
  );
}
