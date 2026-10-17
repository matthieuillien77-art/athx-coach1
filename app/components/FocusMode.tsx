"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { PlanItem, PlanSession } from "@/lib/program";
import type { ItemCheck } from "@/lib/types";
import { IconCheck, IconChevron, IconClose } from "./Icons";
import { checkSummary, itemKey, LiftForm, setItemCheck } from "./LiveSession";

type Flat = { key: string; section: string; item: PlanItem };

/** Nombre de séries prévu : champ sets, sinon « 5 × 3 » dans le détail. */
function setsOf(item: PlanItem): number {
  if (item.sets) return item.sets;
  const m = item.detail.match(/(\d+)\s*×\s*\d+/);
  const n = m ? Number(m[1]) : 1;
  return n >= 2 && n <= 12 ? n : 1;
}

/** Repos entre séries : lu dans le détail (« repos 90 s », « récup 2 min »), sinon selon la charge. */
function restOf(item: PlanItem): number {
  const m = item.detail.match(/(?:repos|récup)\s*(\d+)\s*(s|min|')/i);
  if (m) return Number(m[1]) * (m[2] === "s" ? 1 : 60);
  if (item.liftKey || (item.reps !== undefined && item.reps <= 5)) return 150;
  return 90;
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

export default function FocusMode({
  session, checks, onClose, onFinish,
}: {
  session: PlanSession;
  checks: Record<string, ItemCheck>;
  onClose: () => void;
  onFinish: () => void;
}) {
  const flat: Flat[] = useMemo(
    () => session.sections.flatMap((sec, si) => sec.items.map((item, ii) => ({ key: itemKey(si, ii), section: sec.title, item }))),
    [session],
  );
  const firstTodo = Math.max(0, flat.findIndex((f) => !checks[f.key]?.done));
  const [idx, setIdx] = useState(firstTodo);
  const [setsDone, setSetsDone] = useState<Record<string, number>>({});
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [restLen, setRestLen] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [form, setForm] = useState(false);
  const touchX = useRef<number | null>(null);

  // écran allumé pendant la séance
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {});
    document.body.style.overflow = "hidden";
    return () => { void lock?.release().catch(() => {}); document.body.style.overflow = ""; };
  }, []);

  useEffect(() => {
    if (restEnd === null) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [restEnd]);

  const remaining = restEnd === null ? 0 : Math.ceil((restEnd - now) / 1000);
  const buzzed = useRef(false);
  useEffect(() => {
    if (restEnd !== null && remaining <= 0 && !buzzed.current) {
      buzzed.current = true;
      try { navigator.vibrate?.([200, 100, 200]); } catch {}
    }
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
    buzzed.current = false;
    setRestLen(sec);
    setNow(Date.now());
    setRestEnd(Date.now() + sec * 1000);
  };
  const complete = (value: ItemCheck) => {
    setItemCheck(session.date, cur.key, value);
    setForm(false);
    const next = flat.findIndex((f, i) => i > idx && !checks[f.key]?.done);
    if (next >= 0) setIdx(next);
  };

  function setDone() {
    const n = setN + 1;
    setSetsDone((s) => ({ ...s, [cur.key]: n }));
    if (n < sets) return startRest(restOf(cur.item));
    if (tracked) return setForm(true);
    complete({ ...(check ?? {}), done: true });
    if (idx < flat.length - 1) startRest(restOf(cur.item));
  }

  function itemDone() {
    if (tracked) return setForm(true);
    complete({ ...(check ?? {}), done: true });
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

        <div className="focus-body">
          {cur.item.priority && <span className="prio" style={{ alignSelf: "flex-start" }}>Objectif</span>}
          <h2 className="focus-name">{cur.item.name}</h2>
          <div className="focus-detail">{cur.item.detail}</div>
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

          {form && (
            <LiftForm
              item={cur.item}
              check={check}
              optional={!tracked}
              onSave={(v) => (v ? complete(v) : setForm(false))}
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
            <div className="grid2">
              <button className="btn" onClick={() => go(-1)} disabled={idx === 0}><IconChevron dir="left" size={18} /> Précédent</button>
              <button className="btn" onClick={() => go(1)} disabled={idx === flat.length - 1}>Suivant <IconChevron size={18} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
