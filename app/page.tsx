"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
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

type Data = ReturnType<typeof useData>;

/** Le panneau d'un jour : date + carte de la séance. */
function DayPanel({ data, today, off, onToday }: { data: Data; today: string; off: number; onToday: () => void }) {
  const date = addDays(today, off);
  const plan = sessionFor(data, date);
  const checks = data.checks[date] ?? {};
  const logged = data.sessions.find((s) => s.date === date && s.source !== "strava");
  const items = plan.sections.flatMap((sec, si) => sec.items.map((it, ii) => ({ it, key: itemKey(si, ii) })));
  const shown = items.filter((x) => !x.it.warmup);
  const done = items.filter((x) => checks[x.key]?.done).length;
  const training = plan.kind !== "repos" && plan.kind !== "competition";
  const href = `/seance${off === 0 ? "" : `?date=${date}`}`;
  const cta = logged
    ? { label: `Séance validée · RPE ${logged.rpe ?? "–"}`, primary: false }
    : done > 0
      ? { label: `Reprendre · ${done}/${items.length}`, primary: true }
      : { label: off === 0 ? "Commencer la séance" : "Voir la séance", primary: off === 0 };

  return (
    <>
      <div className="between" style={{ alignItems: "flex-end" }}>
        <div style={{ minWidth: 0 }}>
          <div className="eyebrow">
            {off === 0 ? "Aujourd'hui" : off === 1 ? "Demain" : off === -1 ? "Hier" : formatLong(date).split(" ")[0]}
          </div>
          <h1 className="display" style={{ marginTop: 4, fontSize: "clamp(30px, 9.6vw, 40px)" }}>
            {formatLong(date).split(" ").slice(1).join(" ")}
          </h1>
        </div>
        {off !== 0 && (
          <button className="pill today-chip" onClick={onToday}>Aujourd&apos;hui</button>
        )}
      </div>
      <p className="muted" style={{ margin: "6px 0 16px", fontSize: 14 }}>
        {plan.block ? `${plan.block.name} · semaine ${plan.week}/${blockWeeks(plan.block)}` : "\u00a0"}
      </p>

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

        {shown.length > 0 && (
          <ul className="preview">
            {shown.slice(0, 4).map(({ it, key }) => (
              <li key={key} className={checks[key]?.done ? "done" : ""}>
                <span>{it.name}</span>
                {it.load !== undefined ? <b>{it.load.toLocaleString("fr-FR")} kg</b> : <span className="faint pv-detail">{it.detail.split("·")[0].trim()}</span>}
              </li>
            ))}
            {shown.length > 4 && <li><span className="faint">+ {shown.length - 4 > 1 ? `${shown.length - 4} autres` : "1 autre"}</span></li>}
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
    </>
  );
}

const GAP = 16;

/**
 * Jeu de cartes : la veille, le jour et le lendemain sont posés côte à côte.
 * La carte suit le doigt ; au lâcher, elle part (ou revient) avec une transition,
 * puis le jeu se recentre sans saut. Les cartes voisines sont un peu plus petites et estompées.
 */
function DayDeck({ data, today, offset, setOffset }: { data: Data; today: string; offset: number; setOffset: (n: number) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const mid = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [h, setH] = useState<number | undefined>();
  const [dx, setDx] = useState(0);
  const [anim, setAnim] = useState<"" | "slide" | "instant">("");
  const pending = useRef(0);
  const start = useRef<{ x: number; y: number; t: number; horizontal: boolean | null } | null>(null);

  useLayoutEffect(() => {
    const el = wrap.current, m = mid.current;
    if (!el || !m) return;
    const ro = new ResizeObserver(() => { setW(el.clientWidth - 32); setH(m.offsetHeight); });
    ro.observe(el);
    ro.observe(m);
    return () => ro.disconnect();
  }, [offset]);

  // après le recentrage instantané, on réactive les transitions
  useEffect(() => {
    if (anim !== "instant") return;
    const r = requestAnimationFrame(() => setAnim(""));
    return () => cancelAnimationFrame(r);
  }, [anim]);

  const step = w + GAP;
  const go = (d: number) => {
    if (anim === "slide" || !w) return;
    pending.current = d;
    setAnim("slide");
    setDx(-d * step);
  };
  const settle = () => {
    if (anim !== "slide") return;
    const d = pending.current;
    pending.current = 0;
    setAnim("instant");
    setDx(0);
    if (d) setOffset(offset + d);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (anim === "slide" || (e.target as HTMLElement).closest("a,button,summary,input,select,textarea")) return;
    start.current = { x: e.clientX, y: e.clientY, t: performance.now(), horizontal: null };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const s0 = start.current;
    if (!s0) return;
    const x = e.clientX - s0.x, y = e.clientY - s0.y;
    if (s0.horizontal === null && Math.hypot(x, y) > 8) {
      s0.horizontal = Math.abs(x) > Math.abs(y) * 1.2;
      if (s0.horizontal) (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    if (s0.horizontal) setDx(x);
  };
  const onPointerUp = () => {
    const s0 = start.current;
    start.current = null;
    if (!s0?.horizontal) return;
    const speed = Math.abs(dx) / Math.max(1, performance.now() - s0.t); // px/ms
    if (Math.abs(dx) > w * 0.28 || (speed > 0.5 && Math.abs(dx) > 30)) go(dx < 0 ? 1 : -1);
    else { pending.current = 0; setAnim("slide"); setDx(0); }
  };

  const style = (i: number): React.CSSProperties => {
    const pos = i * step + dx;
    const r = Math.min(1, Math.abs(pos) / (step || 1));
    return {
      transform: `translateX(${pos}px) scale(${1 - 0.06 * r})`,
      opacity: 1 - 0.55 * r,
      transition: anim === "slide" ? "transform .32s cubic-bezier(.2,.8,.2,1), opacity .32s" : "none",
    };
  };

  return (
    <div
      ref={wrap}
      className="deck"
      style={{ height: h }}
      tabIndex={0}
      role="group"
      aria-roledescription="carrousel"
      aria-label="Séance du jour : glisse la carte à gauche ou à droite pour changer de jour (flèches du clavier aussi)"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}
    >
      {[-1, 0, 1].map((i) => (
        <div
          key={offset + i}
          ref={i === 0 ? mid : undefined}
          className="deck-card"
          style={style(i)}
          aria-hidden={i !== 0}
          onTransitionEnd={i === 0 ? (e) => { if (e.propertyName === "transform") settle(); } : undefined}
        >
          <DayPanel data={data} today={today} off={offset + i} onToday={() => setOffset(0)} />
        </div>
      ))}
    </div>
  );
}

export default function TodayPage() {
  const data = useData();
  const today = useToday();
  const [offset, setOffset] = useState(0);

  if (!today) return <TopBar />;

  const date = addDays(today, offset);
  const plan = sessionFor(data, date);
  const logged = data.sessions.find((s) => s.date === date && s.source !== "strava");
  const strava = data.sessions.filter((s) => s.date === date && s.source === "strava");
  const paris = daysUntil(today, data.settings.parisDate);
  const madrid = daysUntil(today, data.settings.madridDate);
  const streak = weeklyStreak(data, today);
  const training = plan.kind !== "repos" && plan.kind !== "competition";
  const href = `/seance${offset === 0 ? "" : `?date=${date}`}`;

  return (
    <>
      <TopBar />
      <VerseCard date={today} />

      <DayDeck data={data} today={today} offset={offset} setOffset={setOffset} />
      <div className="swipe-dots" aria-hidden>
        {[-2, -1, 0, 1, 2].map((d) => <i key={d} className={d === 0 ? "on" : ""} />)}
        <span>Glisse pour changer de jour</span>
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
