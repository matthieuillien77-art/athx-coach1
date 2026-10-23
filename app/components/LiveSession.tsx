"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import type { PlanItem, PlanSession } from "@/lib/program";
import { update } from "@/lib/store";
import type { ItemCheck } from "@/lib/types";
import { IconCheck } from "./Icons";
import { KIND_LABEL, kindColor } from "./SessionCard";
import { isErgo, restOf, setsOf, setTimerOf, workOf } from "@/lib/timing";
import { unlockAudio } from "@/lib/sound";
import ErgoPhoto from "./ErgoPhoto";
import Steps from "./Steps";
import AddExerciseForm, { addExercise, removeExercise } from "./AddExercise";
import RestBar from "./RestBar";
import WorkTimer from "./WorkTimer";

export const itemKey = (si: number, ii: number) => `${si}-${ii}`;

export function checkSummary(c?: ItemCheck): string {
  if (!c?.done) return "";
  const parts: string[] = [];
  if (c.load) parts.push(`${c.load.toLocaleString("fr-FR")} kg`);
  if (c.reps) parts.push(`× ${c.reps}`);
  if (c.rpe) parts.push(`@ RPE ${c.rpe}`);
  if (c.timeS) parts.push(`${Math.floor(c.timeS / 60)}:${String(c.timeS % 60).padStart(2, "0")}`);
  if (c.note) parts.push(c.note);
  return parts.join(" · ").replace(/ · (× |@ )/g, " $1");
}

export function setItemCheck(date: string, key: string, value: ItemCheck | null) {
  update((d) => {
    const day = { ...(d.checks[date] ?? {}) };
    if (value) day[key] = value;
    else delete day[key];
    return { ...d, checks: { ...d.checks, [date]: day } };
  });
}

export default function LiveSession({
  session,
  checks,
}: {
  session: PlanSession;
  checks: Record<string, ItemCheck>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [addAt, setAddAt] = useState<string | null>(null);
  const total = session.sections.reduce((t, s) => t + s.items.length, 0);
  // la séance est repliée à l'arrivée : un tap pour la découvrir (dépliée d'office si elle est commencée)
  const started = Object.values(checks).some((c) => c.done);
  const [shown, setShown] = useState(started);
  const expanded = shown || started;
  const done = Object.values(checks).filter((c) => c.done).length;

  const [rest, setRest] = useState<{ id: number; seconds: number; label: string } | null>(null);
  const setCheck = (key: string, value: ItemCheck | null, item?: PlanItem) => {
    const was = !!checks[key]?.done;
    setItemCheck(session.date, key, value);
    // série cochée : chrono de repos (si l'exercice a un repos prévu ou plusieurs séries)
    if (value?.done && !was && item && session.kind !== "competition"
      && (item.liftKey || setsOf(item) > 1 || /repos|récup/i.test(item.detail))) {
      unlockAudio();
      setRest({ id: Date.now(), seconds: restOf(item), label: `Après : ${item.name}` });
    }
  };

  return (
    <article className="card session" style={{ ["--kind" as string]: kindColor(session.kind) }}>
      <div className={`session-head ${expanded ? "" : "folded"}`} role="button" tabIndex={0} aria-expanded={expanded}
        onClick={() => !started && setShown((v) => !v)}
        onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !started) { e.preventDefault(); setShown((v) => !v); } }}>
        <div className="row" style={{ marginBottom: 10, flexWrap: "wrap" }}>
          <span className="pill">
            <span className="kind-dot" style={{ background: kindColor(session.kind) }} />
            {KIND_LABEL[session.kind]}
          </span>
          {session.durationMin > 0 && <span className="pill">≈ {session.durationMin} min</span>}
          {session.deload && <span className="pill">Semaine allégée</span>}
          {session.custom && <span className="pill accent">Séance du coach</span>}
        </div>
        <h2 className="display">{session.title}</h2>
        <p className="muted" style={{ margin: "8px 0 0", fontSize: 14 }}>{session.focus}</p>
        {total > 0 && session.kind !== "competition" && (
          <div style={{ marginTop: 14 }}>
            <div className="between" style={{ fontSize: 12, marginBottom: 6 }}>
              <span className="muted">{done === total ? "Tout est fait. Bravo." : "Coche au fur et à mesure"}</span>
              <span className="num" style={{ fontSize: 16 }}>{done}/{total}</span>
            </div>
            <div className="progress"><span style={{ width: `${(done / total) * 100}%`, transition: "width .3s" }} /></div>
          </div>
        )}
      </div>

      {!expanded && (
        <button type="button" className="session-reveal" onClick={() => setShown(true)}>
          <ul className="session-outline">
            {session.sections.map((sec, si) => (
              <li key={si}><span>{sec.title}</span><span className="faint">{sec.items.length} exo{sec.items.length > 1 ? "s" : ""}</span></li>
            ))}
          </ul>
          <span className="session-reveal-go">Découvrir la séance <span aria-hidden>▾</span></span>
        </button>
      )}
      {expanded && !started && (
        <button type="button" className="session-fold" onClick={() => setShown(false)}>Replier la séance <span aria-hidden>▴</span></button>
      )}
      {expanded && session.kind !== "competition" && (
        <button type="button" className={`add-toggle ${editing ? "on" : ""}`} onClick={() => { setEditing((v) => !v); setAddAt(null); }}>
          {editing ? "✓ Terminer les ajouts" : "＋ Ajouter un exo dans la séance"}
        </button>
      )}
      {expanded && session.sections.map((sec, si) => (
        <div className="session-block" key={`${sec.title}-${si}`}>
          <div className="eyebrow">{sec.title}</div>
          {sec.items.map((it, ii) => {
            const key = it.key ?? itemKey(si, ii);
            const c = checks[key];
            return (
              <Fragment key={key}>
              <Row
                key={key}
                item={it}
                check={c}
                open={open === key}
                onOpen={() => setOpen(open === key ? null : key)}
                onSave={(v) => { setCheck(key, v, it); setOpen(null); }}
                onPatch={(v) => setCheck(key, v, it)}
                interactive={session.kind !== "competition"}
                onSetEnd={() => { unlockAudio(); setRest({ id: Date.now(), seconds: restOf(it), label: `Après : ${it.name}` }); }}
              />
              {editing && it.added && (
                <button type="button" className="add-remove" onClick={() => removeExercise(session.date, it.added!)}>✕ Retirer « {it.name} »</button>
              )}
              {editing && (addAt === key ? (
                <AddExerciseForm title={`Après « ${it.name} »`} onCancel={() => setAddAt(null)}
                  onAdd={(ex) => { addExercise(session.date, key, ex); setAddAt(null); }} />
              ) : (
                <button type="button" className="add-slot" onClick={() => setAddAt(key)}>＋ Ajouter ici</button>
              ))}
              </Fragment>
            );
          })}
        </div>
      ))}
      {rest && <><RestBar key={rest.id} seconds={rest.seconds} label={rest.label} onClose={() => setRest(null)} /><div style={{ height: 84 }} aria-hidden /></>}
    </article>
  );
}

const tracked_ = (item: PlanItem) => !!item.liftKey;

function Row({
  item, check, open, onOpen, onSave, onPatch, interactive, onSetEnd,
}: {
  onSetEnd: () => void;
  item: PlanItem;
  check?: ItemCheck;
  open: boolean;
  onOpen: () => void;
  onSave: (v: ItemCheck | null) => void;
  onPatch: (v: ItemCheck) => void;
  interactive: boolean;
}) {
  const [timer, setTimer] = useState(false);
  const work = interactive ? workOf(item) : null;
  const setWork = interactive ? setTimerOf(item) : null; // séries de reps, mobilité sans durée
  const multi = tracked_(item) || setsOf(item) > 1;
  const done = !!check?.done;
  const tracked = !!item.liftKey;
  // exercice de force ou de muscu : on peut noter charge et reps (facultatif)
  const loadable = !tracked && !item.testId && !item.warmup && (item.load !== undefined || /×|\bkg\b|reps|max/i.test(item.detail));

  function toggle() {
    if (done) return onSave(null);
    if (tracked) return onOpen();
    onSave({ done: true });
  }

  return (
    <div className={`item live ${done ? "done" : ""}`}>
      <div className="row" style={{ alignItems: "flex-start", gap: 12, minWidth: 0, flex: 1 }}>
        {interactive && (
          <button
            className={`check ${done ? "on" : ""}`}
            onClick={toggle}
            aria-label={done ? `Décocher ${item.name}` : `Cocher ${item.name}`}
            aria-pressed={done}
          >
            {done && <IconCheck size={16} />}
          </button>
        )}
        <div style={{ minWidth: 0, flex: 1 }}>
          <button className="item-tap" onClick={(tracked || loadable) && interactive ? onOpen : toggle} disabled={!interactive}>
            <div className="item-name">
              {item.priority && <span className="prio">Objectif</span>}
              {item.added && <span className="prio added-tag">Ajouté</span>}
              {item.name}
            </div>
            <div className="item-detail">{item.detail}</div>
            {item.steps && <Steps steps={item.steps} />}
            {done && checkSummary(check) && (
              <div className="item-detail" style={{ color: "var(--done)", fontWeight: 600 }}>Fait : {checkSummary(check)}</div>
            )}
            {tracked && interactive && !done && !open && (
              <div className="item-detail" style={{ color: "var(--text)", opacity: 0.7 }}>Touche pour noter ta série</div>
            )}
          </button>
          {item.testId && (
            <Link href={`/tests?t=${item.testId}`} className="btn small" style={{ marginTop: 8 }}>Saisir le résultat</Link>
          )}
          {open && <LiftForm item={item} check={check} onSave={onSave} optional={!tracked} />}
          {interactive && (work || setWork || isErgo(item)) && (
            <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
              {(work || setWork) && !done && (
                <button type="button" className={`btn small ${timer ? "primary" : ""}`} onClick={() => setTimer((t) => !t)}>
                  ⏱ {timer ? "Fermer le chrono" : "Chrono"}
                </button>
              )}
              {isErgo(item) && <ErgoPhoto item={item} onResult={(note) => onPatch({ ...(check ?? {}), done: true, note })} />}
            </div>
          )}
          {timer && setWork && !done && (
            <div style={{ marginTop: 10 }}>
              <WorkTimer work={setWork} compact title="Chrono de série" onDone={() => {
                setTimer(false);
                // série finie : repos s'il en reste, sinon l'exercice est fait
                if (multi || tracked || loadable) onSetEnd(); else onSave({ ...(check ?? {}), done: true });
              }} />
            </div>
          )}
          {timer && work && !done && (
            <div style={{ marginTop: 10 }}>
              <WorkTimer work={work} compact onDone={(timeS) => { setTimer(false); onSave({ ...(check ?? {}), done: true, ...(timeS ? { timeS } : {}) }); }} />
            </div>
          )}
        </div>
      </div>
      {item.load !== undefined && (
        <div className="load">{item.load.toLocaleString("fr-FR")}<small>kg</small></div>
      )}
    </div>
  );
}

export function LiftForm({ item, check, onSave, optional }: {
  item: PlanItem; check?: ItemCheck; onSave: (v: ItemCheck | null) => void; optional?: boolean;
}) {
  const plannedReps = item.reps ?? (Number(item.detail.match(/\d+\s*×\s*(\d+)/)?.[1] ?? "") || undefined);
  const plannedLoad = item.load ?? (Number(item.detail.match(/(\d+(?:[.,]\d+)?)\s*kg/)?.[1]?.replace(",", ".") ?? "") || undefined);
  const [load, setLoad] = useState(String(check?.load ?? plannedLoad ?? ""));
  const [reps, setReps] = useState(String(check?.reps ?? plannedReps ?? ""));
  const [rpe, setRpe] = useState<number | undefined>(check?.rpe);
  const num = (s: string) => {
    const n = Number(s.replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  return (
    <div className="liftform">
      <div className="grid2">
        <label className="field">
          <span>{optional ? "Charge (kg) — vide si poids du corps" : "Charge de ta meilleure série (kg)"}</span>
          <input className="input" inputMode="decimal" value={load} onChange={(e) => setLoad(e.target.value)} />
        </label>
        <label className="field">
          <span>Reps</span>
          <input className="input" inputMode="numeric" value={reps} onChange={(e) => setReps(e.target.value)} />
        </label>
      </div>
      <div className="field" style={{ marginTop: 10 }}>
        <span style={{ display: "block", fontSize: 12, color: "var(--muted)", marginBottom: 6 }}>
          Ressenti de cette série (reps en réserve)
        </span>
        <div className="chips">
          {[
            { v: 6, l: "6", s: "4 en réserve" },
            { v: 7, l: "7", s: "3" },
            { v: 8, l: "8", s: "2" },
            { v: 9, l: "9", s: "1" },
            { v: 10, l: "10", s: "max" },
          ].map((o) => (
            <button key={o.v} className={`chip ${rpe === o.v ? "on" : ""}`} onClick={() => setRpe(o.v)} type="button">
              <b>{o.l}</b>
              <small>{o.s}</small>
            </button>
          ))}
        </div>
      </div>
      <button
        className="btn primary block"
        style={{ marginTop: 12 }}
        onClick={() => onSave({ done: true, load: num(load), reps: num(reps), rpe })}
      >
        Valider l'exercice
      </button>
    </div>
  );
}
