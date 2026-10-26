"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PlanItem, PlanSession } from "@/lib/program";
import type { ItemCheck } from "@/lib/types";
import { IconCheck, IconChevron, IconClose } from "./Icons";
import { checkSummary, itemKey, LiftForm, setItemCheck } from "./LiveSession";
import { go as beepGo, tick, unlockAudio } from "@/lib/sound";
import { isErgo, mmss, restOf, setsOf, workOf } from "@/lib/timing";
import ErgoPhoto from "./ErgoPhoto";
import WorkTimer from "./WorkTimer";
import Steps from "./Steps";
import AddExerciseForm, { addExercise } from "./AddExercise";
import { loadLive, saveLive } from "@/lib/live";
import { setTimerOf } from "@/lib/timing";

type Flat = { key: string; section: string; item: PlanItem };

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
  const firstTodo = Math.max(0, flat.findIndex((f) => !checks[f.key]?.done));
  // reprise après avoir quitté l'app : même exercice, même série, repos qui a continué de tourner
  const [saved] = useState(() => loadLive(session.date));
  const [idx, setIdx] = useState(saved ? Math.min(saved.idx, flat.length - 1) : firstTodo);
  const [setsDone, setSetsDone] = useState<Record<string, number>>(saved?.setsDone ?? {});
  const [restEnd, setRestEnd] = useState<number | null>(saved?.restEnd && saved.restEnd > Date.now() - 60_000 ? saved.restEnd : null);
  const [restLen, setRestLen] = useState(saved?.restLen ?? 0);
  useEffect(() => { saveLive({ date: session.date, idx, restEnd, restLen, setsDone }); }, [session.date, idx, restEnd, restLen, setsDone]);
  const [now, setNow] = useState(() => Date.now());
  const [form, setForm] = useState(false);
  const [adding, setAdding] = useState(false);
  const [setChrono, setSetChrono] = useState(false);
  const pendingKey = useRef<string | null>(null);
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
  const allDone = flat.every((f) => checks[f.key]?.done);
  if (!cur) return null;

  const check = checks[cur.key];
  const done = !!check?.done;
  const sets = setsOf(cur.item);
  const setN = done ? sets : Math.min(setsDone[cur.key] ?? 0, sets);
  const tracked = !!cur.item.liftKey;

  const go = (d: number) => {
    setForm(false);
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
    // le prochain exo à faire après celui-ci, sinon un exo laissé en route plus haut (ex. après un exo ajouté entre deux séries)
    // exo ajouté entre deux séries : on revient finir les séries de l'exo d'avant
    const back = returnTo.current && returnTo.current !== cur.key ? flat.findIndex((f) => f.key === returnTo.current && !checks[f.key]?.done) : -1;
    returnTo.current = null;
    let next = back >= 0 ? back : flat.findIndex((f, i) => i > idx && !checks[f.key]?.done && f.key !== cur.key);
    if (next < 0) next = flat.findIndex((f) => !checks[f.key]?.done && f.key !== cur.key);
    if (next >= 0) {
      setIdx(next);
      if (rest) startRest(rest);
    }
  };
  const work = workOf(cur.item);
  // charge et reps notables sur tout exercice de muscu (hors lifts suivis, notés à la fin)
  const loadable = !cur.item.liftKey && !cur.item.testId && !cur.item.warmup && !work && !cur.item.steps?.length
    && !/\d+\s*(?:s|sec|min)\b/i.test(cur.item.detail.replace(/(?:repos|récup)\w*\s*:?\s*\d+\s*(?:s|sec|min)\b/gi, "")) && (!!cur.item.added || cur.item.load !== undefined || /×|\bkg\b|reps/i.test(cur.item.detail));
  const hasRest = /repos|récup/i.test(cur.item.detail);

  function setDone() {
    unlockAudio();
    const n = setN + 1;
    setSetsDone((s) => ({ ...s, [cur.key]: n }));
    if (n < sets) return startRest(restOf(cur.item));
    if (tracked) return setForm(true);
    complete({ ...(check ?? {}), done: true }, restOf(cur.item));
  }

  function itemDone() {
    unlockAudio();
    if (tracked) return setForm(true);
    complete({ ...(check ?? {}), done: true }, hasRest || sets > 1 ? restOf(cur.item) : undefined);
  }

  return (
    <div
      className="focus"
      role="dialog"
      aria-modal="true"
      aria-label="Mode focus"
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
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
            <i key={f.key} className={i === idx ? "cur" : checks[f.key]?.done ? "done" : ""} />
          ))}
        </div>

        <div className="focus-body" key={cur.key}>
          {cur.item.priority && <span className="prio" style={{ alignSelf: "flex-start" }}>Objectif</span>}
          <h2 className="focus-name">{cur.item.name}</h2>
          {!cur.item.steps?.length && <div className="focus-detail">{cur.item.detail}</div>}
          {cur.item.steps && <Steps steps={cur.item.steps} big timers={!done && !cur.item.circuit} />}
          {cur.item.testId && (
            <Link href={`/tests?t=${cur.item.testId}`} className="btn small" style={{ marginTop: 12, alignSelf: "flex-start" }}>
              Saisir le résultat
            </Link>
          )}
          {cur.item.load !== undefined && (
            <div className="focus-load">{cur.item.load.toLocaleString("fr-FR")}<small>kg</small></div>
          )}
          {sets > 1 && (
            <div className="row" style={{ marginTop: 16, gap: 6 }} aria-label={`Série ${setN} sur ${sets}`}>
              {Array.from({ length: sets }, (_, i) => (
                <span key={i} className="kind-dot" style={{ width: 14, height: 14, background: i < setN ? "var(--accent-fill)" : "var(--line)" }} />
              ))}
              <span className="muted" style={{ marginLeft: 6, fontSize: 14 }}>Série {Math.min(setN + 1, sets)} / {sets}</span>
            </div>
          )}
          {done && (
            <div style={{ marginTop: 14, color: "var(--accent)", fontWeight: 600 }}>
              <IconCheck size={16} /> Fait{checkSummary(check) ? ` : ${checkSummary(check)}` : ""}
            </div>
          )}

          {work && !done && restEnd === null && (
            <div style={{ marginTop: 16 }}>
              <WorkTimer key={cur.key} work={work}
                onDone={(timeS) => complete({ ...(check ?? {}), done: true, ...(timeS ? { timeS } : {}) }, hasRest ? restOf(cur.item) : undefined)} />
            </div>
          )}
          {loadable && !done && !form && (
            <QuickLoad key={cur.key} item={cur.item} check={check}
              onChange={(v) => setItemCheck(session.date, cur.key, { ...(checks[cur.key] ?? {}), ...v, done: !!checks[cur.key]?.done })} />
          )}
          {!work && setTimerOf(cur.item) && !done && restEnd === null && !form && (
            setChrono ? (
              <div style={{ marginTop: 16 }}>
                <WorkTimer key={`${cur.key}-${setN}`} work={setTimerOf(cur.item)!} title="Chrono de série"
                  onDone={() => { setSetChrono(false); if (sets > 1) setDone(); else itemDone(); }} />
              </div>
            ) : (
              <button type="button" className="btn small ghost" style={{ marginTop: 12, alignSelf: "flex-start" }} onClick={() => setSetChrono(true)}>⏱ Chrono</button>
            )
          )}
          {isErgo(cur.item) && (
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

          {form && (
            <LiftForm
              item={cur.item}
              check={check}
              optional={!tracked}
              onSave={(v) => (v ? complete(v, restOf(cur.item)) : setForm(false))}
            />
          )}
        </div>

        {!form && (
          <div className="stack">
            {allDone ? (
              <button className="btn primary block" onClick={onFinish}>Terminer la séance</button>
            ) : done ? (
              <button className="btn block" onClick={() => setItemCheck(session.date, cur.key, null)}>Décocher</button>
            ) : sets > 1 ? (
              <button className="btn primary block" style={{ minHeight: 64, fontSize: 22 }} onClick={setDone}>
                Série {setN + 1} faite
              </button>
            ) : (
              <button className="btn primary block" style={{ minHeight: 64, fontSize: 22 }} onClick={itemDone}>
                {tracked ? "Noter ma série" : "Fait"}
              </button>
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

/** Charge et reps de l'exercice, notées en deux champs (pré-remplis avec le prévu). */
function QuickLoad({ item, check, onChange }: { item: PlanItem; check?: ItemCheck; onChange: (v: { load?: number; reps?: number }) => void }) {
  const plannedReps = item.reps ?? (Number(item.detail.match(/\d+\s*×\s*(\d+)/)?.[1] ?? "") || undefined);
  const plannedLoad = item.load ?? (Number(item.detail.match(/(\d+(?:[.,]\d+)?)\s*kg/)?.[1]?.replace(",", ".") ?? "") || undefined);
  const [load, setLoad] = useState(String(check?.load ?? plannedLoad ?? ""));
  const [reps, setReps] = useState(String(check?.reps ?? plannedReps ?? ""));
  const num = (s: string) => { const n = Number(s.replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : undefined; };
  const push = (l: string, r: string) => onChange({ load: num(l), reps: num(r) });
  return (
    <div className="quickload">
      <label><input className="input" inputMode="decimal" placeholder="—" value={load}
        onChange={(e) => setLoad(e.target.value)} onBlur={() => push(load, reps)} /><span>kg</span></label>
      <label><input className="input" inputMode="numeric" placeholder="—" value={reps}
        onChange={(e) => setReps(e.target.value)} onBlur={() => push(load, reps)} /><span>reps</span></label>
    </div>
  );
}
