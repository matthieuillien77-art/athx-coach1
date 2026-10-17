"use client";

import Link from "next/link";
import { useState } from "react";
import { addDays, formatLong } from "@/lib/dates";
import { blockWeeks, daysUntil, sessionFor } from "@/lib/program";
import { update, useData } from "@/lib/store";
import { useToday } from "@/lib/useToday";
import { IconCheck, IconChevron } from "./components/Icons";
import FinishSheet from "./components/FinishSheet";
import LiveSession from "./components/LiveSession";
import LogSheet from "./components/LogSheet";
import StravaDayCard, { type StravaPrefill } from "./components/StravaDayCard";
import VerseCard from "./components/VerseCard";
import TopBar from "./components/TopBar";

export default function TodayPage() {
  const data = useData();
  const today = useToday();
  const [offset, setOffset] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [finish, setFinish] = useState(false);
  const [prefill, setPrefill] = useState<StravaPrefill | undefined>();

  if (!today) return <TopBar />;

  const date = addDays(today, offset);
  const plan = sessionFor(data, date);
  const logged = data.sessions.find((s) => s.date === date && s.source !== "strava");
  const strava = data.sessions.filter((s) => s.date === date && s.source === "strava");
  const paris = daysUntil(today, data.settings.parisDate);
  const madrid = daysUntil(today, data.settings.madridDate);

  return (
    <>
      <TopBar />

      <div className="between" style={{ alignItems: "flex-end" }}>
        <div>
          <div className="eyebrow">
            {offset === 0 ? "Aujourd'hui" : offset === 1 ? "Demain" : offset === -1 ? "Hier" : formatLong(date)}
          </div>
          <h1 className="display" style={{ marginTop: 6 }}>
            {formatLong(date).split(" ").slice(1).join(" ")}
          </h1>
        </div>
        <div className="row">
          <button className="icon-btn" aria-label="Jour précédent" onClick={() => setOffset((o) => o - 1)}>
            <IconChevron dir="left" size={18} />
          </button>
          <button className="icon-btn" aria-label="Jour suivant" onClick={() => setOffset((o) => o + 1)}>
            <IconChevron size={18} />
          </button>
        </div>
      </div>

      {plan.block && (
        <p className="muted" style={{ margin: "8px 0 16px", fontSize: 14 }}>
          {plan.block.name} · semaine {plan.week}/{blockWeeks(plan.block)}
        </p>
      )}
      {!plan.block && <div style={{ height: 16 }} />}

      <VerseCard date={today} />

      <div className="grid2" style={{ marginBottom: 14 }}>
        <div className={`count paris ${paris <= 30 ? "hot" : ""}`}>
          <div className="eyebrow">Paris · 14 fév</div>
          <div className="value" style={{ marginTop: 6 }}>J−{paris}</div>
        </div>
        <div className="count madrid">
          <div className="eyebrow">Madrid · mai</div>
          <div className="value" style={{ marginTop: 6 }}>J−{madrid}</div>
        </div>
      </div>

      <LiveSession session={plan} checks={data.checks[date] ?? {}} />

      {plan.custom && (
        <div className="notice" style={{ marginTop: 10 }}>
          {plan.reason ?? "Séance remplacée."}{" "}
          <button
            className="btn small ghost"
            style={{ height: 28, padding: "0 8px" }}
            onClick={() => update((d) => { const o = { ...d.overrides }; delete o[date]; return { ...d, overrides: o }; })}
          >
            Revenir au plan
          </button>
        </div>
      )}

      {plan.kind !== "repos" && plan.kind !== "competition" && (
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
              disabled={!Object.values(data.checks[date] ?? {}).some((c) => c.done)}
            >
              Terminer la séance
            </button>
          )}
          <div className="grid2" style={{ marginTop: 8 }}>
            <Link className="btn small" href={`/coach?mode=seance&date=${date}`}>Dicter au coach</Link>
            <button className="btn small" onClick={() => setSheet(true)}>Saisie détaillée</button>
          </div>
          <Link className="btn ghost block small" style={{ marginTop: 8 }} href={`/coach?mode=idee&date=${date}`}>
            J'ai une autre idée de séance
          </Link>
        </div>
      )}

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
                plan.sections.forEach((sec, si) => sec.items.forEach((_, ii) => {
                  day[`${si}-${ii}`] = { ...(day[`${si}-${ii}`] ?? {}), done: true };
                }));
                return { ...d, checks: { ...d.checks, [date]: day } };
              });
            }
            setPrefill(p);
            setFinish(true);
          }}
        />
      )}

      {finish && (
        <FinishSheet session={plan} prefill={prefill} onClose={() => { setFinish(false); setPrefill(undefined); }} />
      )}

      {sheet && (
        <LogSheet date={date} plan={plan} existing={logged} onClose={() => setSheet(false)} />
      )}
    </>
  );
}
