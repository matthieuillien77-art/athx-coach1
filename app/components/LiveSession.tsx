"use client";

import Link from "next/link";
import { Fragment, useState, type ReactNode } from "react";
import { itemKeys } from "@/lib/parts";
import type { PlanItem, PlanSession } from "@/lib/program";
import { update } from "@/lib/store";
import { syncDay } from "@/lib/day-perfs";
import type { ItemCheck } from "@/lib/types";
import { IconCheck } from "./Icons";
import { nbsp } from "@/lib/text";
import { KIND_LABEL, kindColor } from "./SessionCard";
import { chainOf, isErgo, restOf, setsOf, setTimerOf, workOf } from "@/lib/timing";
import { unlockAudio } from "@/lib/sound";
import ErgoPhoto from "./ErgoPhoto";
import Steps from "./Steps";
import EditExerciseForm from "./EditExercise";
import AddExerciseForm, { addExercise, removeExercise } from "./AddExercise";
import { bestSet, plannedLoad, plannedReps, setsSummary } from "@/lib/sets";
import RestBar from "./RestBar";
import WorkTimer from "./WorkTimer";
import { DayModePicker, RpePicker, SetPlanChips } from "./CoachRx";

export const itemKey = (si: number, ii: number) => `${si}-${ii}`;

export function checkSummary(c?: ItemCheck): string {
  if (!c?.done) return "";
  const parts: string[] = [];
  const multi = (c.sets ?? []).filter((x) => x.load || x.reps).length > 1;
  if (multi) parts.push(setsSummary(c.sets));
  else {
    if (c.load) parts.push(`${c.load.toLocaleString("fr-FR")} kg`);
    if (c.reps) parts.push(`× ${c.reps}`);
  }
  if (c.rpe) parts.push(`@ RPE ${c.rpe}`);
  if (c.timeS) parts.push(`${Math.floor(c.timeS / 60)}:${String(c.timeS % 60).padStart(2, "0")}`);
  if (c.note) parts.push(c.note);
  return parts.join(" · ").replace(/ · (× |@ )/g, " $1");
}

export function setItemCheck(date: string, key: string, value: ItemCheck | null) {
  update((d) => {
    const day = { ...(d.checks[date] ?? {}) };
    // fait : ce n'est plus « ne pas faire »
    if (value) day[key] = value.done && value.skipped ? { ...value, skipped: undefined } : value;
    else delete day[key];
    // perfs du jour mises à jour à chaque série : RM, courbes et charges suivantes toujours à jour
    return syncDay({ ...d, checks: { ...d.checks, [date]: day } }, date);
  });
}

/** Réglé : fait, ou laissé de côté exprès. C'est ce qui permet de terminer la séance. */
export const settled = (c?: ItemCheck) => !!(c?.done || c?.skipped);
/** « Ne pas faire » : les séries déjà notées restent. */
export const skipCheck = (c?: ItemCheck): ItemCheck => ({ ...(c ?? {}), done: false, skipped: true });
/** Retour à faire. */
export const unskipCheck = (c?: ItemCheck): ItemCheck | null => (c?.sets?.length ? { ...c, skipped: undefined } : null);

export default function LiveSession({
  session,
  checks,
  embedded,
  locked,
  action,
}: {
  session: PlanSession;
  checks: Record<string, ItemCheck>;
  /** posé dans la carte de la séance (qui porte déjà le titre) : pas de carte dans la carte */
  embedded?: boolean;
  /** séance déjà notée : plus d'option à choisir */
  locked?: boolean;
  /** bouton de lancement, entre l'option du jour et les exercices */
  action?: ReactNode;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [addAt, setAddAt] = useState<string | null>(null);
  const total = session.sections.reduce((t, s) => t + s.items.length, 0);
  // la séance est repliée à l'arrivée : un tap pour la découvrir (dépliée d'office si elle est commencée)
  // (journée en double : seuls les exercices de cette séance comptent)
  const keys = itemKeys(session);
  const done = Object.entries(checks).filter(([k, c]) => c.done && keys.has(k)).length;
  const passed = Object.entries(checks).filter(([k, c]) => c.skipped && keys.has(k)).length;
  const started = done + passed > 0;
  const progress = passed ? `${done} fait${done > 1 ? "s" : ""}, ${passed} laissé${passed > 1 ? "s" : ""} de côté, sur ${total}` : done === total ? "Tout est fait" : `${done} sur ${total} faits`;
  const [shown, setShown] = useState(started);
  // un ou deux exercices : rien à replier
  const short = !!embedded && total <= 2;
  const expanded = shown || started || short || !!locked;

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

  const addToggle = expanded && session.kind !== "competition" && !locked && (
    <button type="button" className={`add-toggle ${editing ? "on" : ""}`} onClick={() => { setEditing((v) => !v); setAddAt(null); }}>
      {editing ? "✓ Terminer les ajouts" : "＋ Ajouter un exo dans la séance"}
    </button>
  );
  const Tag = embedded ? "div" : "article";

  return (
    <Tag className={embedded ? "session v-inplan" : "card session"} style={{ ["--kind" as string]: kindColor(session.kind) }}>
      {!embedded && <div className={`session-head ${expanded ? "" : "folded"}`} role="button" tabIndex={0} aria-expanded={expanded}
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
        <p className="muted" style={{ margin: "8px 0 0", fontSize: 14 }}>{nbsp(session.focus)}</p>
        {total > 0 && session.kind !== "competition" && (
          <div style={{ marginTop: 14 }}>
            <div className="between" style={{ fontSize: 12, marginBottom: 6 }}>
              <span className="muted">{done === total ? "Tout est fait" : "Progression"}</span>
              <span className="num" style={{ fontSize: 16 }}>{done}/{total}</span>
            </div>
            <div className="progress"><span style={{ width: `${((done + passed) / total) * 100}%`, transition: "width .3s" }} /></div>
          </div>
        )}
      </div>}

      {!locked && session.kind !== "competition" && session.kind !== "test" && <div className="mode-wrap"><DayModePicker session={session} /></div>}
      {action}
      {embedded && started && !locked && (
        <div className="v-prog">
          <span>{progress}</span>
          <div className="progress"><span style={{ width: `${((done + passed) / total) * 100}%`, transition: "width .3s" }} /></div>
        </div>
      )}
      {!expanded && (
        <button type="button" className="session-reveal" onClick={() => setShown(true)}>
          <ul className="session-outline">
            {session.sections.map((sec, si) => (
              <li key={si}><span>{sec.title}</span><span className="faint">{sec.items.length} exo{sec.items.length > 1 ? "s" : ""}</span></li>
            ))}
          </ul>
          <span className="session-reveal-go">Voir les exercices <span aria-hidden>▾</span></span>
        </button>
      )}
      {expanded && !started && !short && !locked && (
        <button type="button" className="session-fold" onClick={() => setShown(false)}>Replier la séance <span aria-hidden>▴</span></button>
      )}
      {!embedded && addToggle}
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
                date={locked || session.kind === "competition" ? undefined : session.date}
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
      {embedded && addToggle}
      {rest && <><RestBar key={rest.id} seconds={rest.seconds} label={rest.label} onClose={() => setRest(null)} />{!embedded && <div style={{ height: 84 }} aria-hidden />}</>}
    </Tag>
  );
}

const tracked_ = (item: PlanItem) => !!item.liftKey;

function Row({
  item, check, open, onOpen, onSave, onPatch, interactive, onSetEnd, date,
}: {
  /** séance en cours : « ne pas faire » et « modifier » possibles */
  date?: string;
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
  const [menu, setMenu] = useState<"open" | "edit" | null>(null);
  const work = interactive ? workOf(item) : null;
  const setWork = interactive ? setTimerOf(item) : null; // séries de reps
  const chain = interactive ? chainOf(item) : null; // mobilité en plusieurs mouvements : tout enchaîner
  const multi = tracked_(item) || setsOf(item) > 1;
  const done = !!check?.done;
  const skipped = !done && !!check?.skipped;
  const tracked = !!item.liftKey;
  // exercice de force ou de muscu : on peut noter charge et reps (facultatif)
  const loadable = !tracked && !item.testId && !item.warmup && (!!item.added || item.load !== undefined || /×|\bkg\b|reps|max/i.test(item.detail));

  function toggle() {
    if (done) return onSave(null);
    if (skipped) return onSave(unskipCheck(check));
    if (tracked) return onOpen();
    onSave({ done: true });
  }

  return (
    <div className={`item live ${done ? "done" : ""} ${skipped ? "done skipped" : ""}`}>
      <div className="row" style={{ alignItems: "flex-start", gap: 12, minWidth: 0, flex: 1 }}>
        {interactive && (
          <button
            className={`check ${done ? "on" : ""} ${skipped ? "off" : ""}`}
            onClick={toggle}
            aria-label={done ? `Décocher ${item.name}` : skipped ? `Remettre à faire ${item.name}` : `Cocher ${item.name}`}
            aria-pressed={done}
          >
            {done && <IconCheck size={16} />}{skipped && <span aria-hidden>–</span>}
          </button>
        )}
        <div style={{ minWidth: 0, flex: 1 }}>
          <button className="item-tap" onClick={(tracked || loadable) && interactive && !skipped ? onOpen : toggle} disabled={!interactive}>
            <div className="item-name">
              {item.priority && <span className="prio">Objectif</span>}
              {item.added && <span className="prio added-tag">Ajouté</span>}
              {item.edited && <span className="prio added-tag">Modifié</span>}
              {item.name}
            </div>
            {!skipped && !item.fromDetail && <div className="item-detail">{item.detail}</div>}
            {skipped && <div className="item-detail">Pas fait{check?.sets?.length ? ` en entier : ${setsSummary(check.sets)}` : ""}</div>}
            {!skipped && item.setPlan && !done && <SetPlanChips plan={item.setPlan} done={check?.sets?.length} />}
            {item.extra && !done && !skipped && <div className="rx-extra">En forme : {item.extra}</div>}
            {item.coachNote && !done && !skipped && <div className="coach-note">Coach · {item.coachNote}</div>}
            {done && checkSummary(check) && (
              <div className="item-detail" style={{ color: "var(--done)", fontWeight: 600 }}>Fait : {checkSummary(check)}</div>
            )}
          </button>
          {menu === "open" && !done && !skipped && (
            <div className="item-acts">
              <button type="button" className="btn small" onClick={() => { setMenu(null); setTimer(false); onSave(skipCheck(check)); }}>Ne pas faire</button>
              <button type="button" className="btn small" onClick={() => setMenu("edit")}>Modifier</button>
            </div>
          )}
          {menu === "edit" && date && <EditExerciseForm item={item} date={date} onClose={() => setMenu(null)} />}
          {!skipped && item.steps && <Steps steps={item.steps} timers={interactive && !done && !item.circuit} />}
          {item.testId && !skipped && (
            <Link href={`/tests?t=${item.testId}`} className="btn small" style={{ marginTop: 8 }}>Saisir le résultat</Link>
          )}
          {open && <LiftForm item={item} check={check} onSave={onSave} optional={!tracked} sets={setsOf(item)} />}
          {interactive && !skipped && (work || setWork || chain || isErgo(item)) && (
            <div className="row" style={{ gap: 8, marginTop: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
              {(work || setWork || chain) && !done && (
                <button type="button" className={`btn small ${timer ? "primary" : ""}`} onClick={() => setTimer((t) => !t)}>
                  ⏱ {timer ? "Fermer le chrono" : chain ? "Tout enchaîner" : "Chrono"}
                </button>
              )}
              {isErgo(item) && <ErgoPhoto item={item} onResult={(note, timeS) => onPatch({ ...(check ?? {}), done: true, note, ...(timeS ? { timeS } : {}) })} />}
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
          {timer && (work ?? chain) && !done && (
            <div style={{ marginTop: 10 }}>
              <WorkTimer work={(work ?? chain)!} compact label={item.name}
                onDone={(timeS, note) => { setTimer(false); onSave({ ...(check ?? {}), done: true, ...(timeS ? { timeS } : {}), ...(note ? { note } : {}) }); }} />
            </div>
          )}
        </div>
      </div>
      {item.load !== undefined && !skipped && (
        <div className="load">{item.load.toLocaleString("fr-FR")}<small>kg</small></div>
      )}
      {date && !done && !skipped && (
        <button type="button" className="item-more" aria-expanded={!!menu} aria-label={`Ne pas faire ou modifier ${item.name}`} onClick={() => setMenu(menu ? null : "open")}>
          <i aria-hidden /><i aria-hidden /><i aria-hidden />
        </button>
      )}
      {date && skipped && <button type="button" className="btn small ghost" onClick={toggle}>Remettre</button>}
    </div>
  );
}

export function LiftForm({ item, check, onSave, optional, sets: planned }: {
  item: PlanItem; check?: ItemCheck; onSave: (v: ItemCheck | null) => void; optional?: boolean;
  /** nombre de séries prévues : une ligne par série */
  sets?: number;
}) {
  const pl = plannedLoad(item), pr = plannedReps(item);
  const fmtN = (n?: number) => (n === undefined ? "" : String(n).replace(".", ","));
  const init = check?.sets?.length
    ? check.sets
    : item.setPlan?.length
      ? item.setPlan.map((x) => ({ load: x.load, reps: x.reps }))
      : Array.from({ length: Math.max(1, planned ?? 1) }, () => ({ load: check?.load ?? pl, reps: check?.reps ?? pr }));
  const [rows, setRows] = useState(init.map((r) => ({ load: fmtN(r.load), reps: fmtN(r.reps) })));
  const [rpe, setRpe] = useState<number | undefined>(check?.rpe);
  const num = (s: string) => {
    const n = Number(s.replace(",", "."));
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  const set = (i: number, k: "load" | "reps", v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const multi = rows.length > 1;

  function save() {
    const sets = rows.map((r) => ({ load: num(r.load), reps: num(r.reps) })).filter((x) => x.load || x.reps);
    const best = bestSet(sets);
    onSave({ ...(check ?? {}), done: true, sets: multi ? sets : undefined, load: best?.load, reps: best?.reps, rpe });
  }

  return (
    <div className="liftform">
      {multi ? (
        <div className="setrows">
          <div className="setrow head" aria-hidden><span /><span>kg</span><span>reps</span></div>
          {rows.map((r, i) => (
            <div key={i} className="setrow">
              <span>Série {i + 1}</span>
              <input className="input" inputMode="decimal" aria-label={`Série ${i + 1} : charge`} value={r.load}
                onChange={(e) => set(i, "load", e.target.value)}
                onBlur={() => { if (i === 0 && r.load) setRows((rs) => rs.map((x, j) => (j > 0 && !x.load ? { ...x, load: r.load } : x))); }} />
              <input className="input" inputMode="numeric" aria-label={`Série ${i + 1} : reps`} value={r.reps} onChange={(e) => set(i, "reps", e.target.value)} />
            </div>
          ))}
          <button type="button" className="btn small ghost" onClick={() => setRows((rs) => [...rs, { ...rs[rs.length - 1] }])}>+ Série</button>
        </div>
      ) : (
        <div className="grid2">
          <label className="field">
            <span>{optional ? "Charge (kg)" : "Meilleure série (kg)"}</span>
            <input className="input" inputMode="decimal" value={rows[0].load} onChange={(e) => set(0, "load", e.target.value)} />
          </label>
          <label className="field">
            <span>Reps</span>
            <input className="input" inputMode="numeric" value={rows[0].reps} onChange={(e) => set(0, "reps", e.target.value)} />
          </label>
        </div>
      )}
      <div className="field" style={{ marginTop: 10 }}>
        <span style={{ display: "block", fontSize: 12, color: "var(--muted)", marginBottom: 6 }}>
          RPE{multi ? " de la série la plus dure" : ""}{item.rpeTarget ? ` · visé ${item.rpeTarget >= 10 ? "10" : `${String(item.rpeTarget).replace(".", ",")}–${String(Math.min(10, item.rpeTarget + 1)).replace(".", ",")}`}` : ""}
        </span>
        <RpePicker value={rpe} target={item.rpeTarget} onPick={(v) => setRpe(rpe === v ? undefined : v)} />
      </div>
      <button className="btn primary block" style={{ marginTop: 12 }} onClick={save} disabled={!rpe}>
        {rpe ? "Valider" : "Choisis ton RPE"}
      </button>
      {!rpe && <button type="button" className="btn small ghost block" style={{ marginTop: 6 }} onClick={save}>Valider sans RPE</button>}
    </div>
  );
}
