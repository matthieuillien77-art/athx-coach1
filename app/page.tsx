"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadLive, type Live } from "@/lib/live";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { addDays, toDate } from "@/lib/dates";
import { blockWeeks, sessionFor } from "@/lib/program";
import { useData } from "@/lib/store";
import { useToday } from "@/lib/useToday";
import { IconBarbell, IconCamera, IconCheck, IconChevron, IconCoach, IconJournal, IconSpark, IconUser } from "./components/Icons";
import ProgramProgress from "./components/ProgramProgress";
import { acceptLink, autoLinkStrava, dismissLink, linkQuestions } from "@/lib/strava-link";
import { itemKey } from "./components/LiveSession";
import { KIND_LABEL, kindColor } from "./components/SessionCard";
import TopBar from "./components/TopBar";
import { WeighCard } from "./components/Weight";
import StravaSyncButton from "./components/StravaSyncButton";
import { motivationIndex, motivations } from "@/lib/quotes";
import { fmtPace } from "@/lib/run-profile";
import { fmtDuration } from "@/lib/run-records";

type Data = ReturnType<typeof useData>;

const WD = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Ce qu'on travaille dans la séance, en 3-4 points : un par partie (échauffement mis à part). */
function sessionPoints(plan: ReturnType<typeof sessionFor>): { label: string; value?: string }[] {
  const scheme = (t: string) => t.match(/AMRAP \d+ min|EMOM \d+ min|\d+ tours pour le temps|pour le temps|\d+\s*[×x]\s*\d+(?:[.,]\d+)?(?:\s*(?:s|min)\b)?|\d+(?:[.,]\d+)?\s*(?:min|km|m|cal)\b/i)?.[0] ?? "";
  const secs = plan.sections.filter((s) => !/échauffement|avant|après|retour au calme/i.test(s.title));
  // une seule vraie partie (foot, récup, test) : on liste directement ses exercices
  if (secs.length < 2) {
    return plan.sections.flatMap((sec) => sec.items).filter((it) => !it.warmup && !/sommeil|hydratation|recharge|2e mi-temps/i.test(it.name))
      .slice(0, 4).map((it) => ({ label: it.name.replace(/^1re mi-temps$/, "Match · 2 × 30 min"), value: /mi-temps/.test(it.name) ? "" : scheme(it.detail) }));
  }
  const use = secs;
  const out = use.map((sec) => {
    const main = sec.items.find((it) => !it.warmup) ?? sec.items[0];
    if (!main) return null;
    const title = sec.title.replace(/\s*\(.*\)\s*/, "").trim();
    if (/^(wod|metcon|benchmark)/i.test(title)) return { label: main.name.replace(/^(WOD|Metcon|Benchmark) · /, `${title} · `), value: scheme(main.detail) };
    const label = !/^(force|test|séance|cardio|brick|simulation|bloc principal|finisher)$/i.test(title) ? title : main.name;
    const value = main.load !== undefined ? `${scheme(main.detail)} · ${main.load.toLocaleString("fr-FR")} kg`.replace(/^ · /, "") : scheme(main.detail);
    return { label, value };
  }).filter(Boolean) as { label: string; value?: string }[];
  return out.slice(0, 4);
}

/** La carte d'un jour : tout ce qu'il faut pour lancer la séance en un tap. */
function DayPanel({ data, today, off, onToday }: { data: Data; today: string; off: number; onToday: () => void }) {
  const date = addDays(today, off);
  const d = toDate(date);
  const plan = sessionFor(data, date);
  const checks = data.checks[date] ?? {};
  const logged = data.sessions.find((s) => s.date === date && s.source !== "strava");
  const items = plan.sections.flatMap((sec, si) => sec.items.map((it, ii) => ({ it, key: it.key ?? itemKey(si, ii) })));
  const shown = items.filter((x) => !x.it.warmup);
  const done = items.filter((x) => checks[x.key]?.done).length;
  // activités Strava du jour qui ne sont pas la séance elle-même : affichées en plus
  const extras = data.sessions.filter((x) => x.date === date && x.source === "strava" && x.strava && x.strava.id !== logged?.stravaId);
  const q = off === 0 ? "" : `date=${date}`;
  const details = `/seance${q ? `?${q}` : ""}`;
  const points = sessionPoints(plan);

  return (
    <article className="card today-card day-card" style={{ ["--kind" as string]: kindColor(plan.kind) }}>
      <div className="between" style={{ gap: 8, alignItems: "center" }}>
        <div className="day-meta">
          <span>{off === 0 ? "Aujourd'hui" : `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`}</span>
          <span className="day-meta-k">{KIND_LABEL[plan.kind]}</span>
          {plan.durationMin > 0 && <span className="day-meta-k">{plan.durationMin} min</span>}
        </div>
        {off !== 0 && <button className="pill today-chip" onClick={onToday}>Aujourd&apos;hui ↺</button>}
      </div>

      {logged ? (
        <>
          <Link href={details} className="done-strip" draggable={false} aria-label={`${logged.title} : séance faite, voir le détail`}>
            <span className="done-strip-ic"><IconCheck size={18} /></span>
            <span className="done-strip-name">{logged.title}</span>
            <span className="done-strip-tag">Fait</span>
          </Link>
          {extras.length > 0 && (
            <ul className="extra-acts" aria-label="Activités Strava en plus">
              {extras.map((x) => (
                <li key={x.id}><span className="strava-dot" aria-hidden />{x.title}</li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <Link href={details} className="day-mini" aria-label={`Voir la séance : ${plan.title}`}>
          <h2 className="display">{plan.title}</h2>
          {points.length > 0 ? (
            <ul className="day-list">
              {points.map((pt, k) => (
                <li key={k}>
                  <span className="day-list-n">{pt.label}</span>
                  {pt.value && <span className="day-list-d">{pt.value}</span>}
                </li>
              ))}
            </ul>
          ) : <p className="day-mini-sub">{plan.focus}</p>}
          <span className="day-mini-go">
            <span className="day-mini-block">
              {plan.postponed ? "Séance décalée" : done > 0 ? `En cours · ${done}/${items.length}`
                : plan.block ? `${plan.block.name} · sem. ${plan.week}/${blockWeeks(plan.block)}${plan.deload ? " · allégée" : ""}` : ""}
            </span>
            <span className="day-mini-cta">Voir <IconChevron size={16} /></span>
          </span>
        </Link>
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
function DayDeck({ data, today, offset, setOffset, control }: {
  data: Data; today: string; offset: number; setOffset: (n: number) => void;
  /** permet à toute la page de faire glisser la carte (swipe n'importe où sur l'accueil) */
  control?: React.MutableRefObject<((d: number) => void) | null>;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const mid = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [h, setH] = useState<number | undefined>();
  const [dx, setDx] = useState(0);
  const [anim, setAnim] = useState<"" | "slide" | "instant">("");
  const pending = useRef(0);
  const dragged = useRef(false); // un glissement ne doit pas ouvrir le lien sous le doigt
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
  if (control) control.current = go;
  const settle = () => {
    if (anim !== "slide") return;
    const d = pending.current;
    pending.current = 0;
    setAnim("instant");
    setDx(0);
    if (d) setOffset(offset + d);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (anim === "slide" || (e.target as HTMLElement).closest("button,summary,input,select,textarea")) return;
    dragged.current = false;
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
    if (s0.horizontal) { dragged.current = true; setDx(x); }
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
      transform: `translateX(${pos}px)`,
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
      onDragStart={(e) => e.preventDefault()}
      onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); dragged.current = false; } }}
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
  // une phrase par jour, la même toute la journée (pas de bouton pour en changer)
  const all = motivations();
  const m = all[motivationIndex(today) % all.length];
  return (
    <figure className="motiv-line">
      <blockquote>« {m.text} »</blockquote>
      <figcaption>
        <span>— {m.by}{m.note ? <span className="faint"> · {m.note}</span> : null}</span>
      </figcaption>
    </figure>
  );
}

/** Raccourcis vers tout le reste de l'app. */
function Hub() {
  const tiles = [
    { href: "/coach?mode=seance", label: "Dicter", Icon: IconCoach, k: "force" },
    { href: "/coach?mode=seance&photo=1", label: "Photo", Icon: IconCamera, k: "mixte" },
    { href: "/coach?mode=idee", label: "Idée", Icon: IconSpark, k: "test" },
    { href: "/journal", label: "Journal", Icon: IconJournal, k: "competition" },
    { href: "/tests", label: "Tests", Icon: IconBarbell, k: "repos" },
    { href: "/reglages", label: "Profil", Icon: IconUser, k: "endurance" },
  ] as const;
  return (
    <nav className="hub-mini" aria-label="Accès rapide">
      {tiles.map(({ href, label, Icon, k }) => (
        <Link key={label} href={href} className="hub-mini-tile" style={{ ["--k" as string]: `var(--k-${k})` }}>
          <span className="hub-ic"><Icon size={18} /></span>
          <small>{label}</small>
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

/** Activités Strava du jour affiché : une carte par activité. */
function DayStrava({ data, today, date }: { data: Data; today: string; date: string }) {
  const acts = data.sessions.filter((s) => s.source === "strava" && s.strava && s.date === date)
    .sort((a, b) => (a.strava!.time ?? "").localeCompare(b.strava!.time ?? ""));
  if (!acts.length) return null;
  return (
    <div className="stack" style={{ gap: 10, marginTop: 4 }}>
      {acts.map((act) => <StravaActivityCard key={act.id} act={act} isToday={date === today} />)}
    </div>
  );
}

function StravaActivityCard({ act, isToday }: { act: Data["sessions"][number]; isToday: boolean }) {
  const st = act.strava!;
  const km = st.distanceM / 1000;
  const isRun = /Run/.test(st.sport);
  const sport = SPORT[st.sport] ?? st.sport;
  return (
    <Link href={`/seance?date=${act.date}`} className="card strava-last">
      <div className="between" style={{ gap: 8 }}>
        <span className="eyebrow"><span className="strava-dot" style={{ display: "inline-block", marginRight: 8 }} />{isToday ? "Strava aujourd'hui" : "Strava ce jour-là"}</span>
        <span className="caption muted">{st.time ? st.time.replace(":", "h") : sport}</span>
      </div>
      <div className="item-name" style={{ marginTop: 8 }}>{act.title}</div>
      {sport !== act.title && <div className="caption muted">{sport}</div>}
      <div className="strava-stats">
        {km > 0.1 && <div><b>{km.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}</b><small>km</small></div>}
        <div><b>{fmtDuration(st.movingTimeS)}</b><small>durée</small></div>
        {isRun && km > 0.5 && <div><b>{fmtPace(st.movingTimeS / km)}</b><small>/km</small></div>}
        {st.avgHr ? <div><b>{Math.round(st.avgHr)}</b><small>bpm moy.</small></div> : null}
      </div>
    </Link>
  );
}

/** Séance en cours (mode focus) : au retour dans l'app, on y retourne directement, sinon un bandeau pour reprendre. */
function ResumeLive() {
  const router = useRouter();
  const [live, setLive] = useState<Live | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const l = loadLive();
    setLive(l);
    if (!l) return;
    let cold = false;
    try { cold = sessionStorage.getItem("sthenos-booted") !== "1"; sessionStorage.setItem("sthenos-booted", "1"); } catch { /* ignore */ }
    // l'iPhone a relancé l'app pendant une séance récente : retour direct à l'exercice en cours
    if (cold && Date.now() - l.at < 30 * 60_000) router.replace(`/seance?date=${l.date}&focus=1`);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [router]);
  if (!live) return null;
  const rest = live.restEnd ? Math.ceil((live.restEnd - now) / 1000) : 0;
  return (
    <Link href={`/seance?date=${live.date}&focus=1`} className="resume-live">
      <span className="resume-dot" aria-hidden />
      <span style={{ flex: 1, minWidth: 0 }}>
        <b>Séance en cours</b>
        <small>{rest > 0 ? `Repos : ${Math.floor(rest / 60)}:${String(rest % 60).padStart(2, "0")}` : "Reprendre là où tu en étais"}</small>
      </span>
      <span className="resume-go">Reprendre ›</span>
    </Link>
  );
}

export default function TodayPage() {
  const data = useData();
  const today = useToday();
  const [offset, setOffset] = useState(0);
  const deckGo = useRef<((d: number) => void) | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  // rattache automatiquement les activités Strava évidentes (ex. séance dictée au coach + course du jour)
  useEffect(() => { if (today) autoLinkStrava(today); }, [today, data.sessions.length]);

  if (!today) return <TopBar />;

  // glisser n'importe où sur l'accueil (hors carte du jour, qui gère son propre glissé) : jour suivant / précédent
  const onTouchStart = (e: React.TouchEvent) => {
    touch.current = (e.target as HTMLElement).closest(".deck, input, textarea, button.motiv-next") ? null
      : { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const t0 = touch.current;
    touch.current = null;
    if (!t0) return;
    const dx = e.changedTouches[0].clientX - t0.x, dy = e.changedTouches[0].clientY - t0.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) deckGo.current?.(dx < 0 ? 1 : -1);
  };

  return (
    <div className="home" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <TopBar />
      <ResumeLive />
      <MotivationLine today={today} />

      <DayDeck data={data} today={today} offset={offset} setOffset={setOffset} control={deckGo} />
      <div className="deck-dots" aria-hidden><i /><i className="on" /><i /></div>


      <StravaQuestions data={data} today={today} />
      <WeighCard data={data} today={today} />

      <DayStrava data={data} today={today} date={addDays(today, offset)} />
      <div className="strava-sync-row"><StravaSyncButton /></div>
      <ProgramProgress data={data} today={today} />

      <Hub />
    </div>
  );
}
