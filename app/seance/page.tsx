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
import DayOptions, { MissedYesterday } from "../components/DayOptions";
import CoachPanel from "../components/CoachPanel";
import AltPicker from "../components/AltPicker";
import StravaWrite from "../components/StravaWrite";
import type { CoachMode } from "@/lib/types";
import { clearLive, loadLive } from "@/lib/live";
import FootMatch from "../components/FootMatch";
import { isFoot } from "@/lib/foot";
import { isPart, itemKeys, nextPart, PART_LABEL, partLog, partSession } from "@/lib/parts";
import type { PartId } from "@/lib/program";

export default function SeancePage() {
  const data = useData();
  const today = useToday();
  const dateParam = useQueryParam("date");
  const focusParam = useQueryParam("focus");
  const [sheet, setSheet] = useState(false);
  const [finish, setFinish] = useState(false);
  const [focus, setFocus] = useState(false);
  const [prefill, setPrefill] = useState<StravaPrefill | undefined>();
  const [showDone, setShowDone] = useState(false);
  const [coach, setCoach] = useState<CoachMode | null>(null);
  const [alt, setAlt] = useState(false);
  const [write, setWrite] = useState(false);
  const partParam = useQueryParam("part");
  const [partSel, setPartSel] = useState<PartId | null>(null);

  useEffect(() => { if (focusParam === "1") setFocus(true); }, [focusParam]);
  const coachParam = useQueryParam("coach");
  useEffect(() => { if (coachParam === "seance" || coachParam === "question" || coachParam === "idee") setCoach(coachParam); }, [coachParam]);
  // séance en cours quand tu as quitté l'app : on rouvre le mode focus là où tu étais
  useEffect(() => {
    if (!today) return;
    const d = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today;
    const l = loadLive(d);
    if (l) { if (l.part) setPartSel(l.part); setFocus(true); }
  }, [today, dateParam]);

  if (!today) return <TopBar />;

  const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today;
  const day = sessionFor(data, date);
  // journée en double : deux séances (matin, soir) qui se lancent, se terminent et se relient à Strava à part
  const part = day.parts?.length ? (partSel ?? (isPart(partParam) ? partParam : nextPart(data, date, day))) : undefined;
  const plan = partSession(day, part);
  const checks = data.checks[date] ?? {};
  const logged = partLog(data, date, day, part);
  const keys = itemKeys(plan);
  // activité Strava déjà rattachée à l'autre séance du jour
  const otherLinks = new Map<number, string>();
  day.parts?.filter((p) => p.id !== part).forEach((p) => {
    const id = partLog(data, date, day, p.id)?.stravaId;
    if (id) otherLinks.set(id, `Séance du ${PART_LABEL[p.id].toLowerCase()}`);
  });
  const pickPart = (id: PartId) => { setPartSel(id); setShowDone(false); setAlt(false); setPrefill(undefined); };
  const strava = data.sessions.filter((s) => s.date === date && s.source === "strava")
    .sort((a, b) => (a.strava?.time ?? "").localeCompare(b.strava?.time ?? ""));
  const footGame = strava.filter(isFoot).sort((a, b) => b.strava!.movingTimeS - a.strava!.movingTimeS)[0];
  const training = plan.kind !== "competition";
  const total = plan.sections.reduce((t, s) => t + s.items.length, 0);

  const startable = training && total > 0 && !logged && !plan.skipped;
  const rows: { label: string; sub?: string; act: () => void; href?: string }[] = training && !plan.skipped ? [
    ...(!logged ? [{ label: alt ? "Garder la séance prévue" : "Faire une autre séance à la place", act: () => { setAlt((v) => !v); setCoach(null); } }] : []),
    { label: "Dicter au coach", sub: "à la voix, pendant ou après", act: () => { setCoach("seance"); window.scrollTo({ top: 0, behavior: "smooth" }); } },
    { label: "Ajouter une photo", sub: "écran du rameur, tableau", act: () => {}, href: `/seance?coach=seance&photo=1${date !== today ? `&date=${date}` : ""}` },
    { label: "Saisir les séries à la main", act: () => setSheet(true) },
    { label: "Poser une question au coach", act: () => { setCoach("question"); window.scrollTo({ top: 0, behavior: "smooth" }); } },
    ...(!data.settings.guest && !logged?.stravaId ? [{ label: "Écrire sur Strava", act: () => setWrite(true) }] : []),
  ] : [];

  return (
    <div className="v11">
      <TopBar title="Séance" />
      <p className="v-sub">
        {formatLong(date)}{plan.block ? ` · ${plan.block.name}, semaine ${plan.week} sur ${blockWeeks(plan.block)}` : ""}{date === today ? "" : date < today ? " · passée" : " · à venir"}
      </p>

      {day.parts?.length && part ? (
        <div className="v-sgc" role="tablist" aria-label="Séances du jour">
          {day.parts.map((p) => {
            const done = !!partLog(data, date, day, p.id);
            return (
              <button key={p.id} role="tab" type="button" aria-selected={part === p.id} onClick={() => pickPart(p.id)}>
                {PART_LABEL[p.id]}{done ? " · faite" : ` · ${p.durationMin} min`}
              </button>
            );
          })}
        </div>
      ) : null}

      {coach && (
        <div className="card coach-inline">
          <div className="between" style={{ marginBottom: 8 }}>
            <span className="v-k">Coach</span>
            <button className="btn small ghost" onClick={() => setCoach(null)} aria-label="Fermer le coach">✕</button>
          </div>
          <CoachPanel key={`${coach}-${date}`} embedded initialMode={coach} initialDate={date} />
        </div>
      )}

      {date === today && !logged && <div className="card v-missed"><MissedYesterday data={data} today={today} /></div>}

      <article className="card v-main" style={{ ["--kind" as string]: kindColor(plan.kind) }}>
        <span className="v-k"><i style={{ background: kindColor(plan.kind) }} />{KIND_LABEL[plan.kind]}{plan.durationMin > 0 ? ` · ≈ ${plan.durationMin} min` : ""}</span>
        <h2>{plan.title}</h2>
        {plan.focus && <p className="v-note">{plan.focus}</p>}
        {startable && <HoldButton label="Maintenir pour lancer" onDone={() => setFocus(true)} />}
        {logged && (
          <>
            <button type="button" className="v-done" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>
              <span className="v-done-ic"><IconCheck size={16} /></span>
              <span>Faite · {logged.title}{logged.rpe ? ` · RPE ${logged.rpe}` : ""}</span>
            </button>
            <div className="v-acts">
              <button className="v-btn2" type="button" onClick={() => setShowDone((v) => !v)}>{showDone ? "Masquer le détail" : "Voir le détail"}</button>
              <button className="v-btn2" type="button" onClick={() => setFinish(true)}>Modifier le ressenti</button>
            </div>
            {logged.coach && <p className="v-note" style={{ marginTop: 12 }}><b style={{ color: "var(--text)" }}>Coach · {logged.coach.score}/100</b> — {logged.coach.resume}</p>}
          </>
        )}
      </article>

      {alt && !coach && (
        <AltPicker data={data} date={date} onPicked={() => { setAlt(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          onCoach={() => { setAlt(false); setCoach("idee"); }} />
      )}

      {plan.kind === "foot" && footGame && <FootMatch data={data} activity={footGame} />}
      {plan.kind === "foot" && !footGame && <div className="notice" style={{ marginTop: 12 }}>Match pas encore importé de Strava.</div>}

      {plan.custom && (
        <div className="notice" style={{ marginTop: 12 }}>
          {plan.reason ?? "Séance remplacée."}{" "}
          <button className="btn small ghost"
            onClick={() => update((d) => { const o = { ...d.overrides }; delete o[date]; return { ...d, overrides: o }; })}>
            Revenir au plan
          </button>
        </div>
      )}

      {(!logged || showDone) && (
        <>
          <div className="v-sec"><h2>{part ? `Le plan du ${PART_LABEL[part].toLowerCase()}` : "Le plan"}</h2>{total > 0 && <span className="v-sec-r">{plan.sections.length} partie{plan.sections.length > 1 ? "s" : ""}</span>}</div>
          <div className="v-plan"><LiveSession session={plan} checks={checks} /></div>
          {training && !plan.skipped && !logged && (
            <button className="btn primary block v-finish" onClick={() => setFinish(true)} disabled={!Object.entries(checks).some(([k, c]) => c.done && keys.has(k))}>
              {part ? `Terminer la séance du ${PART_LABEL[part].toLowerCase()}` : "Terminer la séance"}
            </button>
          )}
        </>
      )}

      <div className="v-sec"><h2>Changer</h2></div>
      <div className="v-list">
        <DayOptions data={data} date={date} today={today} />
        {rows.map((r) => r.href ? (
          <Link key={r.label} className="v-li" href={r.href}><div>{r.label}{r.sub && <small>{r.sub}</small>}</div><span className="v-chev" aria-hidden /></Link>
        ) : (
          <button key={r.label} type="button" className="v-li" onClick={r.act}><div>{r.label}{r.sub && <small>{r.sub}</small>}</div><span className="v-chev" aria-hidden /></button>
        ))}
      </div>

      {strava.length > 0 && (
        <StravaDayCard
          data={data}
          activities={strava}
          plan={plan}
          linkedId={logged?.stravaId}
          otherLinks={part ? otherLinks : undefined}
          onUse={(p) => {
            // séance d'endurance : l'activité Strava suffit, on coche tout
            if (plan.kind === "endurance") {
              update((d) => {
                const day: Record<string, { done: boolean }> = { ...(d.checks[date] ?? {}) };
                plan.sections.forEach((sec, si) => sec.items.forEach((it, ii) => {
                  const k = it.key ?? `${si}-${ii}`;
                  day[k] = { ...(day[k] ?? {}), done: true };
                }));
                return { ...d, checks: { ...d.checks, [date]: day } };
              });
            }
            setPrefill(p);
            setFinish(true);
          }}
        />
      )}

      {focus && (
        <FocusMode
          key={part ?? "jour"}
          session={plan}
          checks={checks}
          onClose={() => { clearLive(); setFocus(false); }}
          onFinish={() => { clearLive(); setFocus(false); setFinish(true); }}
        />
      )}

      {finish && (
        <FinishSheet session={plan} prefill={prefill} onClose={() => { setFinish(false); setPrefill(undefined); }} />
      )}

      {write && <StravaWrite date={date} log={logged} plan={plan} checks={checks} onClose={() => setWrite(false)} />}

      {sheet && <LogSheet date={date} plan={plan} existing={logged} onClose={() => setSheet(false)} />}
    </div>
  );
}
