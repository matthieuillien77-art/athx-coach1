"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatLong } from "@/lib/dates";
import { blockWeeks, sessionFor } from "@/lib/program";
import { update, useData } from "@/lib/store";
import { useQueryParam, useToday } from "@/lib/useToday";
import FinishSheet from "../components/FinishSheet";
import FocusMode from "../components/FocusMode";
import { IconCheck } from "../components/Icons";
import HoldButton from "../components/HoldButton";
import { KIND_LABEL, kindColor } from "../components/SessionCard";
import LiveSession from "../components/LiveSession";
import LogSheet from "../components/LogSheet";
import StravaDayCard, { type StravaPrefill } from "../components/StravaDayCard";
import TopBar from "../components/TopBar";
import DayOptions from "../components/DayOptions";
import CoachPanel from "../components/CoachPanel";
import AltPicker from "../components/AltPicker";
import StravaWrite from "../components/StravaWrite";
import type { CoachMode } from "@/lib/types";
import { clearLive, loadLive } from "@/lib/live";
import FootMatch from "../components/FootMatch";
import { isFoot } from "@/lib/foot";
import { isPart, itemKeys, nextPart, PART_LABEL, partLog, partSession } from "@/lib/parts";
import { markDone, targetOf } from "@/lib/strava-link";
import type { PartId, PlanSession } from "@/lib/program";
import type { ItemCheck, SessionLog } from "@/lib/types";

/** Une séance de la journée : la journée entière, ou le matin / le soir d'une journée en double. */
type Slot = PartId | "jour";

export default function SeancePage() {
  const data = useData();
  const today = useToday();
  const dateParam = useQueryParam("date");
  const focusParam = useQueryParam("focus");
  const finishParam = useQueryParam("finish");
  const partParam = useQueryParam("part");
  const [sheet, setSheet] = useState(false);
  // séance ouverte en mode focus / en train d'être terminée (« auto » : la prochaine à faire)
  const [finish, setFinish] = useState<Slot | "auto" | null>(null);
  const [focus, setFocus] = useState<Slot | "auto" | null>(null);
  const [prefill, setPrefill] = useState<StravaPrefill | undefined>();
  const [coach, setCoach] = useState<CoachMode | null>(null);
  const [alt, setAlt] = useState(false);
  const [write, setWrite] = useState(false);
  const [more, setMore] = useState(false);

  useEffect(() => { if (focusParam === "1") setFocus(isPart(partParam) ? partParam : "auto"); }, [focusParam, partParam]);
  // « Je l'ai faite » depuis l'accueil : on arrive directement sur le ressenti
  useEffect(() => { if (finishParam === "1") setFinish("auto"); }, [finishParam]);
  const coachParam = useQueryParam("coach");
  useEffect(() => { if (coachParam === "seance" || coachParam === "question" || coachParam === "idee") setCoach(coachParam); }, [coachParam]);
  // séance en cours quand tu as quitté l'app : on rouvre le mode focus là où tu étais
  useEffect(() => {
    if (!today) return;
    const d = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today;
    const l = loadLive(d);
    if (l) setFocus(l.part ?? "jour");
  }, [today, dateParam]);

  if (!today) return <TopBar />;

  const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today;
  const day = sessionFor(data, date);
  // journée en double : la séance du matin puis celle du soir, l'une sous l'autre ; chacune se lance,
  // se termine et se relie à Strava à part
  const slots: Slot[] = day.parts?.length ? day.parts.map((p) => p.id) : ["jour"];
  const planOf = (s: Slot) => (s === "jour" ? day : partSession(day, s));
  const logOf = (s: Slot) => partLog(data, date, day, s === "jour" ? undefined : s);
  const pending = (day.parts?.length ? nextPart(data, date, day) : undefined) ?? slots[0];
  const resolve = (s: Slot | "auto") => (s === "auto" ? pending : s);
  const next = planOf(pending);
  const nextLog = logOf(pending);
  const anyLogged = slots.some((s) => !!logOf(s));
  const checks = data.checks[date] ?? {};

  const strava = data.sessions.filter((s) => s.date === date && s.source === "strava")
    .sort((a, b) => (a.strava?.time ?? "").localeCompare(b.strava?.time ?? ""));
  const footGame = strava.filter(isFoot).sort((a, b) => b.strava!.movingTimeS - a.strava!.movingTimeS)[0];
  const training = day.kind !== "competition";

  // activités Strava déjà rattachées : à quelle séance
  const links = new Map<number, string>();
  if (day.parts?.length) day.parts.forEach((p) => {
    const id = logOf(p.id)?.stravaId;
    if (id) links.set(id, `Séance du ${PART_LABEL[p.id].toLowerCase()}`);
  });
  const allLinked = slots.every((s) => !!logOf(s)?.stravaId);

  // « Changer » : modifier, reporter (DayOptions) et dicter restent visibles, le reste est derrière « Plus d'options »
  const rows: Row[] = training && !day.skipped ? [
    ...(!anyLogged ? [{ label: alt ? "Garder la séance prévue" : "Faire une autre séance à la place", act: () => { setAlt((v) => !v); setCoach(null); } }] : []),
    { label: "Ajouter une photo", sub: "écran du rameur, tableau", act: () => {}, href: `/seance?coach=seance&photo=1${date !== today ? `&date=${date}` : ""}` },
    { label: "Saisir les séries à la main", sub: next.part ? `séance du ${PART_LABEL[next.part].toLowerCase()}` : undefined, act: () => setSheet(true) },
    { label: "Poser une question au coach", act: () => { setCoach("question"); window.scrollTo({ top: 0, behavior: "smooth" }); } },
    ...(!data.settings.guest && !nextLog?.stravaId ? [{ label: "Écrire sur Strava", sub: next.part ? `séance du ${PART_LABEL[next.part].toLowerCase()}` : undefined, act: () => setWrite(true) }] : []),
  ] : [];

  const focusSlot = focus ? resolve(focus) : null;
  const finishSlot = finish ? resolve(finish) : null;

  return (
    <div className="v11">
      <TopBar title="Séance" />
      <p className="v-sub">
        {formatLong(date)}{day.block ? ` · ${day.block.name}, semaine ${day.week} sur ${blockWeeks(day.block)}` : ""}{date === today ? "" : date < today ? " · passée" : " · à venir"}
        {day.parts?.length ? ` · ${day.parts.length} séances` : ""}
      </p>

      {coach && (
        <div className="card coach-inline">
          <div className="between" style={{ marginBottom: 8 }}>
            <span className="v-k">Coach</span>
            <button className="btn small ghost" onClick={() => setCoach(null)} aria-label="Fermer le coach">✕</button>
          </div>
          <CoachPanel key={`${coach}-${date}`} embedded initialMode={coach} initialDate={date} />
        </div>
      )}

      {slots.map((slot) => (
        <SlotBlock key={slot} slot={slot} plan={planOf(slot)} logged={logOf(slot)} checks={checks}
          onStart={() => setFocus(slot)} onFinish={() => setFinish(slot)} />
      ))}

      {alt && !coach && (
        <AltPicker data={data} date={date} onPicked={() => { setAlt(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          onCoach={() => { setAlt(false); setCoach("idee"); }} />
      )}

      {day.kind === "foot" && footGame && <FootMatch data={data} activity={footGame} />}
      {day.kind === "foot" && !footGame && <div className="notice" style={{ marginTop: 12 }}>Match pas encore importé de Strava.</div>}

      {day.custom && (
        <div className="notice" style={{ marginTop: 12 }}>
          {day.reason ?? "Séance remplacée."}{" "}
          <button className="btn small ghost"
            onClick={() => update((d) => { const o = { ...d.overrides }; delete o[date]; return { ...d, overrides: o }; })}>
            Revenir au plan
          </button>
        </div>
      )}

      <div className="v-sec"><h2>Changer</h2></div>
      <div className="v-list">
        <DayOptions data={data} date={date} today={today} />
        {rows.length > 0 && (
          <>
            <RowItem r={{ label: "Dicter au coach", sub: "à la voix, pendant ou après", act: () => { setCoach("seance"); window.scrollTo({ top: 0, behavior: "smooth" }); } }} />
            <button type="button" className="v-li" aria-expanded={more} onClick={() => setMore((v) => !v)}>
              <div>{more ? "Moins d'options" : "Plus d'options"}{!more && <small>{anyLogged ? "photo, saisie à la main, question" : "autre séance, photo, saisie à la main, question"}</small>}</div><span className="v-chev" aria-hidden />
            </button>
            {more && rows.map((r) => <RowItem key={r.label} r={r} />)}
          </>
        )}
      </div>

      {strava.length > 0 && (
        <StravaDayCard
          data={data}
          activities={strava}
          plan={day}
          linkedId={day.parts?.length ? undefined : logOf("jour")?.stravaId}
          links={links}
          allLinked={allLinked}
          useLabel={(a) => {
            const t = day.parts?.length ? targetOf(data, a)?.part : undefined;
            return t ? `Valider le ${PART_LABEL[t].toLowerCase()}` : "Valider avec Strava";
          }}
          onUse={(p, a) => {
            const t: Slot = (day.parts?.length ? targetOf(data, a)?.part : undefined) ?? "jour";
            const target = planOf(t);
            // séance d'endurance : l'activité Strava suffit, on coche tout
            if (target.kind === "endurance") markDone(date, target);
            setPrefill(p);
            setFinish(t);
          }}
        />
      )}

      {focusSlot && (
        <FocusMode
          key={focusSlot}
          session={planOf(focusSlot)}
          checks={checks}
          onClose={() => { clearLive(); setFocus(null); }}
          onFinish={() => { clearLive(); setFocus(null); setFinish(focusSlot); }}
        />
      )}

      {finishSlot && (
        <FinishSheet session={planOf(finishSlot)} prefill={prefill} onClose={() => {
          // séance notée : son bloc se replie, on remonte vers celle qui reste
          if (finishSlot !== "jour" && logOf(finishSlot)) window.scrollTo({ top: 0 });
          setFinish(null); setPrefill(undefined);
        }} />
      )}

      {write && <StravaWrite date={date} log={nextLog} plan={next} checks={checks} onClose={() => setWrite(false)} />}

      {sheet && <LogSheet date={date} plan={next} existing={nextLog} onClose={() => setSheet(false)} />}
    </div>
  );
}

type Row = { label: string; sub?: string; act: () => void; href?: string };

function RowItem({ r }: { r: Row }) {
  const inside = <><div>{r.label}{r.sub && <small>{r.sub}</small>}</div><span className="v-chev" aria-hidden /></>;
  return r.href ? <Link className="v-li" href={r.href}>{inside}</Link> : <button type="button" className="v-li" onClick={r.act}>{inside}</button>;
}

/** Journée en double, séance déjà faite : une ligne, qui s'ouvre sur l'avis du coach et le détail. */
function DoneLine({ part, plan, log, checks, onFinish }: { part: PartId; plan: PlanSession; log: SessionLog; checks: Record<string, ItemCheck>; onFinish: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="v-slot is-part" aria-label={`Séance du ${PART_LABEL[part].toLowerCase()}, faite`}>
      <article className="card v-main is-line" style={{ ["--kind" as string]: kindColor(plan.kind) }}>
        <button type="button" className="v-doneline" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <span className="v-done-ic"><IconCheck size={16} /></span>
          <span className="t">
            <b>{plan.title}</b>
            <small>{PART_LABEL[part]} · faite{log.rpe ? ` · RPE ${log.rpe}` : ""}{log.coach ? ` · coach ${log.coach.score}/100` : ""}</small>
          </span>
          <span className="v-chev" aria-hidden />
        </button>
        {open && (
          <div className="v-donein">
            {log.coach && <p className="v-note">{log.coach.resume}</p>}
            <button className="v-btn2" type="button" onClick={onFinish}>Modifier le ressenti</button>
            <LiveSession embedded locked session={plan} checks={checks} />
          </div>
        )}
      </article>
    </section>
  );
}

/** Une séance = une carte : consigne, option du jour, lancer, exercices, terminer. Matin et soir ont chacun la leur. */
function SlotBlock({ slot, plan, logged, checks, onStart, onFinish }: {
  slot: Slot;
  plan: PlanSession;
  logged?: SessionLog;
  checks: Record<string, ItemCheck>;
  onStart: () => void;
  onFinish: () => void;
}) {
  const [showDone, setShowDone] = useState(false);
  const training = plan.kind !== "competition";
  const total = plan.sections.reduce((t, s) => t + s.items.length, 0);
  const keys = itemKeys(plan);
  const started = Object.entries(checks).some(([k, c]) => (c.done || c.skipped) && keys.has(k));
  const startable = training && total > 0 && !logged && !plan.skipped;
  const when = slot === "jour" ? "" : PART_LABEL[slot].toLowerCase();
  if (logged && slot !== "jour") return <DoneLine part={slot} plan={plan} log={logged} checks={checks} onFinish={onFinish} />;
  return (
    <section className={`v-slot${slot === "jour" ? "" : " is-part"}`} aria-label={when ? `Séance du ${when}` : undefined}>
      <article className="card v-main" style={{ ["--kind" as string]: kindColor(plan.kind) }}>
        <span className="v-k">
          <i style={{ background: kindColor(plan.kind) }} />
          {slot !== "jour" && <b className="v-when">{PART_LABEL[slot]}</b>}
          {KIND_LABEL[plan.kind]}{plan.durationMin > 0 ? ` · ≈ ${plan.durationMin} min` : ""}
        </span>
        <h2>{plan.title}</h2>
        {plan.focus && <p className="v-note">{plan.focus}</p>}
        {logged && (
          <>
            <button type="button" className="v-done" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>
              <span className="v-done-ic"><IconCheck size={16} /></span>
              <span>Faite · {logged.title}{logged.rpe ? ` · RPE ${logged.rpe}` : ""}</span>
            </button>
            <div className="v-acts">
              <button className="v-btn2" type="button" onClick={() => setShowDone((v) => !v)}>{showDone ? "Masquer le détail" : "Voir le détail"}</button>
              <button className="v-btn2" type="button" onClick={onFinish}>Modifier le ressenti</button>
            </div>
            {logged.coach && <p className="v-note" style={{ marginTop: 12 }}><b style={{ color: "var(--text)" }}>Coach · {logged.coach.score}/100</b> — {logged.coach.resume}</p>}
          </>
        )}
        {(!logged || showDone) && total > 0 && (
          <LiveSession embedded locked={!!logged} session={plan} checks={checks}
            action={startable && <HoldButton label={when ? `Maintenir pour lancer le ${when}` : "Maintenir pour lancer"} onDone={onStart} />} />
        )}
        {startable && started && (
          <button className="btn primary block v-finish" onClick={onFinish}>
            {when ? `Terminer la séance du ${when}` : "Terminer la séance"}
          </button>
        )}
      </article>
    </section>
  );
}
