"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { addDays, formatLong } from "@/lib/dates";
import { blockWeeks, daysUntil, sessionFor } from "@/lib/program";
import { weeklyStreak } from "@/lib/streak";
import { useData } from "@/lib/store";
import { useToday } from "@/lib/useToday";
import { IconCheck, IconChevron } from "./components/Icons";
import { itemKey } from "./components/LiveSession";
import { KIND_LABEL, kindColor } from "./components/SessionCard";
import TopBar from "./components/TopBar";
import VerseCard from "./components/VerseCard";

export default function TodayPage() {
  const data = useData();
  const today = useToday();
  const [offset, setOffset] = useState(0);
  const [drag, setDrag] = useState(0);
  const [enter, setEnter] = useState<"" | "from-right" | "from-left">("");
  const start = useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null);

  if (!today) return <TopBar />;

  /** Changer de jour : glisser à gauche = lendemain, à droite = veille. */
  const go = (d: number) => {
    setOffset((o) => o + d);
    setEnter(d > 0 ? "from-right" : "from-left");
    setDrag(0);
  };
  const swipe = {
    onPointerDown: (e: React.PointerEvent) => {
      if ((e.target as HTMLElement).closest("a,button,summary,input")) return;
      start.current = { x: e.clientX, y: e.clientY, horizontal: null };
    },
    onPointerMove: (e: React.PointerEvent) => {
      const s0 = start.current;
      if (!s0) return;
      const dx = e.clientX - s0.x, dy = e.clientY - s0.y;
      if (s0.horizontal === null && Math.hypot(dx, dy) > 8) s0.horizontal = Math.abs(dx) > Math.abs(dy);
      if (s0.horizontal) setDrag(dx);
    },
    onPointerUp: () => {
      const s0 = start.current;
      start.current = null;
      if (s0?.horizontal && Math.abs(drag) > 60) go(drag < 0 ? 1 : -1);
      else setDrag(0);
    },
    onPointerCancel: () => { start.current = null; setDrag(0); },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    },
  };

  const date = addDays(today, offset);
  const plan = sessionFor(data, date);
  const checks = data.checks[date] ?? {};
  const logged = data.sessions.find((s) => s.date === date && s.source !== "strava");
  const strava = data.sessions.filter((s) => s.date === date && s.source === "strava");
  const paris = daysUntil(today, data.settings.parisDate);
  const madrid = daysUntil(today, data.settings.madridDate);
  const streak = weeklyStreak(data, today);

  const items = plan.sections.flatMap((sec, si) => sec.items.map((it, ii) => ({ it, key: itemKey(si, ii) })));
  const done = items.filter((x) => checks[x.key]?.done).length;
  const training = plan.kind !== "repos" && plan.kind !== "competition";
  const href = `/seance${offset === 0 ? "" : `?date=${date}`}`;

  const cta = logged
    ? { label: `Séance validée · RPE ${logged.rpe ?? "–"}`, primary: false }
    : done > 0
      ? { label: `Reprendre · ${done}/${items.length}`, primary: true }
      : { label: offset === 0 ? "Commencer la séance" : "Voir la séance", primary: offset === 0 };

  return (
    <>
      <TopBar />
      <VerseCard date={today} />

      <div
        className="day-swipe"
        {...swipe}
        tabIndex={0}
        role="group"
        aria-roledescription="carrousel"
        aria-label="Séance du jour : glisse à gauche ou à droite pour changer de jour (flèches du clavier aussi)"
      >
      <div
        key={date}
        className={`day-card ${enter}`}
        style={drag ? { transform: `translateX(${drag * 0.9}px) rotate(${drag / 60}deg)`, transition: "none" } : undefined}
        onAnimationEnd={() => setEnter("")}
      >
      <div className="between" style={{ alignItems: "flex-end" }}>
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow">
            {offset === 0 ? "Aujourd'hui" : offset === 1 ? "Demain" : offset === -1 ? "Hier" : formatLong(date).split(" ")[0]}
          </div>
          <h1 className="display" style={{ marginTop: 4, fontSize: "clamp(30px, 9.6vw, 40px)" }}>
            {formatLong(date).split(" ").slice(1).join(" ")}
          </h1>
        </div>
        {offset !== 0 && (
          <button className="pill today-chip" onClick={() => go(-offset)}>Aujourd&apos;hui</button>
        )}
      </div>
      <p className="muted" style={{ margin: "6px 0 16px", fontSize: 14 }}>
        {plan.block ? `${plan.block.name} · semaine ${plan.week}/${blockWeeks(plan.block)}` : " "}
      </p>

      {/* La séance du jour, avant tout */}
      <article className="card today-card" style={{ ["--kind" as string]: kindColor(plan.kind) }}>
        <div className="row" style={{ flexWrap: "wrap", gap: 8 }}>
          <span className="pill">
            <span className="kind-dot" style={{ background: kindColor(plan.kind) }} />
            {KIND_LABEL[plan.kind]}
          </span>
          {plan.durationMin > 0 && <span className="pill">≈ {plan.durationMin} min</span>}
          {plan.deload && <span className="pill">Semaine allégée</span>}
          {plan.custom && <span className="pill accent">Séance du coach</span>}
        </div>
        <h2 className="display">{plan.title}</h2>
        <p className="muted" style={{ margin: "6px 0 0", fontSize: 14 }}>{plan.focus}</p>

        {items.length > 0 && (
          <ul className="preview">
            {items.filter((x) => !x.it.warmup).slice(0, 4).map(({ it, key }) => (
              <li key={key} className={checks[key]?.done ? "done" : ""}>
                <span>{it.name}</span>
                {it.load !== undefined ? <b>{it.load.toLocaleString("fr-FR")} kg</b> : <span className="faint pv-detail">{it.detail.split("·")[0].trim()}</span>}
              </li>
            ))}
            {items.filter((x) => !x.it.warmup).length > 4 && <li><span className="faint">+ {items.filter((x) => !x.it.warmup).length - 4 > 1 ? `${items.filter((x) => !x.it.warmup).length - 4} autres` : "1 autre"}</span></li>}
          </ul>
        )}

        {training && items.length > 0 && !logged && done > 0 && (
          <div className="progress" style={{ marginTop: 12 }}><span style={{ width: `${(done / items.length) * 100}%` }} /></div>
        )}

        {training ? (
          <Link className={`btn block ${cta.primary ? "primary" : ""}`} style={{ marginTop: 14 }} href={href}>
            {logged && <IconCheck size={18} />} {cta.label}
          </Link>
        ) : plan.kind === "repos" ? (
          <p className="faint" style={{ margin: "12px 0 0", fontSize: 14 }}>
            Le repos fait partie du plan : cette journée compte dans ta série.
          </p>
        ) : null}
      </article>
      </div>
      <div className="swipe-dots" aria-hidden>
        {[-2, -1, 0, 1, 2].map((d) => <i key={d} className={d === 0 ? "on" : ""} />)}
        <span>Glisse pour changer de jour</span>
      </div>
      </div>

      {strava.length > 0 && training && !logged?.stravaId && (
        <Link href={href} className="notice between" style={{ marginTop: 10 }}>
          <span><span className="strava-dot" style={{ display: "inline-block", marginRight: 8 }} />
            {strava.length} activité{strava.length > 1 ? "s" : ""} Strava ce jour-là : rattache-la à ta séance.</span>
          <IconChevron size={16} />
        </Link>
      )}

      <hr className="meander" />

      <div className="grid3">
        <div className={`count ${paris <= 30 && paris >= 0 ? "hot" : ""}`}>
          <div className="eyebrow">Paris</div>
          <div className="value" style={{ marginTop: 6 }}>J−{paris}</div>
          <small>14 février</small>
        </div>
        <div className="count">
          <div className="eyebrow">Madrid</div>
          <div className="value" style={{ marginTop: 6 }}>J−{madrid}</div>
          <small>mai 2027</small>
        </div>
        <div className="count">
          <div className="eyebrow">Série</div>
          <div className="value" style={{ marginTop: 6 }}>{streak.weeks}</div>
          <small>semaine{streak.weeks > 1 ? "s" : ""} tenue{streak.weeks > 1 ? "s" : ""}</small>
        </div>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <div className="between">
          <span className="item-name">Cette semaine</span>
          <span className="num" style={{ fontSize: 22 }}>{streak.current.done}/{streak.current.planned}</span>
        </div>
        <div className="streak" aria-label="Huit dernières semaines">
          {streak.marks.map((m) => <i key={m.monday} className={m.mark} title={m.monday} />)}
        </div>
        <p className="faint" style={{ margin: "8px 0 0", fontSize: 12 }}>
          {streak.current.held
            ? "Semaine tenue. Les jours de repos comptent aussi."
            : `Encore ${streak.current.planned - streak.current.done} séance${streak.current.planned - streak.current.done > 1 ? "s" : ""} pour tenir la semaine.`}
          {" "}{streak.jokerLeft ? "Joker du bloc disponible." : "Joker du bloc utilisé."}
        </p>
      </div>
    </>
  );
}
