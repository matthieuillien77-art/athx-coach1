"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatLong } from "@/lib/dates";
import { blockWeeks, sessionFor } from "@/lib/program";
import { update, useData } from "@/lib/store";
import { useQueryParam, useToday } from "@/lib/useToday";
import FinishSheet from "../components/FinishSheet";
import FocusMode from "../components/FocusMode";
import { IconCheck, IconFocus } from "../components/Icons";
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

  useEffect(() => { if (focusParam === "1") setFocus(true); }, [focusParam]);
  const coachParam = useQueryParam("coach");
  useEffect(() => { if (coachParam === "seance" || coachParam === "question" || coachParam === "idee") setCoach(coachParam); }, [coachParam]);
  // séance en cours quand tu as quitté l'app : on rouvre le mode focus là où tu étais
  useEffect(() => {
    if (!today) return;
    const d = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today;
    if (loadLive(d)) setFocus(true);
  }, [today, dateParam]);

  if (!today) return <TopBar />;

  const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today;
  const plan = sessionFor(data, date);
  const checks = data.checks[date] ?? {};
  const logged = data.sessions.find((s) => s.date === date && s.source !== "strava");
  const strava = data.sessions.filter((s) => s.date === date && s.source === "strava")
    .sort((a, b) => (a.strava?.time ?? "").localeCompare(b.strava?.time ?? ""));
  const footGame = strava.filter(isFoot).sort((a, b) => b.strava!.movingTimeS - a.strava!.movingTimeS)[0];
  const training = plan.kind !== "competition";
  const total = plan.sections.reduce((t, s) => t + s.items.length, 0);

  return (
    <>
      <TopBar />
      <h1 className="display" style={{ marginTop: 20 }}>{formatLong(date)}</h1>
      {plan.block && (
        <p className="muted" style={{ margin: "8px 0 20px" }}>
          {plan.block.name}, semaine {plan.week} sur {blockWeeks(plan.block)}{date === today ? ", aujourd'hui" : ""}
        </p>
      )}
      {!plan.block && <div style={{ height: 16 }} />}

      {logged && (
        <>
          <button className="done-strip" style={{ width: "100%", font: "inherit", cursor: "pointer", textAlign: "left", marginTop: 0 }}
            onClick={() => setShowDone((v) => !v)} aria-expanded={showDone}>
            <span className="done-strip-ic"><IconCheck size={18} /></span>
            <span className="done-strip-name">{logged.title}</span>
            <span className="done-strip-tag">Fait</span>
          </button>
          <button className="btn ghost small block" style={{ marginTop: 8 }} onClick={() => setShowDone((v) => !v)}>
            {showDone ? "Masquer le détail" : "Voir le détail ou modifier"}
          </button>
          {!logged.stravaId && (
            <button className="btn small block strava-write" style={{ marginTop: 8 }} onClick={() => setWrite(true)}>
              Écrire sur Strava
            </button>
          )}
        </>
      )}

      {coach && (
        <div className="coach-inline">
          <div className="between" style={{ marginBottom: 8 }}>
            <span className="eyebrow">Coach</span>
            <button className="btn small ghost" onClick={() => setCoach(null)} aria-label="Fermer le coach">✕</button>
          </div>
          <CoachPanel key={`${coach}-${date}`} embedded initialMode={coach} initialDate={date} />
        </div>
      )}
      {(!logged || showDone) && <>
      {date === today && <MissedYesterday data={data} today={today} />}
      {training && total > 0 && !logged && !plan.skipped && (
        <div className="launch-row">
          <button className="btn primary" onClick={() => setFocus(true)}>
            <IconFocus size={20} /> Lancer la séance
          </button>
          <button className="btn link" aria-expanded={alt} onClick={() => { setAlt((v) => !v); setCoach(null); }}>
            {alt ? "Garder la séance prévue" : "Faire une autre séance à la place"}
          </button>
        </div>
      )}
      {alt && !coach && (
        <AltPicker data={data} date={date} onPicked={() => { setAlt(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}
          onCoach={() => { setAlt(false); setCoach("idee"); }} />
      )}

      {plan.kind === "foot" && footGame && <FootMatch data={data} activity={footGame} />}
      {plan.kind === "foot" && !footGame && (
        <div className="notice" style={{ marginBottom: 12 }}>
          Match pas encore importé de Strava.
        </div>
      )}

      <div className="dayopt-wrap"><DayOptions data={data} date={date} today={today} /></div>

      <LiveSession session={plan} checks={checks} />


      {plan.custom && (
        <div className="notice" style={{ marginTop: 10 }}>
          {plan.reason ?? "Séance remplacée."}{" "}
          <button
            className="btn small ghost"
            onClick={() => update((d) => { const o = { ...d.overrides }; delete o[date]; return { ...d, overrides: o }; })}
          >
            Revenir au plan
          </button>
        </div>
      )}

      {training && !plan.skipped && (
        <div style={{ marginTop: 12 }}>
          {logged ? (
            <>
              <button className="btn block" onClick={() => setFinish(true)}>
                <IconCheck size={18} /> Séance validée · RPE {logged.rpe ?? "–"} · modifier
              </button>
              {logged.coach && (
                <div className="notice" style={{ marginTop: 10 }}>
                  <b style={{ color: "var(--text)" }}>Coach · {logged.coach.score}/100</b> — {logged.coach.resume}
                </div>
              )}
            </>
          ) : (
            <button
              className="btn primary block"
              onClick={() => setFinish(true)}
              disabled={!Object.values(checks).some((c) => c.done)}
            >
              Terminer la séance
            </button>
          )}
          <h2 className="display after-title">Pendant ou après la séance</h2>
          <ul className="row-list">
            <li><button onClick={() => { setCoach("seance"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Dicter ta séance au coach<span>à la voix</span></button></li>
            <li><Link href={`/seance?coach=seance&photo=1${date !== today ? `&date=${date}` : ""}`}>Ajouter une photo<span>écran du rameur, tableau</span></Link></li>
            <li><button onClick={() => setSheet(true)}>Saisir les séries à la main</button></li>
            <li><button onClick={() => { setCoach("question"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Poser une question au coach</button></li>
            {!logged && !data.settings.guest && <li><button onClick={() => setWrite(true)}>Écrire sur Strava</button></li>}
          </ul>
        </div>
      )}
      </>}

      {strava.length > 0 && (
        <StravaDayCard
          data={data}
          activities={strava}
          plan={plan}
          linkedId={logged?.stravaId}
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
    </>
  );
}
