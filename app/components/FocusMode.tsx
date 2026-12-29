"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PlanItem, PlanSession } from "@/lib/program";
import type { ItemCheck, SetEntry } from "@/lib/types";
import { IconCheck, IconChevron, IconClose } from "./Icons";
import EditExerciseForm from "./EditExercise";
import { checkSummary, itemKey, LiftForm, setItemCheck, settled, skipCheck, unskipCheck } from "./LiveSession";
import { go as beepGo, tick, unlockAudio } from "@/lib/sound";
import { chainOf, isErgo, mmss, restOf, setsOf, setTimerOf, workOf } from "@/lib/timing";
import { bestSet, loadStep, plannedLoad, plannedReps, withSet } from "@/lib/sets";
import ErgoPhoto from "./ErgoPhoto";
import WorkTimer from "./WorkTimer";
import Steps from "./Steps";
import AddExerciseForm, { addExercise } from "./AddExercise";
import { loadLive, saveLive } from "@/lib/live";
import { RpeAsk, SetPlanChips } from "./CoachRx";

type Flat = { key: string; section: string; item: PlanItem };

const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
const num = (s: string) => { const n = Number(s.replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : undefined; };

/** Exercice à charge : on note chaque série (charge et reps), modifiable à la fin de la série. */
function isWeighted(item: PlanItem, work: unknown) {
  if (item.warmup || item.testId || work || item.steps?.length) return false;
  if (item.liftKey || item.load !== undefined) return true;
  const d = item.detail.replace(/(?:repos|récup)\w*\s*:?\s*\d+\s*(?:s|sec|min)\b/gi, "");
  if (/\d+\s*(?:s|sec|min)\b/i.test(d)) return false;
  return !!item.added || /\bkg\b|[×x]\s*\d|reps/i.test(item.detail);
}

export default function FocusMode({
  session, checks, onClose, onFinish,
}: {
  session: PlanSession;
  checks: Record<string, ItemCheck>;
  onClose: () => void;
  onFinish: () => void;
}) {
  const flat: Flat[] = useMemo(
    () => session.sections.flatMap((sec, si) => sec.items.map((item, ii) => ({ key: item.key ?? itemKey(si, ii), section: sec.title, item }))),
    [session],
  );
  const firstTodo = Math.max(0, flat.findIndex((f) => !settled(checks[f.key])));
  // reprise après avoir quitté l'app : même exercice, même série, repos qui a continué de tourner
  const [saved] = useState(() => loadLive(session.date, session.part ?? null));
  const [idx, setIdx] = useState(saved ? Math.min(saved.idx, flat.length - 1) : firstTodo);
  const [setsDone, setSetsDone] = useState<Record<string, number>>(saved?.setsDone ?? {});
  const [restEnd, setRestEnd] = useState<number | null>(saved?.restEnd && saved.restEnd > Date.now() - 60_000 ? saved.restEnd : null);
  const [restLen, setRestLen] = useState(saved?.restLen ?? 0);
  useEffect(() => { saveLive({ date: session.date, part: session.part, idx, restEnd, restLen, setsDone }); }, [session.date, session.part, idx, restEnd, restLen, setsDone]);
  const [now, setNow] = useState(() => Date.now());
  const [form, setForm] = useState(false);
  /** fin d'exercice : on demande le RPE (valeur de l'exo en attente) */
  const [ask, setAsk] = useState<{ key: string; value: ItemCheck } | null>(null);
  const [adding, setAdding] = useState(false);
  const [modifying, setModifying] = useState(false);
  const [setChrono, setSetChrono] = useState(false);
  const [chain, setChain] = useState(false);
  /** charge et reps de la prochaine série, par exercice */
  const [draft, setDraft] = useState<Record<string, SetEntry>>({});
  /** série en cours de correction (touchée dans la liste, ou « Corriger » pendant le repos) */
  const [editSet, setEditSet] = useState<{ key: string; i: number } | null>(null);
  /** dernière série notée : rappelée pendant le repos, avec « Corriger » */
  const [lastDone, setLastDone] = useState<{ key: string; i: number } | null>(null);
  /** dernière validation, annulable un moment (série tapée par erreur) */
  const [undo, setUndo] = useState<{ key: string; set: boolean; setIndex?: number; completed: boolean; label: string } | null>(null);
  // reste visible pendant le repos, puis 20 s
  useEffect(() => {
    if (!undo || restEnd !== null) return;
    const t = setTimeout(() => setUndo(null), 20_000);
    return () => clearTimeout(t);
  }, [undo, restEnd]);
  const pendingKey = useRef<string | null>(null);
  // « Modifier » : la série à corriger est ramenée à l'écran
  useEffect(() => {
    if (!editSet) return;
    const t = setTimeout(() => document.querySelector(".focus .setedit")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
    return () => clearTimeout(t);
  }, [editSet]);
  // nouvel exercice : chronos repliés
  useEffect(() => { setSetChrono(false); setChain(false); setModifying(false); }, [idx]);
  // petit écran : le repos qui démarre est ramené dans le champ de vision
  useEffect(() => {
    if (restEnd === null) return;
    const t = setTimeout(() => document.querySelector(".focus .rest")?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
    return () => clearTimeout(t);
  }, [restEnd === null]); // eslint-disable-line react-hooks/exhaustive-deps
  const returnTo = useRef<string | null>(null);
  // l'exo ajouté apparaît dans la liste au rendu suivant : on va dessus
  useEffect(() => {
    if (!pendingKey.current) return;
    const i = flat.findIndex((f) => f.key === pendingKey.current);
    if (i >= 0) { setIdx(i); pendingKey.current = null; }
  }, [flat]);
  const touchX = useRef<number | null>(null);

  // écran allumé pendant la séance
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    (document.activeElement as HTMLElement | null)?.blur?.();
    const ask = () => { nav.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {}); };
    ask();
    // l'iPhone relâche le verrou quand on quitte l'app : on le reprend au retour
    const back = () => { if (document.visibilityState === "visible") { ask(); setNow(Date.now()); } };
    document.addEventListener("visibilitychange", back);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("visibilitychange", back); void lock?.release().catch(() => {}); document.body.style.overflow = ""; };
  }, []);

  useEffect(() => {
    if (restEnd === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [restEnd]);

  const remaining = restEnd === null ? 0 : Math.ceil((restEnd - now) / 1000);
  // décompte sonore de fin de repos : bip à 3, 2, 1 puis bip long
  const buzzed = useRef(false);
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (restEnd === null) return;
    if (remaining <= 3 && remaining >= 1 && lastTick.current !== remaining) { lastTick.current = remaining; tick(); }
    if (remaining <= 0 && !buzzed.current) { buzzed.current = true; beepGo(); }
  }, [remaining, restEnd]);

  const cur = flat[idx];
  const allDone = flat.every((f) => settled(checks[f.key]));
  if (!cur) return null;

  const check = checks[cur.key];
  const done = !!check?.done;
  const skipped = !done && !!check?.skipped;
  /** réglé : plus rien à lancer sur cet exercice */
  const off = done || skipped;
  const sets = setsOf(cur.item);
  const setN = done ? sets : Math.min(Math.max(setsDone[cur.key] ?? 0, check?.sets?.length ?? 0), sets);
  const tracked = !!cur.item.liftKey;
  const work = workOf(cur.item);
  const chained = chainOf(cur.item);
  const weighted = isWeighted(cur.item, work);
  const hasRest = /repos|récup/i.test(cur.item.detail);
  const doneSets = (check?.sets ?? []).slice(0, Math.max(setN, check?.sets?.length ?? 0));
  const last = doneSets[doneSets.length - 1];
  // prochaine série : ce que tu as réglé (garde ses valeurs d'une série à l'autre), sinon la charge de la dernière série et les reps prévues
  // avec un plan série par série (charges qui montent, option du jour) : la série prévue ; si tu as monté
  // la charge à la main sur la série d'avant, on garde ton écart sur les suivantes
  const planned = cur.item.setPlan?.[Math.min(setN, (cur.item.setPlan?.length ?? 1) - 1)];
  const prevPlanned = setN > 0 ? cur.item.setPlan?.[setN - 1] : undefined;
  const bump = last?.load && prevPlanned?.load ? last.load - prevPlanned.load : 0;
  const next: SetEntry = draft[cur.key]
    ?? (planned ? { load: planned.load !== undefined ? planned.load + (bump > 0 ? bump : 0) : last?.load, reps: planned.reps }
      : last ? { load: last.load, reps: plannedReps(cur.item) ?? last.reps } : { load: check?.load ?? plannedLoad(cur.item), reps: check?.reps ?? plannedReps(cur.item) });
  const setNext = (v: SetEntry) => setDraft((d) => ({ ...d, [cur.key]: v }));

  const go = (d: number) => {
    setForm(false);
    setAsk(null);
    setEditSet(null);
    setLastDone(null);
    setUndo(null);
    setIdx((i) => Math.min(flat.length - 1, Math.max(0, i + d)));
  };
  const startRest = (sec: number) => {
    unlockAudio();
    buzzed.current = false;
    lastTick.current = null;
    setRestLen(sec);
    setNow(Date.now());
    setRestEnd(Date.now() + sec * 1000);
  };
  const complete = (value: ItemCheck, rest?: number) => {
    setItemCheck(session.date, cur.key, value);
    setForm(false);
    // exo ajouté entre deux séries : on revient finir les séries de l'exo d'avant
    const back = returnTo.current && returnTo.current !== cur.key ? flat.findIndex((f) => f.key === returnTo.current && !settled(checks[f.key])) : -1;
    returnTo.current = null;
    let nx = back >= 0 ? back : flat.findIndex((f, i) => i > idx && !settled(checks[f.key]) && f.key !== cur.key);
    if (nx < 0) nx = flat.findIndex((f) => !settled(checks[f.key]) && f.key !== cur.key);
    if (nx >= 0) {
      setIdx(nx);
      if (rest) startRest(rest);
    }
  };

  function setDone() {
    unlockAudio();
    const n = setN + 1;
    let value: ItemCheck = { ...(check ?? { done: false }) };
    if (weighted) {
      value = withSet(check, n - 1, { ...next });
      setItemCheck(session.date, cur.key, value);
      setLastDone({ key: cur.key, i: n - 1 });
      setEditSet(null);
    }
    setUndo({ key: cur.key, set: true, setIndex: weighted ? n - 1 : undefined, completed: n >= sets && !tracked, label: `Série ${n} validée` });
    setSetsDone((s) => ({ ...s, [cur.key]: n }));
    if (n < sets) return startRest(restOf(cur.item));
    if (weighted) return setAsk({ key: cur.key, value });
    if (tracked) return setForm(true);
    complete({ ...value, done: true }, restOf(cur.item));
  }

  function itemDone() {
    unlockAudio();
    if (tracked) {
      if (weighted && !check?.sets?.length) {
        const v = withSet(check, 0, { ...next });
        setItemCheck(session.date, cur.key, v);
        setUndo({ key: cur.key, set: true, setIndex: 0, completed: false, label: "Série validée" });
        return setAsk({ key: cur.key, value: v });
      }
      return setForm(true);
    }
    let value: ItemCheck = { ...(check ?? { done: false }) };
    if (weighted) {
      value = withSet(check, 0, { ...next });
      setItemCheck(session.date, cur.key, value);
      setLastDone({ key: cur.key, i: 0 }); setEditSet(null);
      setUndo({ key: cur.key, set: true, setIndex: 0, completed: false, label: `${cur.item.name} : série validée` });
      return setAsk({ key: cur.key, value });
    }
    setUndo({ key: cur.key, set: weighted, setIndex: weighted ? 0 : undefined, completed: true, label: `${cur.item.name} validé` });
    complete({ ...value, done: true }, hasRest || sets > 1 ? restOf(cur.item) : undefined);
  }

  /** « Ne pas faire » : l'exercice est réglé sans être compté, on passe au suivant. */
  function skip() {
    setAsk(null); setEditSet(null); setLastDone(null); setModifying(false); setRestEnd(null);
    setUndo({ key: cur.key, set: false, completed: true, label: `${cur.item.name} : pas fait` });
    complete(skipCheck(check));
  }

  /** Annule la dernière validation : la série (ou l'exo) redevient à faire, le repos s'arrête, on revient dessus. */
  function undoLast() {
    const u = undo;
    if (!u) return;
    const c = checks[u.key];
    let v: ItemCheck | null = c ? { ...c } : null;
    if (v && u.setIndex !== undefined && v.sets?.length) {
      const kept = v.sets.slice(0, u.setIndex);
      const best = bestSet(kept);
      v = { ...v, sets: kept, load: best?.load, reps: best?.reps };
    }
    if (v && u.completed) { v.done = false; delete v.timeS; delete v.note; delete v.skipped; }
    if (v && !v.done && !v.sets?.length) v = null;
    setItemCheck(session.date, u.key, v);
    if (u.set) setSetsDone((x) => ({ ...x, [u.key]: Math.max(0, (x[u.key] ?? 1) - 1) }));
    setRestEnd(null);
    setLastDone(null);
    setEditSet(null);
    setForm(false);
    setAsk(null);
    const i = flat.findIndex((f) => f.key === u.key);
    if (i >= 0) setIdx(i);
    setUndo(null);
  }

  const editing = editSet ? { ...editSet, item: flat.find((f) => f.key === editSet.key)?.item, check: checks[editSet.key] } : null;

  return (
    <div
      className="focus"
      role="dialog"
      aria-modal="true"
      aria-label="Mode focus"
      onTouchStart={(e) => { touchX.current = (e.target as HTMLElement).closest("input, textarea, .stepper") ? null : e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touchX.current === null || form) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 70) go(dx < 0 ? 1 : -1);
      }}
    >
      <div className="focus-inner">
        <div className="between">
          <span className="eyebrow">{idx + 1} / {flat.length} · {cur.section}</span>
          <button className="icon-btn" onClick={onClose} aria-label="Quitter le mode focus"><IconClose size={20} /></button>
        </div>
        <div className="focus-dots" style={{ marginTop: 10 }} aria-hidden>
          {flat.map((f, i) => (
            <i key={f.key} className={i === idx ? "cur" : checks[f.key]?.done ? "done" : checks[f.key]?.skipped ? "skip" : ""} />
          ))}
        </div>

        <div className="focus-body" key={cur.key}>
          {cur.item.priority && <span className="prio" style={{ alignSelf: "flex-start" }}>Objectif</span>}
          <h2 className="focus-name">{cur.item.name}</h2>
          {!cur.item.fromDetail && <div className="focus-detail">{cur.item.detail}</div>}
          {cur.item.steps && !chain && <Steps steps={cur.item.steps} big timers={!off && !cur.item.circuit} />}
          {cur.item.testId && (
            <Link href={`/tests?t=${cur.item.testId}`} className="btn small" style={{ marginTop: 12, alignSelf: "flex-start" }}>
              Saisir le résultat
            </Link>
          )}

          {/* charge de la prochaine série : modifiable */}
          {weighted && !off && !form && !ask ? (
            <div className="setpanel">
              <div className="setpanel-head">
                <span className="eyebrow">{sets > 1 ? `Série ${Math.min(setN + 1, sets)} / ${sets}` : "Ta série"}</span>
                {sets > 1 && (
                  <span className="set-dots" aria-label={`Série ${setN} sur ${sets}`}>
                    {Array.from({ length: sets }, (_, i) => <i key={i} className={i < setN ? "on" : i === setN ? "cur" : ""} />)}
                  </span>
                )}
              </div>
              <div className="setpanel-row">
                <Stepper big label="kg" value={next.load} step={loadStep(next.load)} onChange={(load) => setNext({ ...next, load })} />
                <Stepper label="reps" value={next.reps} step={1} onChange={(reps) => setNext({ ...next, reps })} />
              </div>
              {cur.item.setPlan && <SetPlanChips plan={cur.item.setPlan} done={setN} />}
              {planned?.load && next.load !== undefined && next.load !== planned.load && (
                <div className="caption muted" style={{ marginTop: 4 }}>Prévu : {fr(planned.load)} kg × {planned.reps}</div>
              )}
              {cur.item.coachNote && setN === 0 && <div className="coach-note">Coach · {cur.item.coachNote}</div>}
              {cur.item.extra && setN >= sets - 1 && <div className="rx-extra">En forme : {cur.item.extra}</div>}
              {doneSets.length > 0 && (
                <div className="setchips" aria-label="Séries faites">
                  {doneSets.map((s, i) => (
                    <button key={i} type="button" className={`setchip ${editSet?.key === cur.key && editSet.i === i ? "on" : ""}`}
                      onClick={() => setEditSet(editSet?.key === cur.key && editSet.i === i ? null : { key: cur.key, i })}>
                      <small>S{i + 1}</small>{s.load ? fr(s.load) : "–"}{s.reps ? <em>×{s.reps}</em> : null}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : cur.item.load !== undefined ? (
            <div className="focus-load">{fr(cur.item.load)}<small>kg</small></div>
          ) : null}
          {!weighted && sets > 1 && (
            <div className="row" style={{ marginTop: 16, gap: 6 }} aria-label={`Série ${setN} sur ${sets}`}>
              {Array.from({ length: sets }, (_, i) => (
                <span key={i} className="kind-dot" style={{ width: 14, height: 14, background: i < setN ? "var(--ok)" : "var(--line)" }} />
              ))}
              <span className="muted" style={{ marginLeft: 6, fontSize: 14 }}>Série {Math.min(setN + 1, sets)} / {sets}</span>
            </div>
          )}
          {done && (
            <div className="focus-done">
              <IconCheck size={16} /> Fait{checkSummary(check) ? ` : ${checkSummary(check)}` : ""}
            </div>
          )}

          {skipped && (
            <div className="focus-skipped">
              <span>Pas fait</span>
              <button type="button" className="btn small" onClick={() => { setUndo(null); setItemCheck(session.date, cur.key, unskipCheck(check)); }}>Remettre à faire</button>
            </div>
          )}
          {modifying && !off && (
            <EditExerciseForm key={cur.key} item={cur.item} date={session.date} onClose={() => {
              setModifying(false);
              // la nouvelle charge remplace celle qui était réglée
              setDraft((d) => { const n = { ...d }; delete n[cur.key]; return n; });
            }} />
          )}

          {/* correction d'une série : la dernière faite (pendant le repos) ou celle touchée */}
          {editing?.item && editing.check?.sets?.[editing.i] && !form && (
            <SetEdit
              title={`Série ${editing.i + 1}${editing.key !== cur.key ? ` · ${editing.item.name}` : ""}`}
              entry={editing.check.sets[editing.i]}
              onChange={(e) => {
                setItemCheck(session.date, editing.key, { ...withSet(editing.check, editing.i, e), done: !!editing.check?.done, rpe: editing.check?.rpe });
                // la série suivante part de la charge corrigée (les reps prévues ne bougent pas)
                if (editing.key === cur.key && editing.i === doneSets.length - 1) setNext({ ...next, load: e.load });
              }}
              onClose={() => setEditSet(null)}
            />
          )}

          {work && !off && restEnd === null && (
            <div style={{ marginTop: 16 }}>
              <WorkTimer key={cur.key} work={work} label={cur.item.name}
                onDone={(timeS, note) => { setUndo({ key: cur.key, set: false, completed: true, label: `${cur.item.name} validé` }); complete({ ...(check ?? {}), done: true, ...(timeS ? { timeS } : {}), ...(note ? { note } : {}) }, hasRest ? restOf(cur.item) : undefined); }} />
            </div>
          )}
          {chained && !off && restEnd === null && (
            chain ? (
              <div style={{ marginTop: 16 }}>
                <WorkTimer key={`${cur.key}-chain`} work={chained} label={cur.item.name}
                  onDone={() => { setChain(false); setUndo({ key: cur.key, set: false, completed: true, label: `${cur.item.name} validé` }); complete({ ...(check ?? {}), done: true }, hasRest ? restOf(cur.item) : undefined); }} />
                <button type="button" className="btn small ghost" style={{ marginTop: 8 }} onClick={() => setChain(false)}>Voir les mouvements</button>
              </div>
            ) : (
              <button type="button" className="btn small" style={{ marginTop: 12, alignSelf: "flex-start" }} onClick={() => setChain(true)}>⏱ Tout enchaîner</button>
            )
          )}
          {!work && setTimerOf(cur.item) && !off && restEnd === null && !form && !ask && (
            setChrono ? (
              <div style={{ marginTop: 16 }}>
                <WorkTimer key={`${cur.key}-${setN}`} work={setTimerOf(cur.item)!} title="Chrono de série"
                  onDone={() => { setSetChrono(false); if (sets > 1) setDone(); else itemDone(); }} />
              </div>
            ) : (
              <button type="button" className="btn small ghost" style={{ marginTop: 12, alignSelf: "flex-start" }} onClick={() => setSetChrono(true)}>⏱ Chrono</button>
            )
          )}
          {isErgo(cur.item) && !skipped && (
            <div style={{ marginTop: 12 }}>
              <ErgoPhoto key={cur.key} item={cur.item} block
                onResult={(note, timeS) => setItemCheck(session.date, cur.key, { ...(checks[cur.key] ?? {}), done: true, note, ...(timeS ? { timeS } : {}) })} />
            </div>
          )}

          {restEnd !== null && (
            <div className={`rest ${remaining <= 0 ? "over" : ""}`} aria-live="polite">
              <div className="between">
                <span className="eyebrow">{remaining > 0 ? "Repos" : "C'est reparti"}</span>
                <button className="btn small ghost" onClick={() => setRestEnd(null)}>Passer</button>
              </div>
              <div className="between" style={{ marginTop: 4 }}>
                <span className="num">{remaining > 0 ? mmss(remaining) : `+${mmss(-remaining)}`}</span>
                <div className="row" style={{ gap: 6 }}>
                  <button className="btn small" onClick={() => setRestEnd((e) => (e ?? Date.now()) - 15000)} aria-label="Retirer 15 secondes">−15</button>
                  <button className="btn small" onClick={() => setRestEnd((e) => (e ?? Date.now()) + 15000)} aria-label="Ajouter 15 secondes">+15</button>
                </div>
              </div>
              <div className="progress" style={{ marginTop: 10 }}>
                <span style={{ width: `${Math.max(0, Math.min(100, (remaining / (restLen || 1)) * 100))}%` }} />
              </div>
            </div>
          )}

          {!form && adding && (
            <AddExerciseForm title={sets > 1 && setN > 0 && setN < sets ? "Ajouter un exo entre deux séries" : "Ajouter un exo après celui-ci"}
              onCancel={() => setAdding(false)}
              onAdd={(ex) => {
                if (setN > 0 && setN < sets) returnTo.current = cur.key;
                pendingKey.current = addExercise(session.date, cur.key, ex); setAdding(false); setRestEnd(null);
              }} />
          )}

          {ask && ask.key === cur.key && !form && (
            <RpeAsk item={cur.item}
              onPick={(rpe) => { const v = { ...(checks[cur.key] ?? ask.value), done: true, rpe }; setAsk(null); setUndo({ key: cur.key, set: false, completed: true, label: `${cur.item.name} validé · RPE ${fr(rpe)}` }); complete(v, restOf(cur.item)); }}
              onSkip={() => { const v = { ...(checks[cur.key] ?? ask.value), done: true }; setAsk(null); complete(v, restOf(cur.item)); }} />
          )}

          {form && (
            <LiftForm
              item={cur.item}
              check={check}
              optional={!tracked}
              sets={sets}
              onSave={(v) => { if (!v) return setForm(false); setUndo({ key: cur.key, set: false, completed: true, label: `${cur.item.name} validé` }); complete(v, restOf(cur.item)); }}
            />
          )}
        </div>

        {undo && (() => {
          const e = undo.setIndex !== undefined ? checks[undo.key]?.sets?.[undo.setIndex] : undefined;
          const editingThis = editSet?.key === undo.key && editSet.i === undo.setIndex;
          return (
            <div className="undo-line" role="status">
              <span>{undo.label}{e && (e.load || e.reps) ? ` : ${e.load ? `${fr(e.load)} kg` : ""}${e.reps ? ` × ${e.reps}` : ""}` : ""}</span>
              {e && !editingThis && <button type="button" onClick={() => setEditSet({ key: undo.key, i: undo.setIndex! })}>Modifier</button>}
              <button type="button" onClick={undoLast}>Annuler</button>
            </div>
          );
        })()}
        {!form && !ask && !modifying && (
          <div className="stack">
            {allDone ? (
              <button className="btn primary block" onClick={onFinish}>Terminer la séance</button>
            ) : skipped ? (
              <button className="btn primary block" onClick={() => complete(check!)}>Exercice suivant</button>
            ) : done ? (
              <button className="btn block" onClick={() => setItemCheck(session.date, cur.key, null)}>Décocher</button>
            ) : sets > 1 && setN >= sets ? (
              <button className="btn primary block focus-go" onClick={() => (weighted ? setAsk({ key: cur.key, value: { ...(check ?? { done: false }) } }) : tracked ? setForm(true) : complete({ ...(check ?? {}), done: true }, restOf(cur.item)))}>
                Valider l&apos;exo
              </button>
            ) : sets > 1 ? (
              <button className="btn primary block focus-go" onClick={setDone}>
                Série {setN + 1} faite{weighted && next.load ? ` · ${fr(next.load)} kg` : ""}
              </button>
            ) : (
              <button className="btn primary block focus-go" onClick={itemDone}>
                {tracked ? "Noter ma série" : "Fait"}
              </button>
            )}
            {!off && (
              <div className="focus-alt">
                <button type="button" className="btn" onClick={skip}>Ne pas faire</button>
                <button type="button" className="btn" onClick={() => { setAdding(false); setModifying(true); }}>Modifier</button>
              </div>
            )}
            <div className="focus-nav">
              <button className="btn" onClick={() => go(-1)} disabled={idx === 0} aria-label="Précédent"><IconChevron dir="left" size={18} /> Préc.</button>
              <button className={`btn add-now ${adding ? "on" : ""}`} onClick={() => setAdding((v) => !v)} aria-label="Ajouter un exo">＋ Exo</button>
              <button className="btn" onClick={() => go(1)} disabled={idx === flat.length - 1} aria-label="Suivant">Suiv. <IconChevron size={18} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** − valeur + : la valeur se tape aussi au clavier. */
function Stepper({ value, step, onChange, label, big }: {
  value?: number; step: number; onChange: (v: number | undefined) => void; label: string; big?: boolean;
}) {
  const [text, setText] = useState(value === undefined ? "" : fr(value));
  useEffect(() => { setText(value === undefined ? "" : fr(value)); }, [value]);
  const bump = (d: number) => onChange(Math.max(0, Math.round(((value ?? 0) + d) * 100) / 100) || undefined);
  return (
    <div className={`stepper ${big ? "big" : ""}`}>
      <button type="button" aria-label={`${label} −${fr(step)}`} onClick={() => bump(-step)}>−</button>
      <label>
        <input inputMode="decimal" value={text} placeholder="–" aria-label={label}
          style={{ width: `${Math.max(2, text.length) + 0.3}ch` }}
          onChange={(e) => setText(e.target.value)} onBlur={() => onChange(num(text))}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
        <small>{label}</small>
      </label>
      <button type="button" aria-label={`${label} +${fr(step)}`} onClick={() => bump(step)}>+</button>
    </div>
  );
}

/** Corriger une série déjà faite : charge et reps. */
function SetEdit({ title, entry, onChange, onClose }: { title: string; entry: SetEntry; onChange: (e: SetEntry) => void; onClose: () => void }) {
  return (
    <div className="setedit">
      <div className="between">
        <span className="eyebrow">{title} · à corriger ?</span>
        <button type="button" className="btn small ghost" onClick={onClose}>OK</button>
      </div>
      <div className="setpanel-row">
        <Stepper label="kg" value={entry.load} step={loadStep(entry.load)} onChange={(load) => onChange({ ...entry, load })} />
        <Stepper label="reps" value={entry.reps} step={1} onChange={(reps) => onChange({ ...entry, reps })} />
      </div>
    </div>
  );
}

