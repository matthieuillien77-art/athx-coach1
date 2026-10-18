"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { addDays, diffDays, formatShort, toDate } from "@/lib/dates";
import { BLOCKS, blockFor, blockWeeks, progressInProgram, sessionFor, type Block, type PlanSession } from "@/lib/program";
import { useData } from "@/lib/store";
import type { AppData } from "@/lib/types";
import { useToday } from "@/lib/useToday";
import { IconCheck, IconChevron } from "../components/Icons";
import { KIND_LABEL, KIND_ORDER, kindColor } from "../components/SessionCard";
import ProgramSettings from "../components/ProgramSettings";
import TopBar from "../components/TopBar";

const WD = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];

/** Toutes les séances d'un bloc, jour par jour. */
function blockDays(data: AppData, b: Block): PlanSession[] {
  const n = diffDays(b.start, b.end) + 1;
  return Array.from({ length: n }, (_, i) => sessionFor(data, addDays(b.start, i)));
}

export default function ProgrammePage() {
  const data = useData();
  const today = useToday();
  const current = today ? blockFor(today) : undefined;
  const [open, setOpen] = useState<string | null>(null);

  // le bloc en cours est déplié à l'arrivée
  useEffect(() => { if (current && open === null) setOpen(current.id); }, [current, open]);

  const days = useMemo(() => new Map(BLOCKS.map((b) => [b.id, blockDays(data, b)])), [data]);

  if (!today) return <TopBar />;
  const totalDays = diffDays(BLOCKS[0].start, BLOCKS[BLOCKS.length - 1].end) + 1;
  const loggedDates = new Set(data.sessions.filter((s) => s.source !== "strava").map((s) => s.date));

  return (
    <>
      <TopBar />
      <div className="eyebrow">Programme</div>
      <h1 className="display" style={{ marginTop: 6 }}>Paris → Madrid</h1>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="between">
          <span className="muted" style={{ fontSize: 14 }}>
            {current ? current.name : today < BLOCKS[0].start ? "Démarrage lundi 19 octobre" : "Programme terminé"}
          </span>
          <span className="num" style={{ fontSize: 22 }}>{Math.round(progressInProgram(today) * 100)} %</span>
        </div>
        <div className="timeline" aria-hidden>
          {BLOCKS.map((b) => {
            const w = ((diffDays(b.start, b.end) + 1) / totalDays) * 100;
            const cls = today > b.end ? "past" : b === current ? "now" : "";
            return <div key={b.id} className={cls} style={{ width: `${w}%` }} />;
          })}
        </div>
        <div className="between faint" style={{ fontSize: 12, marginTop: 6 }}>
          <span>19 oct</span><span>Paris 14 fév</span><span>Madrid mai</span>
        </div>
        <div className="legend">
          {KIND_ORDER.map((k) => (
            <span key={k}><span className="kind-dot" style={{ background: kindColor(k) }} />{KIND_LABEL[k]}</span>
          ))}
        </div>
      </div>

      <h2 className="display section-title">Les blocs</h2>
      <div className="stack">
        {BLOCKS.map((b, i) => {
          const list = days.get(b.id) ?? [];
          const isOpen = open === b.id;
          const done = today > b.end;
          return (
            <div key={b.id} className={`card block-card ${b === current ? "now" : ""}`} data-open={isOpen}>
              <button className="block-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? "" : b.id)}>
                <div className="between wrap">
                  <span className="eyebrow">Bloc {i} · cycle {b.cycle}{b === current ? " · en cours" : done ? " · terminé" : ""}</span>
                  <span className="faint" style={{ fontSize: 12 }}>
                    {formatShort(b.start)} → {formatShort(b.end)} · {blockWeeks(b)} sem
                  </span>
                </div>
                <div className="between" style={{ marginTop: 6, gap: 10, alignItems: "flex-start" }}>
                  <h3 className="display" style={{ minWidth: 0 }}>{b.name}</h3>
                  <span className="chev" style={{ marginTop: 4 }}><IconChevron size={20} /></span>
                </div>
                <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>{b.goal}</p>
                <div className="block-strip" aria-hidden>
                  {list.map((s) => (
                    <i key={s.date} className={`${s.kind === "repos" ? "s-rest" : ""} ${s.date < today ? "s-past" : ""}`}
                      style={{ ["--k" as string]: kindColor(s.kind) }} />
                  ))}
                </div>
              </button>

              {isOpen && (
                <div className="block-body">
                  {Array.from({ length: Math.ceil(list.length / 7) }, (_, w) => {
                    const week = list.slice(w * 7, w * 7 + 7);
                    const deload = week.some((s) => s.deload);
                    return (
                      <div key={w}>
                        <div className="week-label">
                          <span>Semaine {w + 1}{deload ? " · allégée" : ""}</span>
                          <span style={{ fontWeight: 600, letterSpacing: 0 }}>{formatShort(week[0].date)}</span>
                        </div>
                        {week.map((s) => {
                          const d = toDate(s.date);
                          const isToday = s.date === today;
                          return (
                            <Link key={s.date} href={`/seance?date=${s.date}`}
                              className={`pday ${isToday ? "today" : ""} ${s.date < today ? "past" : ""}`}
                              style={{ ["--k" as string]: kindColor(s.kind) }}>
                              <span className="pday-bar" aria-hidden />
                              <span className="pday-date">
                                <small>{WD[(d.getUTCDay() + 6) % 7]}</small>
                                <b>{d.getUTCDate()}</b>
                              </span>
                              <span style={{ flex: 1, minWidth: 0 }}>
                                <span className="pday-kind">{KIND_LABEL[s.kind]}{s.durationMin > 0 ? ` · ${s.durationMin} min` : ""}</span>
                                <span className="row" style={{ gap: 6 }}>
                                  <span className="item-name" style={{ minWidth: 0 }}>{s.title}</span>
                                  {loggedDates.has(s.date) && <span style={{ color: "var(--done)", flex: "none" }}><IconCheck size={16} /></span>}
                                </span>
                                {s.kind !== "repos" && (
                                  <span className="item-detail" style={{ display: "block" }}>
                                    {s.sections.flatMap((sec) => sec.items).filter((it) => !it.warmup).slice(0, 3)
                                      .map((it) => (it.load ? `${it.name} ${it.load} kg` : it.name)).join(" · ")}
                                  </span>
                                )}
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

      <details className="more" style={{ marginTop: 20 }}>
        <summary>Réglages du programme</summary>
        <div style={{ marginTop: 8 }}>
          <ProgramSettings data={data} />
          <p className="faint" style={{ fontSize: 12, marginTop: 12 }}>
            Les charges sont calculées à partir de tes maxima. Mets-les à jour dans <Link href="/progres" style={{ textDecoration: "underline" }}>Progrès</Link>.
          </p>
        </div>
      </details>
    </>
  );
}
