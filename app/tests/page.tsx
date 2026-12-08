"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { roundTo, warmupLadder } from "@/lib/calc";
import { estimateSet } from "@/lib/estimate";
import { formatShort } from "@/lib/dates";
import { update, uid, useData } from "@/lib/store";
import { TESTS, formatValue, parseTime, testById, type TestDef } from "@/lib/tests";
import type { AppData, MaxKey, TestResult } from "@/lib/types";
import { useQueryParam, useToday } from "@/lib/useToday";
import TopBar from "../components/TopBar";

/** Combien il en restait sur le meilleur essai : un max facile vaut plus que la charge soulevée. */
const RESERVE: { rpe: number; label: string }[] = [
  { rpe: 10, label: "Rien, c'était mon max" },
  { rpe: 9, label: "Encore 1 rep" },
  { rpe: 8, label: "Encore 2 reps" },
  { rpe: 7, label: "3 ou plus" },
];

/** 1RM d'un résultat de test de max, d'après la charge, les reps et ce qu'il restait (table RPE). */
function testOneRm(load: number, reps: number, rpe: number | undefined, key: MaxKey, date: string): number {
  const e = estimateSet({ id: "", date, key, load, reps, rpe: rpe ?? 10, e1rm: 0, source: "test" }, date).e1rm;
  return Math.max(load, Math.round(e * 2) / 2);
}

const MAX_LABEL: Record<MaxKey, string> = { s2oh: "S2OH", squat: "Back squat", deadlift: "Deadlift" };

function resultsFor(data: AppData, id: string): TestResult[] {
  return data.tests.filter((t) => t.testId === id).sort((a, b) => b.date.localeCompare(a.date));
}

function best(def: TestDef, list: TestResult[]): TestResult | undefined {
  return [...list].sort((a, b) => (def.better === "higher" ? b.value - a.value : a.value - b.value))[0];
}

/** Charge visée au prochain test : dernier résultat + 2,5 kg, ou dérivée du 1RM estimé. */
function nextTarget(def: TestDef, data: AppData, list: TestResult[]): number | undefined {
  if (!def.max) return undefined;
  if (list[0]) return list[0].value + 2.5;
  const m = data.maxes[def.max.key];
  return m ? roundTo(m / (1 + (def.max.reps > 1 ? def.max.reps / 30 : 0))) : undefined;
}

export default function TestsPage() {
  const data = useData();
  const today = useToday();
  const focus = useQueryParam("t");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    if (focus && testById(focus)) {
      setOpen(focus);
      setTimeout(() => document.getElementById(`test-${focus}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    }
  }, [focus]);

  const families = [...new Set(TESTS.map((t) => t.family))];

  return (
    <>
      <TopBar />
      <Link href="/progres" className="eyebrow back">‹ Progrès · Tests</Link>
      <h1 className="display" style={{ marginTop: 6 }}>Tes chiffres</h1>

      <div className="grid3" style={{ marginTop: 16 }}>
        {(Object.keys(MAX_LABEL) as MaxKey[]).map((k) => (
          <div key={k} className="count">
            <div className="eyebrow">{MAX_LABEL[k]}</div>
            <div className="value" style={{ marginTop: 6 }}>
              {data.maxes[k] ? Math.round(data.maxes[k]!) : "–"}
              <small className="muted" style={{ fontSize: 14, marginLeft: 2 }}>kg</small>
            </div>
            <div className="faint" style={{ fontSize: 12 }}>1RM estimé</div>
          </div>
        ))}
      </div>
      <p className="faint" style={{ fontSize: 12, margin: "8px 0 0" }}>
        Ces maxima pilotent toutes les charges du programme. Ils se mettent à jour à chaque test de max et après chaque séance de force notée.
      </p>

      {families.map((fam) => (
        <section key={fam}>
          <h2 className="display section-title">{fam}</h2>
          <div className="stack">
            {TESTS.filter((t) => t.family === fam).map((def) => (
              <TestCard
                key={def.id}
                def={def}
                data={data}
                today={today}
                open={open === def.id}
                onToggle={() => setOpen((o) => (o === def.id ? null : def.id))}
              />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function TestCard({ def, data, today, open, onToggle }: {
  def: TestDef; data: AppData; today: string | null; open: boolean; onToggle: () => void;
}) {
  const list = resultsFor(data, def.id);
  const first = list[list.length - 1];
  const last = list[0];
  const top = best(def, list);
  const target = nextTarget(def, data, list);
  const [value, setValue] = useState("");
  const [date, setDate] = useState(today ?? "");
  const [note, setNote] = useState("");
  const [rpe, setRpe] = useState(10);
  const [error, setError] = useState("");

  useEffect(() => { if (today && !date) setDate(today); }, [today, date]);

  const delta = first && last && first !== last ? last.value - first.value : 0;
  const improved = def.better === "higher" ? delta > 0 : delta < 0;

  function save() {
    const v = def.unit === "time" ? parseTime(value) : Number(value.replace(",", "."));
    if (!v || v <= 0 || (def.unit === "score" && v > 5)) {
      setError(def.unit === "time" ? "Format attendu : 12:34" : "Valeur invalide");
      return;
    }
    const result: TestResult = { id: uid(), date, testId: def.id, value: v, note: note.trim() || undefined, rpe: def.max ? rpe : undefined };
    update((d) => {
      const tests = [...d.tests, result];
      const maxes = { ...d.maxes };
      let { maxHistory, perfs } = d;
      if (def.max) {
        const key = def.max.key;
        const latest = tests.filter((t) => t.testId === def.id).sort((a, b) => b.date.localeCompare(a.date))[0];
        // le test fait foi, même s'il baisse le max ; un essai facile compte pour plus que la charge
        maxes[key] = testOneRm(latest.value, def.max.reps, latest.rpe, key, latest.date);
        maxHistory = [...maxHistory, { date: latest.date, key, value: maxes[key]! }];
        perfs = [...perfs, { id: uid(), date, key, load: v, reps: def.max.reps, rpe, e1rm: testOneRm(v, def.max.reps, rpe, key, date), source: "test" as const }];
      }
      return { ...d, tests, maxes, maxHistory, perfs };
    });
    setValue(""); setNote(""); setRpe(10); setError("");
  }

  function remove(id: string) {
    if (!confirm("Supprimer ce résultat ?")) return;
    update((d) => ({ ...d, tests: d.tests.filter((t) => t.id !== id), deleted: [...(d.deleted ?? []), `t:${id}`] }));
  }

  return (
    <div id={`test-${def.id}`} className="card" style={open ? { borderColor: "var(--accent)" } : undefined}>
      <button onClick={onToggle} style={{ all: "unset", cursor: "pointer", display: "block", width: "100%" }} aria-expanded={open}>
        <div className="between">
          <div style={{ minWidth: 0 }}>
            <div className="item-name">{def.name}</div>
            <div className="item-detail">
              {last ? `Dernier : ${formatValue(last.value, def.unit)} · ${formatShort(last.date)}` : "Pas encore testé"}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="load" style={{ color: top ? "var(--accent)" : "var(--faint)" }}>
              {top ? formatValue(top.value, def.unit) : null}
            </div>
            {delta !== 0 && (
              <div style={{ fontSize: 12, fontWeight: 600, color: improved ? "var(--accent)" : "var(--danger)" }}>
                {delta > 0 ? "+" : "−"}{def.unit === "time" ? formatValue(Math.abs(delta), "time") : Math.abs(Math.round(delta * 10) / 10)}
                {def.unit === "kg" || def.unit === "m" || def.unit === "cm" ? ` ${def.unit}` : ""} depuis le début
              </div>
            )}
          </div>
        </div>
      </button>

      {open && (
        <div style={{ marginTop: 14 }} className="stack">
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>{def.protocol}</p>
          {def.targets && (
            <div className="row" style={{ flexWrap: "wrap", gap: 6 }}>
              <span className="pill">Objectif compétition test : {def.targets.paris}</span>
              <span className="pill">Madrid : {def.targets.madrid}</span>
            </div>
          )}
          {target && def.max && (
            <div className="notice">
              Montée conseillée vers {target.toLocaleString("fr-FR")} kg ({def.max.reps}RM) :{" "}
              <b style={{ color: "var(--text)" }}>{warmupLadder(target).map((v) => v.toLocaleString("fr-FR")).join(" → ")} kg</b>
            </div>
          )}
          <div className="grid2">
            <label className="field">
              <span>Résultat ({def.unit === "time" ? "mm:ss" : def.unit === "score" ? "sur 5" : def.unit})</span>
              <input
                className="input"
                inputMode={def.unit === "time" ? "text" : "decimal"}
                placeholder={def.unit === "time" ? "12:34" : ""}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </label>
            <label className="field">
              <span>Date</span>
              <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
          {def.max && (
            <fieldset className="reserve">
              <legend>Sur ton meilleur essai, il t&apos;en restait combien ?</legend>
              <div className="reason-chips">
                {RESERVE.map((r) => (
                  <button key={r.rpe} type="button" className={`pill ${rpe === r.rpe ? "on" : ""}`} aria-pressed={rpe === r.rpe} onClick={() => setRpe(r.rpe)}>
                    {r.label}
                  </button>
                ))}
              </div>
              {value && Number(value.replace(",", ".")) > 0 && (
                <p className="caption muted" style={{ margin: "8px 0 0" }}>
                  Ton max sera calé sur{" "}
                  <b style={{ color: "var(--text)" }}>
                    {testOneRm(Number(value.replace(",", ".")), def.max.reps, rpe, def.max.key, date || today || "").toLocaleString("fr-FR")} kg
                  </b>
                  {rpe < 10 ? " : un essai qui n'était pas ton max vaut plus que la charge soulevée." : "."}
                </p>
              )}
            </fieldset>
          )}
          <label className="field">
            <span>Note (optionnel)</span>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Sensations, temps de passage…" />
          </label>
          {error && <div className="notice err">{error}</div>}
          <button className="btn primary block" onClick={save} disabled={!value || !date}>Enregistrer</button>

          {list.length > 0 && (
            <div>
              <div className="eyebrow" style={{ marginTop: 6 }}>Historique</div>
              {list.map((r) => (
                <div key={r.id} className="item" style={{ alignItems: "center" }}>
                  <div>
                    <div className="num" style={{ fontSize: 22 }}>{formatValue(r.value, def.unit)}</div>
                    <div className="item-detail">{formatShort(r.date)}{r.note ? ` · ${r.note}` : ""}</div>
                  </div>
                  <button className="btn small ghost danger" onClick={() => remove(r.id)} aria-label="Supprimer">✕</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
