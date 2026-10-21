"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatShort } from "@/lib/dates";
import { testComp } from "@/lib/program";
import { goalStatus, LIFTS, maxSeries, priorityLift, weeklyStats, type GoalState } from "@/lib/progress";
import { update, useData } from "@/lib/store";
import type { AppData, MaxKey } from "@/lib/types";
import { useToday } from "@/lib/useToday";
import { LiftChart, RpeChart, WeeksChart } from "../components/Charts";
import { weeklyTonnage } from "@/lib/volume";
import { weeklyStreak } from "@/lib/streak";
import { runWeeks } from "@/lib/run-profile";
import { IconChevron, IconLaurel } from "../components/Icons";
import ExerciseList from "../components/ExerciseList";
import FootStats from "../components/FootStats";
import { WeightSection } from "../components/Weight";
import LiftLab from "../components/LiftLab";
import RunCardio, { KmCard } from "../components/RunCardio";
import TopBar from "../components/TopBar";

const STATE: Record<GoalState, { label: string; cls: "now" | "goal" | "down" | "past" }> = {
  "atteint": { label: "Objectif atteint", cls: "goal" },
  "en-avance": { label: "En avance", cls: "now" },
  "dans-les-temps": { label: "Dans les temps", cls: "now" },
  "en-retard": { label: "En retard", cls: "down" },
  "a-mesurer": { label: "À mesurer", cls: "past" },
};

const fr = (n: number, d = 1) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });

type Tab = "salle" | "run";
const TAB_KEY = "sthenos-progres-tab";

export default function ProgresPage() {
  const data = useData();
  const today = useToday();
  const [tab, setTabRaw] = useState<Tab>("salle");
  const touch = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    try { const t = localStorage.getItem(TAB_KEY); if (t === "run" || t === "salle") setTabRaw(t); } catch { /* ignore */ }
  }, []);
  const setTab = (t: Tab) => {
    setTabRaw(t);
    try { localStorage.setItem(TAB_KEY, t); } catch { /* ignore */ }
  };
  if (!today) return <TopBar />;

  const prio = priorityLift(data, today);
  const weeks = weeklyStats(data, today, 12);
  const done = data.sessions.filter((s) => s.source !== "strava").length;
  const last4 = weeks.slice(-4);
  const avg4 = last4.reduce((t, w) => t + w.sessions, 0) / 4;
  const ton = weeklyTonnage(data, today, 12);
  const streak = weeklyStreak(data, today);
  const tonNow = ton[ton.length - 1]?.kg ?? 0;
  const run = runWeeks(data, today, 12);
  const kmNow = (run[run.length - 1]?.km ?? 0) + (run[run.length - 1]?.footKm ?? 0);
  const fmtT = (kg: number) => (kg / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 });

  // glisser à gauche / à droite sur le contenu pour changer d'onglet
  const onTouchStart = (e: React.TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchEnd = (e: React.TouchEvent) => {
    const t0 = touch.current;
    touch.current = null;
    if (!t0 || (e.target as HTMLElement).closest(".chart, input, textarea, .deck")) return;
    const dx = e.changedTouches[0].clientX - t0.x, dy = e.changedTouches[0].clientY - t0.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) setTab(dx < 0 ? "run" : "salle");
  };

  return (
    <div className="progres">
      <TopBar />
      <div className="eyebrow">Progrès</div>
      <h1 className="display" style={{ marginTop: 6 }}>Ta progression</h1>

      <div className="p-tabs" role="tablist" aria-label="Partie des progrès">
        <button role="tab" aria-selected={tab === "salle"} className={`p-tab ${tab === "salle" ? "on" : ""}`} onClick={() => setTab("salle")}
          style={{ ["--k" as string]: "var(--k-force)" }}>
          <span className="eyebrow">Salle &amp; force</span>
          <span className="p-tab-num">{fmtT(tonNow)}<small> t</small></span>
          <span className="caption muted">soulevées cette semaine</span>
          {streak.weeks > 0 && <span className="streak-chip">🔥 {streak.weeks} sem. d&apos;affilée</span>}
        </button>
        <button role="tab" aria-selected={tab === "run"} className={`p-tab ${tab === "run" ? "on" : ""}`} onClick={() => setTab("run")}
          style={{ ["--k" as string]: "var(--k-endurance)" }}>
          <span className="eyebrow">Run</span>
          <span className="p-tab-num">{kmNow.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}<small> km</small></span>
          <span className="caption muted">course + foot cette semaine</span>
        </button>
      </div>
      <div className="p-dots" aria-hidden><i className={tab === "salle" ? "on" : ""} /><i className={tab === "run" ? "on" : ""} /><span>Glisse pour changer</span></div>

      <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} role="tabpanel">
      {tab === "salle" ? (
        <>
          <div className="p-legend" aria-label="Code couleur">
            <span className="p-past-c"><i style={{ background: "var(--p-past)" }} />Passé</span>
            <span className="p-now-c"><i style={{ background: "var(--p-now)" }} />Évolution</span>
            <span className="p-goal-c"><i style={{ background: "var(--p-goal)" }} />Objectif</span>
          </div>

          <h2 className="display section-title">Tes lifts ATHX</h2>
          <div className="stack">
            {LIFTS.map((l) => (
              <LiftCard key={l.key} liftKey={l.key} data={data} today={today} priority={prio === l.key} />
            ))}
          </div>

          <h2 className="display section-title">Haltéro &amp; force</h2>
          <ExerciseList data={data} today={today} />

          <h2 className="display section-title">Régularité</h2>
          <div className="grid2" style={{ marginBottom: 12 }}>
            <div className="count">
              <div className="eyebrow">Séances validées</div>
              <div className="value" style={{ marginTop: 6 }}>{done}</div>
            </div>
            <div className="count">
              <div className="eyebrow">Moyenne / sem. (4 sem.)</div>
              <div className="value" style={{ marginTop: 6 }}>{fr(avg4)}</div>
            </div>
          </div>
          <div className="card">
            <div className="eyebrow" style={{ marginBottom: 8 }}>Séances par semaine · 12 semaines</div>
            <WeeksChart weeks={weeks} />
          </div>
          <div className="card">
            <div className="eyebrow" style={{ marginBottom: 2 }}>Difficulté moyenne (RPE)</div>
            <p className="faint" style={{ fontSize: 12, margin: "0 0 8px" }}>
              La zone rouge (8 à 10) plusieurs semaines de suite, c&apos;est le signal pour lever le pied.
            </p>
            {weeks.some((w) => w.avgRpe !== null) ? <RpeChart weeks={weeks} /> : (
              <p className="muted" style={{ fontSize: 14 }}>Termine tes séances avec ton ressenti pour voir cette courbe.</p>
            )}
          </div>

          <h2 className="display section-title">Poids</h2>
          <WeightSection data={data} today={today} />

          <Ambitions data={data} />
        </>
      ) : (
        <>
          <div style={{ height: 8 }} />
          <KmCard data={data} today={today} />
          <h2 className="display section-title">Course &amp; cardio</h2>
          <RunCardio data={data} today={today} />
          <h2 className="display section-title">Foot</h2>
          <FootStats data={data} today={today} />
        </>
      )}
      </div>

      <div className="grid2" style={{ marginTop: 20 }}>
        <Link href="/journal" className="card between" style={{ margin: 0 }}>
          <div style={{ minWidth: 0 }}>
            <div className="item-name">Journal</div>
            <div className="item-detail">{data.sessions.length} séance{data.sessions.length > 1 ? "s" : ""}</div>
          </div>
          <IconChevron size={18} />
        </Link>
        <Link href="/tests" className="card between" style={{ margin: 0 }}>
          <div style={{ minWidth: 0 }}>
            <div className="item-name">Tests</div>
            <div className="item-detail">{data.tests.length} résultat{data.tests.length > 1 ? "s" : ""}</div>
          </div>
          <IconChevron size={18} />
        </Link>
      </div>
    </div>
  );
}

/** Une couleur par lift. */
const LIFT_HUE: Record<MaxKey, string> = { s2oh: "#9b51e0", squat: "#2f80ed", deadlift: "#e5533d" };

/** Niveau du lift face à l'objectif, façon jeu : bronze, argent, or, élite, objectif atteint. */
function level(current?: number, target?: number) {
  if (!current || !target) return null;
  const p = current / target;
  if (p >= 1) return { id: "win", icon: "🏆", label: "Objectif atteint" };
  if (p >= 0.95) return { id: "elite", icon: "💎", label: "Élite" };
  if (p >= 0.88) return { id: "or", icon: "🥇", label: "Or" };
  if (p >= 0.8) return { id: "argent", icon: "🥈", label: "Argent" };
  return { id: "bronze", icon: "🥉", label: "Bronze" };
}

function LiftCard({ liftKey, data, today, priority }: { liftKey: MaxKey; data: AppData; today: string; priority: boolean }) {
  const lift = LIFTS.find((l) => l.key === liftKey)!;
  const status = goalStatus(data, liftKey, today);
  const goal = data.goals[liftKey];
  const current = data.maxes[liftKey];
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const lvl = level(current, goal?.target);
  // record récent : le dernier max enregistré est le plus haut jamais atteint (moins de 3 semaines)
  const hist = data.maxHistory.filter((h) => h.key === liftKey);
  const lastH = hist[hist.length - 1];
  const record = hist.length >= 2 && lastH && lastH.value >= Math.max(...hist.map((h) => h.value))
    && lastH.value > hist[0].value && (Date.parse(today) - Date.parse(lastH.date)) / 864e5 <= 21;

  return (
    <div className={`card lift-card ${open ? "open" : ""}`} style={{ ["--lift" as string]: LIFT_HUE[liftKey], ...(priority ? { borderColor: "var(--lift)" } : {}) }}>
      <button type="button" className="lift-head" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
      <div className="between" style={{ alignItems: "flex-start" }}>
        <div>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <span className="item-name">{lift.name}</span>
            {lvl && <span className={`lvl lvl-${lvl.id}`}>{lvl.icon} {lvl.label}</span>}
            {priority && <span className="prio" style={{ margin: 0 }}>Priorité</span>}
          </div>
          <div className="faint" style={{ fontSize: 12, marginTop: 2 }}>Max d'entraînement</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div className={`load ${record ? "record" : ""}`} style={{ fontSize: 30 }}>
            {record && <span className="laurel" style={{ marginRight: 6 }} title="Record"><IconLaurel size={22} /></span>}
            {current ? fr(current) : "–"}<small>kg</small>
          </div>
          {goal && <div className="p-goal-c" style={{ fontSize: 12, fontWeight: 700 }}>objectif {fr(goal.target)} kg · {formatShort(goal.date)}</div>}
        </div>
      </div>

      {goal && current && (() => {
        const first = hist[0]?.value ?? current;
        const lo = Math.min(first, current) * 0.9;
        const pct = (v: number) => Math.max(0, Math.min(100, ((v - lo) / (goal.target - lo || 1)) * 100));
        return (
          <>
            <div className="goalbar" aria-hidden>
              <b style={{ width: `${pct(current)}%` }} />
              {first < current && <u style={{ left: `${pct(first)}%` }} />}
              <i />
            </div>
            <div className="goal-meta">
              <span className="p-past-c">départ {fr(first)}</span>
              <span className="p-now-c">{current >= goal.target ? "atteint" : `encore ${fr(goal.target - current)} kg`}</span>
              <span className="p-goal-c">{fr(goal.target)} kg</span>
            </div>
          </>
        );
      })()}

      <div className="lift-foot">
        {status ? <span className={`chip-state ${STATE[status.state].cls}`}>{STATE[status.state].label}</span> : <span />}
        <span className="lift-more">{open ? "Masquer" : "Détails"} <span aria-hidden>{open ? "▴" : "▾"}</span></span>
      </div>
      </button>

      {open && <>
      {status && (
        <div className="row" style={{ marginTop: 10, flexWrap: "wrap", gap: 10 }}>
          {status.state !== "atteint" && status.current && (
            <span className="muted" style={{ fontSize: 12 }}>
              Il faut <b className="p-goal-c">+{fr(status.neededPerWeek)} kg/sem.</b>
              {status.trend !== null && <> · tu fais <b className={status.trend >= 0 ? "p-now-c" : "p-down-c"}>{status.trend >= 0 ? "+" : ""}{fr(status.trend)} kg/sem.</b></>}
            </span>
          )}
        </div>
      )}
      {status && status.neededPct > 1.2 && status.state !== "atteint" && (
        <div className="notice warn" style={{ marginTop: 10 }}>
          Objectif très ambitieux : plus de 1 % de progression par semaine. Faisable en début de prépa, rare ensuite.
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        {current || maxSeries(data, liftKey).length ? (
          <LiftChart points={maxSeries(data, liftKey)} today={today} current={current} goal={goal} />
        ) : (
          <p className="muted" style={{ fontSize: 14, margin: 0 }}>Fais le test Strength ou renseigne ton max pour voir ta courbe.</p>
        )}
      </div>

      <LiftLab liftKey={liftKey} data={data} today={today} />

      {editing ? (
        <GoalForm liftKey={liftKey} data={data} onDone={() => setEditing(false)} />
      ) : (
        <button className="btn small block" style={{ marginTop: 12 }} onClick={() => setEditing(true)}>
          {goal ? "Modifier l'objectif ou le max" : "Fixer un objectif"}
        </button>
      )}
      </>}
    </div>
  );
}

function GoalForm({ liftKey, data, onDone }: { liftKey: MaxKey; data: AppData; onDone: () => void }) {
  const g = data.goals[liftKey];
  const [target, setTarget] = useState(String(g?.target ?? ""));
  const [when, setWhen] = useState<"paris" | "madrid" | "autre">(
    !g || g.date === data.settings.madridDate ? "madrid" : g.date === testComp(data)?.date ? "paris" : "autre",
  );
  const [custom, setCustom] = useState(g?.date ?? data.settings.madridDate);
  const [max, setMax] = useState(String(data.maxes[liftKey] ?? ""));
  const num = (s: string) => { const n = Number(s.replace(",", ".")); return n > 0 ? n : undefined; };

  function save() {
    const date = when === "paris" ? testComp(data)?.date ?? data.settings.madridDate : when === "madrid" ? data.settings.madridDate : custom;
    const t = num(target);
    const m = num(max);
    const today = new Date().toISOString().slice(0, 10);
    update((d) => {
      const goals = { ...d.goals };
      if (t) goals[liftKey] = { target: t, date };
      else delete goals[liftKey];
      const maxes = { ...d.maxes };
      let maxHistory = d.maxHistory;
      if (m && m !== d.maxes[liftKey]) {
        maxes[liftKey] = m;
        maxHistory = [...maxHistory, { date: today, key: liftKey, value: m }];
      }
      const mark = `goal:${liftKey}`;
      const deleted = (d.deleted ?? []).filter((x) => x !== mark);
      return { ...d, goals, maxes, maxHistory, deleted: t ? deleted : [...deleted, mark] };
    });
    onDone();
  }

  return (
    <div className="liftform stack">
      <div className="grid2">
        <label className="field">
          <span>Objectif 1RM (kg)</span>
          <input className="input" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="ex. 110" />
        </label>
        <label className="field">
          <span>Max actuel (kg)</span>
          <input className="input" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} />
        </label>
      </div>
      <div className="seg">
        {(testComp(data) ? (["paris", "madrid", "autre"] as const) : (["madrid", "autre"] as const)).map((w) => (
          <button key={w} className={when === w ? "on" : ""} onClick={() => setWhen(w)} type="button">
            {w === "paris" ? testComp(data)?.name : w === "madrid" ? "Madrid" : "Autre date"}
          </button>
        ))}
      </div>
      {when === "autre" && (
        <input className="input" type="date" value={custom} onChange={(e) => e.target.value && setCustom(e.target.value)} />
      )}
      <div className="grid2">
        <button className="btn small ghost" onClick={onDone} type="button">Annuler</button>
        <button className="btn small primary" onClick={save} type="button">Enregistrer</button>
      </div>
    </div>
  );
}

function Ambitions({ data }: { data: AppData }) {
  const [text, setText] = useState(data.ambitions);
  const [saved, setSaved] = useState(false);
  useEffect(() => setText(data.ambitions), [data.ambitions]);
  return (
    <>
      <h2 className="display section-title">Ce que je veux travailler</h2>
      <div className="card stack">
        <p className="muted" style={{ fontSize: 14, margin: 0 }}>
          Tes envies et tes priorités (ex. « progresser au SkiErg », « plus de gym le samedi », « genou fragile »).
          Le coach IA en tient compte dans chacune de ses réponses.
        </p>
        <textarea className="input" style={{ minHeight: 100 }} value={text}
          onChange={(e) => { setText(e.target.value); setSaved(false); }} />
        <button className="btn small" disabled={text === data.ambitions}
          onClick={() => { update((d) => ({ ...d, ambitions: text.trim() })); setSaved(true); }}>
          {saved ? "Enregistré" : "Enregistrer"}
        </button>
      </div>
    </>
  );
}
