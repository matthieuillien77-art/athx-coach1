"use client";

import { nbsp } from "@/lib/text";
import Link from "next/link";
import { useMemo, useState } from "react";
import { addDays, diffDays, formatShort, mondayOf, toDate } from "@/lib/dates";
import { BLOCKS, blockFor, blockWeeks, PROGRAM_START, sessionFor, testComp, type Block, type BlockType, type PlanSession } from "@/lib/program";
import { dayDone, partLog } from "@/lib/parts";
import { PartsBar, PartsLines, sessionCount } from "../components/DayParts";
import { useData } from "@/lib/store";
import type { AppData } from "@/lib/types";
import { useToday } from "@/lib/useToday";
import { IconCheck } from "../components/Icons";
import { KIND_LABEL, kindColor } from "../components/SessionCard";
import ProgramSettings from "../components/ProgramSettings";
import TopBar from "../components/TopBar";
import GuestProgramme, { GuestStart, NextBlock } from "../components/GuestProgramme";

const WD = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];

/** Couleur du point de chaque bloc : les couleurs de la palette, du volume vers la compétition. */
const BLOCK_COLOR: Partial<Record<BlockType, string>> = {
  tests: "var(--faint)",
  accumulation: "var(--accent-fill)",
  intensification: "color-mix(in srgb, var(--accent-fill) 50%, var(--ocean))",
  specifique: "var(--ocean)",
  affutage: "var(--jade)",
  recuperation: "var(--faint)",
};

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
  const [weekSel, setWeekSel] = useState<Record<string, number>>({});


  const days = useMemo(() => new Map(BLOCKS.map((b) => [b.id, blockDays(data, b)])), [data]);

  if (!today) return <TopBar />;
  const guest = !!data.settings.guest;
  // journée en double : faite quand les deux séances (matin, soir) le sont
  const logDays = new Set(data.sessions.filter((s) => s.source !== "strava").map((s) => s.date));
  const loggedDates = { has: (date: string) => logDays.has(date) && dayDone(data, date, sessionFor(data, date)) };
  // activités Strava en plus de la séance du jour (non rattachées)
  const linked = new Set(data.sessions.map((s) => s.stravaId).filter(Boolean));
  const extrasOf = (date: string) => data.sessions.filter((s) => s.date === date && s.source === "strava" && s.strava && !linked.has(s.strava.id));

  const first = BLOCKS[0], last = BLOCKS[BLOCKS.length - 1];
  const totalWeeks = Math.round((diffDays(first.start, last.end) + 1) / 7);

  return (
    <div className="v11">
      <TopBar title="Programme" />
      {guest && !data.coachPlan ? <GuestStart /> : (
        <>
          {guest && data.coachPlan ? (
            <>
              <GuestProgramme plan={data.coachPlan} blockIndex={current ? BLOCKS.indexOf(current) : data.coachPlan.blocs.length - 1} />
              <NextBlock data={data} today={today} />
              <div className="v-sec"><h2>Les blocs, jour par jour</h2></div>
            </>
          ) : (
            <p className="v-sub">
              {BLOCKS.length} blocs, {totalWeeks} semaines, du {formatShort(first.start)} au {formatShort(last.end)}.
              {testComp(data) ? ` ${testComp(data)!.name} le ${formatShort(testComp(data)!.date)}, Madrid le ${formatShort(data.settings.madridDate)} : les échéances sont dans la liste, à leur place.` : ` Madrid le ${formatShort(data.settings.madridDate)}.`}
            </p>
          )}

          <div className="v-list v-blocks">
            {BLOCKS.map((b) => {
              const list = days.get(b.id) ?? [];
              const isOpen = open === b.id || (open === null && b === current);
              const done = today > b.end;
              const mondays = [...new Set(list.map((x) => mondayOf(x.date)))];
              const curWeek = b === current ? mondays.indexOf(mondayOf(today)) : 0;
              const wIdx = Math.min(mondays.length - 1, Math.max(0, weekSel[b.id] ?? curWeek));
              const week = list.filter((x) => mondayOf(x.date) === mondays[wIdx]);
              const planned = week.filter((x) => x.kind !== "repos" && x.kind !== "competition");
              // journée en double : deux séances à faire, comptées chacune
              const plannedN = planned.reduce((n, x) => n + sessionCount(x), 0);
              const doneN = planned.reduce((n, x) => n + (x.parts?.length ? x.parts.filter((p) => partLog(data, x.date, x, p.id)).length : loggedDates.has(x.date) ? 1 : 0), 0);
              return (
                <div key={b.id} className={`v-block${b === current ? " now" : ""}${done ? " past" : ""}`}>
                  <button type="button" className="v-li" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? "" : b.id)}>
                    <span className="v-dot" style={{ background: BLOCK_COLOR[b.type] ?? "var(--faint)" }} aria-hidden />
                    <div>
                      <b>{b.name}</b>
                      <small>{formatShort(b.start)} – {formatShort(b.end)} · {blockWeeks(b)} sem.{b === current ? " · en cours" : done ? " · terminé" : ""}{b.comp ? " · compétition" : ""}</small>
                    </div>
                    <span className="v-chev" aria-hidden />
                  </button>
                  {isOpen && (
                    <div className="v-more">
                      <p>{nbsp(b.goal)}</p>
                      <div className="v-wks" role="tablist" aria-label={`Semaines du bloc ${b.name}`}>
                        {mondays.map((m, w) => {
                          const dl = list.filter((x) => mondayOf(x.date) === m).some((x) => x.deload);
                          return (
                            <button key={m} type="button" role="tab" aria-selected={w === wIdx}
                              className={`${w === wIdx ? "sel" : ""}${b === current && w === curWeek ? " cur" : ""}`}
                              onClick={() => setWeekSel((o) => ({ ...o, [b.id]: w }))}>
                              S{w + 1}{dl ? " ↓" : ""}
                            </button>
                          );
                        })}
                      </div>
                      {week[0] && week[0].date <= today && planned.length > 0 && (
                        <p className="v-wkdone">{doneN}/{plannedN} séances faites cette semaine-là</p>
                      )}
                      <div className="v-days v-days-in">
                        {week.map((x) => {
                          const d = toDate(x.date);
                          const extras = extrasOf(x.date);
                          const detail = x.kind === "repos" ? "" : x.sections.flatMap((sec) => sec.items).filter((it) => !it.warmup).slice(0, 2)
                            .map((it) => (it.load ? `${it.name} ${it.load} kg` : it.name)).join(" · ");
                          return (
                            <Link key={x.date} href={`/seance?date=${x.date}`}
                              className={`v-li${x.date === today ? " today" : ""}${x.date < today ? " past" : ""}`}>
                              <span className="dn"><small>{WD[(d.getUTCDay() + 6) % 7]}</small><b>{d.getUTCDate()}</b></span>
                              {x.parts?.length ? (
                                <>
                                  <PartsBar plan={x} />
                                  <span className="t">
                                    <PartsLines data={data} plan={x} check />
                                    {(x.swappedWith || x.movedFrom || extras.length > 0) && (
                                      <small>
                                        {x.swappedWith ? "⇄ échangée" : x.movedFrom ? "↷ décalée" : ""}
                                        {extras.length > 0 ? `${x.swappedWith || x.movedFrom ? " · " : ""}+ ${extras.map((e) => e.title).join(", ")}` : ""}
                                      </small>
                                    )}
                                  </span>
                                </>
                              ) : (<>
                              <span className="kb" aria-hidden style={{ background: kindColor(x.kind) }} />
                              <span className="t">
                                {x.skipped ? x.skipped.title : x.title}
                                <small>
                                  {x.skipped ? `sautée · ${x.skipped.reason.toLowerCase()}` : `${KIND_LABEL[x.kind]}${detail ? ` · ${detail}` : ""}`}
                                  {x.swappedWith ? " · ⇄ échangée" : x.movedFrom ? " · ↷ décalée" : ""}
                                  {extras.length > 0 ? ` · + ${extras.map((e) => e.title).join(", ")}` : ""}
                                </small>
                              </span>
                              <span className="r">
                                {loggedDates.has(x.date) ? <span style={{ color: "var(--done)" }}><IconCheck size={16} /></span> : x.durationMin > 0 && !x.postponed && !x.skipped ? `${x.durationMin} min` : ""}
                              </span>
                              </>)}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {guest ? (
        <p className="v-sub" style={{ marginTop: 20 }}>
          Ton objectif a changé, ou ton emploi du temps&nbsp;? <Link href="/bienvenue" style={{ color: "var(--accent)", fontWeight: 600 }}>Refaire le questionnaire</Link> : le coach réécrit ton programme.
        </p>
      ) : (
        <details className="more v-settings">
          <summary>Réglages du programme</summary>
          <div style={{ marginTop: 8 }}>
            <ProgramSettings data={data} />
          </div>
        </details>
      )}
    </div>
  );
}
