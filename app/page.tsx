"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { addDays, toDate } from "@/lib/dates";
import { blockWeeks, sessionFor } from "@/lib/program";
import { weeklyStreak } from "@/lib/streak";
import { useData } from "@/lib/store";
import { useToday } from "@/lib/useToday";
import { IconBarbell, IconCalendar, IconCamera, IconCheck, IconChevron, IconCoach, IconJournal, IconSpark, IconTests, IconUser } from "./components/Icons";
import ProgramProgress from "./components/ProgramProgress";
import { acceptLink, autoLinkStrava, dismissLink, linkQuestions } from "@/lib/strava-link";
import { itemKey } from "./components/LiveSession";
import { KIND_LABEL, kindColor } from "./components/SessionCard";
import TopBar from "./components/TopBar";
import Postpone from "./components/Postpone";
import { WeighCard } from "./components/Weight";
import FootMatch from "./components/FootMatch";
import StravaSyncButton from "./components/StravaSyncButton";
import { LIFTS } from "@/lib/progress";
import { motivationIndex, motivations } from "@/lib/quotes";
import { fmtPace } from "@/lib/run-profile";
import { fmtDuration } from "@/lib/run-records";

type Data = ReturnType<typeof useData>;

const WD = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** La carte d'un jour : tout ce qu'il faut pour lancer la séance en un tap. */
function DayPanel({ data, today, off, onToday }: { data: Data; today: string; off: number; onToday: () => void }) {
  const date = addDays(today, off);
  const d = toDate(date);
  const plan = sessionFor(data, date);
  const checks = data.checks[date] ?? {};
  const logged = data.sessions.find((s) => s.date === date && s.source !== "strava");
  const items = plan.sections.flatMap((sec, si) => sec.items.map((it, ii) => ({ it, key: itemKey(si, ii) })));
  const shown = items.filter((x) => !x.it.warmup);
  const done = items.filter((x) => checks[x.key]?.done).length;
  const training = plan.kind !== "competition";
  const linked = logged?.stravaId ? data.sessions.find((x) => x.strava?.id === logged.stravaId) : undefined;
  const q = off === 0 ? "" : `date=${date}`;
  const details = `/seance${q ? `?${q}` : ""}`;
  const go = `/seance?${q ? `${q}&` : ""}focus=1`;

  return (
    <article className="card today-card day-card" style={{ ["--kind" as string]: kindColor(plan.kind) }}>
      <div className="between" style={{ gap: 8, alignItems: "center" }}>
        <div className="day-meta">
          <span className="kind-dot" style={{ background: kindColor(plan.kind) }} />
          <span>{off === 0 ? "Aujourd'hui" : `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`}</span>
          <span>· {KIND_LABEL[plan.kind]}</span>
          {plan.durationMin > 0 && <span>· {plan.durationMin} min</span>}
        </div>
        {off !== 0 && <button className="pill today-chip" onClick={onToday}>Aujourd&apos;hui ↺</button>}
      </div>

      {logged ? (
        <>
          <div className="done-banner"><IconCheck size={18} /> {off === 0 ? "Séance faite aujourd'hui" : "Séance faite"}{logged.coach ? ` · coach ${logged.coach.score}/100` : ""}</div>
          <h2 className="display">{logged.title}</h2>
          {linked?.strava && plan.kind === "foot" ? <FootMatch data={data} activity={linked} compact /> : <div className="done-meta">
            {logged.durationMin ? <span><b>{logged.durationMin}</b> min</span> : null}
            {logged.rpe ? <span>RPE <b>{logged.rpe}</b></span> : null}
            {linked?.strava ? <span><span className="strava-dot" style={{ display: "inline-block", marginRight: 6 }} />{linked.strava.distanceM > 100 ? `${(linked.strava.distanceM / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km` : "Strava"}</span> : null}
          </div>}
          {logged.items && logged.items.length > 0 && plan.kind !== "foot" && (
            <ul className="preview">
              {logged.items.slice(0, 3).map((it, i) => (
                <li key={i}><span>{it.name}</span><span className="faint pv-detail">{it.done}</span></li>
              ))}
              {logged.items.length > 3 && <li><span className="faint">+ {logged.items.length - 3} exercice{logged.items.length - 3 > 1 ? "s" : ""}</span></li>}
            </ul>
          )}
          {logged.coach?.resume && <p className="muted" style={{ margin: "10px 0 0", fontSize: 14 }}>{logged.coach.resume}</p>}
          <div className="go-row">
            <Link className="btn go-btn" href={details}>Voir le détail</Link>
            <Link className="btn go-more" href={`/coach?mode=seance${q ? `&${q}` : ""}`}>{logged.coach ? "Coach" : "Raconter"}</Link>
          </div>
        </>
      ) : (
        <>
          <h2 className="display">{plan.title}</h2>
          {shown.length > 0 ? (
            <ul className="preview">
              {shown.slice(0, 3).map(({ it, key }) => (
                <li key={key} className={checks[key]?.done ? "done" : ""}>
                  <span>{it.name}</span>
                  {it.load !== undefined ? <b>{it.load.toLocaleString("fr-FR")} kg</b> : <span className="faint pv-detail">{it.detail.split("·")[0].trim()}</span>}
                </li>
              ))}
              {shown.length > 3 && <li><span className="faint">+ {shown.length - 3} exercice{shown.length - 3 > 1 ? "s" : ""}</span></li>}
            </ul>
          ) : (
            <p className="muted" style={{ margin: "8px 0 0", fontSize: 15 }}>{plan.focus}</p>
          )}
          {training && items.length > 0 && done > 0 && (
            <div className="progress" style={{ marginTop: 12 }}><span style={{ width: `${(done / items.length) * 100}%` }} /></div>
          )}
          {training ? (
            <div className="go-row">
              <Link className="btn primary go-btn" href={go}>
                <span className="go-play" aria-hidden>▶</span>
                {done > 0 ? `Reprendre · ${done}/${items.length}` : off === 0 ? "Commencer" : "Lancer"}
              </Link>
              <Link className="btn go-more" href={details} aria-label="Détails de la séance">Détails</Link>
            </div>
          ) : (
            <Link className="btn block" style={{ marginTop: 14 }} href={details}>Voir le jour J</Link>
          )}
        </>
      )}

      {plan.movedFrom && !logged && (
        <div className="caption" style={{ marginTop: 8, color: "var(--muted)" }}>↷ Séance décalée, prévue initialement le {WD[toDate(plan.movedFrom).getUTCDay()]} {toDate(plan.movedFrom).getUTCDate()}</div>
      )}
      {!logged && <Postpone data={data} date={date} today={today} />}
      {plan.block && (
        <div className="caption faint" style={{ marginTop: 10 }}>
          {plan.block.name} · semaine {plan.week}/{blockWeeks(plan.block)}{plan.deload ? " · allégée" : ""}{plan.custom ? " · séance du coach" : ""}
        </div>
      )}
    </article>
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

const SPORT: Record<string, string> = {
  Run: "Course", TrailRun: "Trail", VirtualRun: "Course (tapis)", Ride: "Vélo", VirtualRide: "Vélo (home trainer)",
  Swim: "Natation", Walk: "Marche", Hike: "Rando", WeightTraining: "Renfo", Workout: "Entraînement",
  Crossfit: "CrossFit", Rowing: "Rameur", Elliptical: "Elliptique", Yoga: "Yoga",
};

/** Mot du jour, tout en haut : verset ou phrase d'un grand personnage, en entier. */
function MotivationLine({ today }: { today: string }) {
  const all = motivations();
  const [i, setI] = useState(() => motivationIndex(today));
  const m = all[i % all.length];
  return (
    <figure className="motiv-line" aria-live="polite">
      <blockquote>« {m.text} »</blockquote>
      <figcaption>
        <span>— {m.by}{m.note ? <span className="faint"> · {m.note}</span> : null}</span>
        <button className="motiv-next" onClick={() => setI((x) => x + 1)} aria-label="Une autre phrase">↻</button>
      </figcaption>
    </figure>
  );
}

/** Raccourcis vers tout le reste de l'app. */
function Hub() {
  const tiles = [
    { href: "/programme", label: "Programme", sub: "Blocs et cycle", Icon: IconCalendar, k: "endurance" },
    { href: "/coach?mode=seance", label: "Dicter", sub: "Ma séance au coach", Icon: IconCoach, k: "force" },
    { href: "/coach?mode=seance&photo=1", label: "Photo", sub: "Écran d'ergo, montre", Icon: IconCamera, k: "mixte" },
    { href: "/coach?mode=idee", label: "Idée", sub: "Avis du coach", Icon: IconSpark, k: "test" },
    { href: "/progres", label: "Progrès", sub: "Max, courses, records", Icon: IconTests, k: "mobilite" },
    { href: "/journal", label: "Journal", sub: "Toutes mes séances", Icon: IconJournal, k: "competition" },
    { href: "/tests", label: "Tests", sub: "Mes résultats", Icon: IconBarbell, k: "repos" },
    { href: "/reglages", label: "Profil", sub: "Strava, sauvegarde", Icon: IconUser, k: "mixte" },
  ] as const;
  return (
    <nav className="hub" aria-label="Accès rapide">
      {tiles.map(({ href, label, sub, Icon, k }) => (
        <Link key={label} href={href} className="hub-tile" style={{ ["--k" as string]: `var(--k-${k})` }}>
          <span className="hub-ic"><Icon size={20} /></span>
          <span className="hub-txt"><b>{label}</b><small>{sub}</small></span>
        </Link>
      ))}
    </nav>
  );
}

/** Activités Strava à rattacher : l'app te demande quand ce n'est pas évident. */
function StravaQuestions({ data, today }: { data: Data; today: string }) {
  const asks = linkQuestions(data, today).slice(0, 3);
  if (!asks.length) return null;
  return (
    <div className="stack" style={{ gap: 8, marginTop: 12 }}>
      {asks.map(({ activity: a, plan, logged }) => {
        const st = a.strava!;
        const d = toDate(a.date);
        const km = st.distanceM / 1000;
        const target = logged?.title ?? plan.title;
        return (
          <div key={st.id} className="card strava-ask" style={{ ["--kind" as string]: kindColor(plan.kind) }}>
            <div className="eyebrow"><span className="strava-dot" style={{ display: "inline-block", marginRight: 8 }} />Nouvelle activité Strava</div>
            <p style={{ margin: "8px 0 0" }}>
              <b>{a.title}</b> · {a.date === today ? "aujourd'hui" : `${WD[d.getUTCDay()]} ${d.getUTCDate()}`}{st.time ? ` à ${st.time.replace(":", "h")}` : ""}
              {km > 0.1 ? ` · ${km.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km` : ""} · {Math.round(st.movingTimeS / 60)} min
            </p>
            <p className="muted" style={{ margin: "4px 0 0", fontSize: 14 }}>C&apos;est ta séance « {target} » ?</p>
            <div className="grid2" style={{ marginTop: 10 }}>
              <button className="btn small ghost" onClick={() => dismissLink(st.id)}>Non, à part</button>
              <button className="btn small primary" onClick={() => acceptLink(st.id)}>Oui, associer</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Où j'en suis : mes trois lifts face à mes objectifs + la semaine en cours. */
function Progress({ data, today }: { data: Data; today: string }) {
  const streak = weeklyStreak(data, today);
  return (
    <Link href="/progres" className="card prog-card">
      <div className="between">
        <span className="eyebrow">Ma progression</span>
        <span className="row" style={{ gap: 4 }}><span className="caption muted">Progrès</span><IconChevron size={16} /></span>
      </div>
      <div className="stack" style={{ gap: 12, marginTop: 12 }}>
        {LIFTS.map((l) => {
          const cur = data.maxes[l.key];
          const goal = data.goals[l.key]?.target;
          const pct = cur && goal ? Math.min(100, (cur / goal) * 100) : cur ? 100 : 0;
          return (
            <div key={l.key}>
              <div className="between" style={{ gap: 8 }}>
                <span className="text-sm" style={{ fontWeight: 600 }}>{l.short}</span>
                <span className="text-sm"><b className="num" style={{ fontSize: 18 }}>{cur ? cur.toLocaleString("fr-FR") : "–"}</b>
                  {goal ? <span className="faint"> / {goal.toLocaleString("fr-FR")} kg</span> : <span className="faint"> kg</span>}</span>
              </div>
              <div className="progress" style={{ marginTop: 6 }}><span style={{ width: `${pct}%` }} /></div>
            </div>
          );
        })}
      </div>
      <div className="between" style={{ marginTop: 16, gap: 10 }}>
        <span className="text-sm">Cette semaine <b>{streak.current.done}/{streak.current.planned}</b></span>
        <span className="text-sm">Série <b>{streak.weeks} sem.</b></span>
      </div>
      <div className="streak" aria-label="Huit dernières semaines">
        {streak.marks.map((m) => <i key={m.monday} className={m.mark} title={m.monday} />)}
      </div>
    </Link>
  );
}

/** Dernière activité Strava. */
function LastStrava({ data }: { data: Data }) {
  const last = data.sessions.filter((s) => s.source === "strava" && s.strava)
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))[0];
  if (!last?.strava) return null;
  const st = last.strava;
  const km = st.distanceM / 1000;
  const isRun = /Run/.test(st.sport);
  const d = toDate(last.date);
  return (
    <Link href="/progres" className="card strava-last">
      <div className="between" style={{ gap: 8 }}>
        <span className="eyebrow"><span className="strava-dot" style={{ display: "inline-block", marginRight: 8 }} />Dernière activité Strava</span>
        <span className="caption muted">{WD[d.getUTCDay()]} {d.getUTCDate()} {MONTHS[d.getUTCMonth()]}</span>
      </div>
      <div className="item-name" style={{ marginTop: 8 }}>{last.title}</div>
      {(SPORT[st.sport] ?? st.sport) !== last.title && <div className="caption muted">{SPORT[st.sport] ?? st.sport}</div>}
      <div className="strava-stats">
        {km > 0.1 && <div><b>{km.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}</b><small>km</small></div>}
        <div><b>{fmtDuration(st.movingTimeS)}</b><small>durée</small></div>
        {isRun && km > 0.5 && <div><b>{fmtPace(st.movingTimeS / km)}</b><small>/km</small></div>}
        {st.avgHr ? <div><b>{Math.round(st.avgHr)}</b><small>bpm moy.</small></div> : null}
      </div>
    </Link>
  );
}

export default function TodayPage() {
  const data = useData();
  const today = useToday();
  const [offset, setOffset] = useState(0);

  // rattache automatiquement les activités Strava évidentes (ex. séance dictée au coach + course du jour)
  useEffect(() => { if (today) autoLinkStrava(today); }, [today, data.sessions.length]);

  if (!today) return <TopBar />;

  return (
    <>
      <TopBar extra={<StravaSyncButton />} />
      <MotivationLine today={today} />
      <ProgramProgress data={data} today={today} />

      <DayDeck data={data} today={today} offset={offset} setOffset={setOffset} />
      <div className="swipe-dots" aria-hidden>
        {[-2, -1, 0, 1, 2].map((d) => <i key={d} className={d === 0 ? "on" : ""} />)}
        <span>Glisse pour voir les autres jours</span>
      </div>

      <StravaQuestions data={data} today={today} />
      <WeighCard data={data} today={today} />

      <h2 className="display section-title">Accès rapide</h2>
      <Hub />

      <div style={{ height: 12 }} />
      <Progress data={data} today={today} />
      <LastStrava data={data} />
    </>
  );
}
