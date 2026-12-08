"use client";

import { nbsp } from "@/lib/text";
import Link from "next/link";
import { useMemo, useState } from "react";
import { addDays, diffDays, formatShort, mondayOf, toDate } from "@/lib/dates";
import { BLOCKS, blockFor, blockWeeks, PROGRAM_START, sessionFor, testComp, type Block, type PlanSession } from "@/lib/program";
import { useData } from "@/lib/store";
import type { AppData } from "@/lib/types";
import { useToday } from "@/lib/useToday";
import { IconCheck, IconChevron } from "../components/Icons";
import { KIND_LABEL, kindColor } from "../components/SessionCard";
import ProgramSettings from "../components/ProgramSettings";
import TopBar from "../components/TopBar";
import GuestProgramme, { GuestStart, NextBlock } from "../components/GuestProgramme";

const WD = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];

/** Toutes les séances d'un bloc, jour par jour. */
function blockDays(data: AppData, b: Block): PlanSession[] {
  const n = diffDays(b.start, b.end) + 1;
  return Array.from({ length: n }, (_, i) => sessionFor(data, addDays(b.start, i))).filter((s) => s.date >= PROGRAM_START);
}

export default function ProgrammePage() {
  const data = useData();
  const today = useToday();
  const current = today ? blockFor(today) : undefined;
  const [open, setOpen] = useState<string | null>(null);


  const days = useMemo(() => new Map(BLOCKS.map((b) => [b.id, blockDays(data, b)])), [data]);

  if (!today) return <TopBar />;
  const guest = !!data.settings.guest;
  const loggedDates = new Set(data.sessions.filter((s) => s.source !== "strava").map((s) => s.date));
  // activités Strava en plus de la séance du jour (non rattachées)
  const linked = new Set(data.sessions.map((s) => s.stravaId).filter(Boolean));
  const extrasOf = (date: string) => data.sessions.filter((s) => s.date === date && s.source === "strava" && s.strava && !linked.has(s.strava.id));

  return (
    <>
      <TopBar />
      <div className="eyebrow">Programme</div>
      {guest ? (
        <>
          <h1 className="display prog-title">Ton programme</h1>
          {data.coachPlan ? (
            <>
              <GuestProgramme plan={data.coachPlan} blockIndex={current ? BLOCKS.indexOf(current) : data.coachPlan.blocs.length - 1} />
              <NextBlock data={data} today={today} />
              <h2 className="display section-title">Les blocs, jour par jour</h2>
            </>
          ) : <GuestStart />}
        </>
      ) : (
        <>
          <h1 className="display prog-title">Les blocs</h1>
          <div className="prog-goals">
            {testComp(data) && <span className="pill"><span className="kind-dot" style={{ background: "var(--k-competition)" }} />{testComp(data)!.name} · {formatShort(testComp(data)!.date)}</span>}
            <span className="pill"><span className="kind-dot" style={{ background: "var(--k-competition)" }} />Madrid · {formatShort(data.settings.madridDate)}</span>
          </div>
        </>
      )}
      {(!guest || data.coachPlan) && (
      <div className="stack">
        {BLOCKS.map((b, i) => {
          const list = days.get(b.id) ?? [];
          const isOpen = open === b.id;
          const done = today > b.end;
          return (
            <div key={b.id} className={`card block-card ${b === current ? "now" : ""}`} data-open={isOpen}>
              <button className="block-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? "" : b.id)}>
                <div className="block-meta">
                  <span className="eyebrow">Bloc {guest ? i + 1 : i}{b === current ? " · en cours" : done ? " · terminé" : ""}</span>
                  <span className="faint">{formatShort(b.start)} → {formatShort(b.end)} · {blockWeeks(b)} sem</span>
                </div>
                <div className="between" style={{ marginTop: 6, gap: 10, alignItems: "flex-start" }}>
                  <h3 className="display" style={{ minWidth: 0 }}>{b.name}</h3>
                  <span className="chev" style={{ marginTop: 4 }}><IconChevron size={20} /></span>
                </div>
                <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>{nbsp(b.goal)}</p>
              </button>

              {isOpen && (
                <div className="block-body">
                  {[...new Set(list.map((x) => mondayOf(x.date)))].map((mon, w) => {
                    const week = list.filter((x) => mondayOf(x.date) === mon);
                    const deload = week.some((s) => s.deload);
                    // bilan de la semaine : séances faites et activités Strava en plus
                    const planned = week.filter((s) => s.kind !== "repos" && s.kind !== "competition");
                    const doneN = planned.filter((s) => loggedDates.has(s.date)).length;
                    const extras = week.flatMap((s) => extrasOf(s.date));
                    const past = week[0].date <= today;
                    const km = extras.reduce((t, x) => t + (x.strava?.distanceM ?? 0), 0) / 1000;
                    const mins = [...week.map((s) => data.sessions.find((x) => x.date === s.date && x.source !== "strava")?.durationMin ?? 0), ...extras.map((x) => x.durationMin ?? 0)]
                      .reduce((a, b) => a + b, 0);
                    return (
                      <div key={w}>
                        <div className="week-label">
                          <span>Semaine {w + 1}{deload ? " · allégée" : ""}</span>
                          <span style={{ fontWeight: 600, letterSpacing: 0 }}>{formatShort(week[0].date)}</span>
                        </div>
                        {past && (
                          <div className="week-sum">
                            <span><b>{doneN}/{planned.length}</b> séances</span>
                            {extras.length > 0 && <span><b>+{extras.length}</b> activité{extras.length > 1 ? "s" : ""}{km >= 1 ? ` · ${km.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km` : ""}</span>}
                            {mins > 0 && <span><b>{Math.floor(mins / 60)} h {String(mins % 60).padStart(2, "0")}</b></span>}
                          </div>
                        )}
                        {week.map((s) => {
                          const d = toDate(s.date);
                          const isToday = s.date === today;
                          return (
                            <Link key={s.date} href={`/seance?date=${s.date}`}
                              className={`pday ${isToday ? "today" : ""} ${s.date < today ? "past" : ""} ${s.skipped ? "skipped" : ""}`}
                              style={{ ["--k" as string]: kindColor(s.kind) }}>
                              <span className="pday-bar" aria-hidden />
                              <span className="pday-date">
                                <small>{WD[(d.getUTCDay() + 6) % 7]}</small>
                                <b>{d.getUTCDate()}</b>
                              </span>
                              <span style={{ flex: 1, minWidth: 0 }}>
                                <span className="pday-kind">{s.skipped ? `Sautée · ${s.skipped.reason.toLowerCase()}` : s.postponed ? "Décalée" : KIND_LABEL[s.kind]}{s.durationMin > 0 && !s.postponed && !s.skipped ? ` · ${s.durationMin} min` : ""}{s.movedFrom ? " · ↷ décalée" : ""}{s.swappedWith ? " · ⇄ échangée" : ""}</span>
                                <span className="row" style={{ gap: 6 }}>
                                  <span className="item-name" style={{ minWidth: 0 }}>{s.skipped ? s.skipped.title : s.title}</span>
                                  {loggedDates.has(s.date) && <span style={{ color: "var(--done)", flex: "none" }}><IconCheck size={16} /></span>}
                                </span>
                                {s.kind !== "repos" && (
                                  <span className="item-detail" style={{ display: "block" }}>
                                    {s.sections.flatMap((sec) => sec.items).filter((it) => !it.warmup).slice(0, 3)
                                      .map((it) => (it.load ? `${it.name} ${it.load} kg` : it.name)).join(" · ")}
                                  </span>
                                )}
                                {extrasOf(s.date).map((x) => (
                                  <span key={x.id} className="pday-extra">
                                    <span className="strava-dot" aria-hidden />{x.title}
                                    {x.strava && x.strava.distanceM > 100 ? ` · ${(x.strava.distanceM / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km` : ""}
                                    {x.durationMin ? ` · ${x.durationMin} min` : ""}
                                  </span>
                                ))}
                              </span>
                            </Link>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
      )}

      {guest ? (
        <p className="muted" style={{ marginTop: 20 }}>
          Ton objectif a changé, ou ton emploi du temps&nbsp;? <Link href="/bienvenue" style={{ color: "var(--accent)", fontWeight: 600 }}>Refaire le questionnaire</Link> : le coach réécrit ton programme.
        </p>
      ) : (
        <details className="more" style={{ marginTop: 20 }}>
          <summary>Réglages du programme</summary>
          <div style={{ marginTop: 8 }}>
            <ProgramSettings data={data} />
          </div>
        </details>
      )}
    </>
  );
}
