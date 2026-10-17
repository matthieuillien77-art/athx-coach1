"use client";

import Link from "next/link";
import { useState } from "react";
import { addDays, diffDays, formatShort, mondayOf, toDate } from "@/lib/dates";
import { BLOCKS, blockFor, blockWeeks, progressInProgram, weekSessions } from "@/lib/program";
import { useData } from "@/lib/store";
import { useToday } from "@/lib/useToday";
import { IconCheck, IconChevron } from "../components/Icons";
import { kindColor } from "../components/SessionCard";
import ProgramSettings from "../components/ProgramSettings";
import TopBar from "../components/TopBar";

export default function ProgrammePage() {
  const data = useData();
  const today = useToday();
  const [weekOffset, setWeekOffset] = useState(0);
  if (!today) return <TopBar />;

  const monday = addDays(mondayOf(today), weekOffset * 7);
  const days = weekSessions(data, monday);
  const current = blockFor(today);
  const shown = blockFor(monday) ?? blockFor(addDays(monday, 6));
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
      </div>

      <div className="between section-title">
        <div>
          <h2 className="display">Semaine du {formatShort(monday)}</h2>
          {shown && (
            <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>
              {shown.name}
              {blockFor(monday) ? ` · semaine ${Math.floor(diffDays(shown.start, monday) / 7) + 1}/${blockWeeks(shown)}` : ""}
            </div>
          )}
        </div>
        <div className="row">
          <button className="icon-btn" aria-label="Semaine précédente" onClick={() => setWeekOffset((w) => w - 1)}>
            <IconChevron dir="left" size={18} />
          </button>
          <button className="icon-btn" aria-label="Semaine suivante" onClick={() => setWeekOffset((w) => w + 1)}>
            <IconChevron size={18} />
          </button>
        </div>
      </div>

      <div className="card" style={{ paddingTop: 4, paddingBottom: 4 }}>
        {days.map((s) => {
          const d = toDate(s.date);
          const isToday = s.date === today;
          const done = loggedDates.has(s.date);
          return (
            <div key={s.date} className={`day ${isToday ? "today" : ""}`}>
              <div className="day-date">
                <div className="eyebrow" style={{ fontSize: 12 }}>
                  {["lun", "mar", "mer", "jeu", "ven", "sam", "dim"][(d.getUTCDay() + 6) % 7]}
                </div>
                <div className="d">{d.getUTCDate()}</div>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row">
                  <span className="kind-dot" style={{ background: kindColor(s.kind) }} />
                  <span className="item-name">{s.title}</span>
                  {done && <span style={{ color: "var(--accent)" }}><IconCheck size={16} /></span>}
                </div>
                <div className="item-detail">
                  {s.sections
                    .flatMap((sec) => sec.items)
                    .filter((i) => !i.warmup)
                    .slice(0, 3)
                    .map((i) => (i.load ? `${i.name} ${i.load} kg` : i.name))
                    .join(" · ")}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {weekOffset !== 0 && (
        <button className="btn small" style={{ marginTop: 10 }} onClick={() => setWeekOffset(0)}>
          Revenir à cette semaine
        </button>
      )}

      <h2 className="display section-title">Les blocs</h2>
      <div className="stack">
        {BLOCKS.map((b, i) => (
          <div key={b.id} className="card" style={b === current ? { borderColor: "var(--accent)" } : undefined}>
            <div className="between wrap">
              <span className="eyebrow">Bloc {i} · cycle {b.cycle}</span>
              <span className="faint" style={{ fontSize: 12 }}>
                {formatShort(b.start)} → {formatShort(b.end)} · {blockWeeks(b)} sem
              </span>
            </div>
            <h3 className="display" style={{ marginTop: 6 }}>{b.name}</h3>
            <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>{b.goal}</p>
          </div>
        ))}
      </div>

      <h2 className="display section-title">Réglages du programme</h2>
      <ProgramSettings data={data} />

      <p className="faint" style={{ fontSize: 12, marginTop: 16 }}>
        Les charges sont calculées à partir de tes maxima. Mets-les à jour dans <Link href="/progres" style={{ textDecoration: "underline" }}>Progrès</Link>.
      </p>
    </>
  );
}
