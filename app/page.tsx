"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadLive, type Live } from "@/lib/live";
import { useEffect, useRef, useState } from "react";
import { addDays, toDate } from "@/lib/dates";
import { blockWeeks, sessionFor } from "@/lib/program";
import { swapBlocked, swapDays, swapWarning, unswap } from "@/lib/day-options";
import { workOf } from "@/lib/timing";
import { dayTonnage } from "@/lib/volume";
import { useData } from "@/lib/store";
import { useToday } from "@/lib/useToday";
import { IconCheck } from "./components/Icons";
import Season from "./components/Season";
import SeasonHero from "./components/SeasonHero";
import { acceptLink, autoLinkStrava, dismissLink, linkQuestions } from "@/lib/strava-link";
import { kindColor } from "./components/SessionCard";
import TopBar from "./components/TopBar";
import { WeighCard } from "./components/Weight";
import StravaSyncButton from "./components/StravaSyncButton";
import { GuestSeason, GuestStart } from "./components/GuestProgramme";
import { motivationIndex, motivations } from "@/lib/quotes";
import { fmtPace } from "@/lib/run-profile";
import { fmtDuration } from "@/lib/run-records";

type Data = ReturnType<typeof useData>;

const WD = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];
const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

const AROUND = /échauffement|avant|après|retour au calme|récupérer|relâcher/i;
const SKIP = /sommeil|hydratation|recharge|note ton meilleur essai/i;

/** Nom court d'un exercice pour la carte : avant les « : », sans le préfixe « WOD · ». */
function shortName(name: string): string {
  return name.replace(/^(WOD|Metcon|Benchmark) · /, "$1 ").split(" : ")[0].replace(/\s*·\s*séries bonus.*$/i, "").trim();
}

/** Les exos de la séance, en puces : le travail principal, complété par l'échauffement / le retour au calme si c'est court. */
export function sessionBullets(plan: ReturnType<typeof sessionFor>, checks: Record<string, { done?: boolean }> = {}): { name: string; done: boolean }[] {
  type B = { name: string; done: boolean };
  const main: B[] = [], pre: B[] = [], post: B[] = [];
  let seenMain = false;
  plan.sections.forEach((sec, si) => {
    const its = sec.items.map((it, ii) => ({ it, done: !!checks[it.key ?? `${si}-${ii}`]?.done }));
    const title = sec.title.replace(/\s*\((\d+\s*min)\)/, " · $1").replace(/\s*\([^)]*\)/g, "").trim();
    let b: B[];
    // partie faite uniquement de paliers (montée en charge, tentatives) ou échauffement : son titre
    const real = its.filter((x) => !x.it.warmup && !SKIP.test(x.it.name));
    if (/^échauffement/i.test(sec.title) && real.length === 1) b = [{ name: shortName(real[0].it.name), done: real[0].done }];
    else if ((its.length && its.every((x) => x.it.warmup)) || /^échauffement/i.test(sec.title)) b = [{ name: title, done: its.every((x) => x.done) }];
    else b = its.filter((x) => !x.it.warmup && !SKIP.test(x.it.name)).map((x) => ({ name: shortName(x.it.name), done: x.done }));
    if (!AROUND.test(sec.title) || (!seenMain && !/^(avant|échauffement)/i.test(sec.title) && !AROUND.test(sec.title))) { seenMain = true; main.push(...b); }
    else (seenMain ? post : pre).push(...b);
  });
  // match de foot : les deux mi-temps en une ligne
  const halves = main.filter((x) => /mi-temps/.test(x.name));
  let out = halves.length ? [...main.filter((x) => !/mi-temps/.test(x.name)), { name: `Match · ${halves.length} × 30 min`, done: halves.every((h) => h.done) }] : main;
  // un seul gros bloc (metcon, brick, simulation) : ses mouvements en puces
  if (out.length === 1) {
    const item = plan.sections.flatMap((sec) => sec.items).find((it) => shortName(it.name) === out[0].name);
    const w = item ? workOf(item) : null;
    const parts = item?.steps?.length
      ? item.steps.map((st) => st.name)
      : w && w.mode === "sequence" ? w.segs.filter((sg) => !sg.rest).map((sg) => sg.name.split(" · ")[0]) : [];
    const uniq = [...new Set(parts)];
    if (uniq.length >= 2) {
      const tours = w && w.mode === "sequence" ? w.segs.find((sg) => / tour \d+\/(\d+)/.test(sg.name))?.name.match(/tour \d+\/(\d+)/)?.[1] : undefined;
      const rest = w && w.mode === "sequence" ? w.segs.find((sg) => sg.rest)?.sec : undefined;
      out = [...uniq.map((name) => ({ name, done: out[0].done })), ...(tours ? [{ name: `${tours} tours${rest ? ` · récup ${Math.round(rest / 60)} min` : ""}`, done: out[0].done }] : [])];
    }
  }
  if (out.length < 4) {
    const need = 4 - out.length;
    const p = pre.slice(-need);
    out = [...p, ...out, ...post.slice(0, need - p.length)];
  }
  const seen = new Set<string>();
  out = out.filter((x) => (seen.has(x.name) ? false : (seen.add(x.name), true)));
  return out.length > 6 ? [...out.slice(0, 5), { name: `+ ${out.length - 5} autres`, done: false }] : out;
}

/** Le jour affiché (aujourd'hui par défaut ; on glisse pour voir hier ou demain). */
function TodayBlock({ data, today, off, onToday }: { data: Data; today: string; off: number; onToday: () => void }) {
  const date = addDays(today, off);
  const d = toDate(date);
  const plan = sessionFor(data, date);
  const checks = data.checks[date] ?? {};
  const logged = data.sessions.find((s) => s.date === date && s.source !== "strava");
  const extras = data.sessions.filter((x) => x.date === date && x.source === "strava" && x.strava && x.strava.id !== logged?.stravaId);
  const q = off === 0 ? "" : `?date=${date}`;
  const bullets = plan.skipped
    ? [{ name: `Prévu : ${plan.skipped.title}`, done: false }, { name: `Raison : ${plan.skipped.reason.toLowerCase()}`, done: false }]
    : sessionBullets(plan, checks);
  const label = `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`;
  const when = off === 0 ? `${label}, aujourd'hui` : off === 1 ? `Demain, ${label}` : off === -1 ? `Hier, ${label}` : label;
  const startable = off === 0 && !logged && plan.kind !== "repos" && plan.kind !== "competition";

  return (
    <section className="today2" aria-labelledby="today-title" style={{ ["--kind" as string]: kindColor(plan.kind) }} aria-live="polite">
      <p className="when">
        <span style={{ textTransform: "none" }}>{when.charAt(0).toUpperCase() + when.slice(1)}</span>
        {off !== 0 && <button type="button" onClick={onToday}>Revenir à aujourd&apos;hui</button>}
      </p>
      <h1 id="today-title" className="display">{plan.title}</h1>

      {logged ? (
        <>
          <p className="done-line"><i aria-hidden><IconCheck size={14} /></i>Séance faite : {logged.title}</p>
          {extras.length > 0 && <p className="why">En plus sur Strava : {extras.map((x) => x.title).join(", ")}.</p>}
          <DoneStats data={data} date={date} logged={logged} plan={plan} />
          <div className="go"><Link className="btn ghost" href={`/seance${q}`}>Voir le détail de la séance</Link></div>
        </>
      ) : (
        <>
          {bullets.length > 0 && (
            <ul className="work">
              {bullets.map((b, k) => <li key={k} className={b.done ? "done" : ""}>{b.name}</li>)}
            </ul>
          )}
          {plan.focus && <p className="why">{plan.focus}</p>}
          <dl className="facts">
            {plan.durationMin > 0 && <div><dt>durée</dt><dd>{plan.durationMin} min</dd></div>}
            {plan.block && plan.week && <div><dt>{plan.block.name.toLowerCase()}</dt><dd>sem. {plan.week} / {blockWeeks(plan.block)}</dd></div>}
          </dl>
          <div className="go">
            {startable
              ? <Link className="btn primary" href="/seance?focus=1">Lancer la séance</Link>
              : <Link className="btn ghost" href={`/seance${q}`}>{plan.kind === "repos" ? "Voir la récupération" : "Voir la séance"}</Link>}
          </div>
        </>
      )}
    </section>
  );
}

/**
 * Les sept prochains jours : une ligne par jour, la durée à droite.
 * « Intervertir » : on touche un jour, puis un autre, et les deux séances changent de place.
 */
function WeekList({ data, today }: { data: Data; today: string }) {
  const [swapping, setSwapping] = useState(false);
  const [first, setFirst] = useState<string | null>(null);
  const [second, setSecond] = useState<string | null>(null);
  const rows = Array.from({ length: 7 }, (_, k) => {
    const i = k + 1;
    const date = addDays(today, i);
    const d = toDate(date);
    const plan = sessionFor(data, date);
    const logged = data.sessions.find((s) => s.date === date && s.source !== "strava");
    const blocked = swapBlocked(data, date, today);
    return { date, i, plan, logged, d, blocked };
  });
  const short = (date: string) => { const d = toDate(date); return `${WD[d.getUTCDay()]} ${d.getUTCDate()}`; };
  const firstPlan = first ? rows.find((r) => r.date === first)?.plan : undefined;
  const firstSwappedWith = firstPlan?.swappedWith;
  const stop = () => { setSwapping(false); setFirst(null); setSecond(null); };
  const pick = (date: string) => {
    if (!first || date === first) { setFirst(first === date ? null : date); setSecond(null); return; }
    setSecond(second === date ? null : date);
  };
  const canPick = (r: (typeof rows)[number]) => {
    if (r.blocked) return false;
    if (!first || r.date === first) return true;
    return !firstSwappedWith && !r.plan.swappedWith;
  };
  const warn = first && second ? swapWarning(data, first, second) : undefined;
  const secondPlan = second ? rows.find((r) => r.date === second)?.plan : undefined;

  return (
    <section className="week2" aria-labelledby="week-title">
      <div className="week2-head">
        <h2 id="week-title" className="display">Les 7 prochains jours</h2>
        <button type="button" className="week2-swap" aria-pressed={swapping} onClick={() => (swapping ? stop() : setSwapping(true))}>
          {swapping ? "Terminé" : "Intervertir"}
        </button>
      </div>

      {!swapping && <WeekSummary rows={rows} />}

      {swapping && (
        <div className="swap2" aria-live="polite">
          {!first && <p>Touche la séance à déplacer.</p>}
          {first && firstSwappedWith && (
            <>
              <p><b>{short(first)}</b> est déjà échangée avec <b>{short(firstSwappedWith)}</b>.</p>
              <button type="button" className="btn primary block" onClick={() => { unswap(data, first); stop(); }}>
                Remettre {short(first)} et {short(firstSwappedWith)} comme prévu
              </button>
            </>
          )}
          {first && !firstSwappedWith && !second && <p>Avec quel jour échanger <b>{firstPlan?.title}</b> ?</p>}
          {first && second && secondPlan && firstPlan && (
            <>
              <p className="swap2-cap">Après l&apos;échange :</p>
              <p className="swap2-after">
                <span><b>{short(first)}</b> {secondPlan.title}</span>
                <span><b>{short(second)}</b> {firstPlan.title}</span>
              </p>
              {warn && <p className="swap2-warn">Attention : {warn}.</p>}
              <button type="button" className="btn primary block" onClick={() => { swapDays(first, second); stop(); }}>
                Échanger {short(first)} et {short(second)}
              </button>
            </>
          )}
        </div>
      )}

      <ol className={`days2 ${swapping ? "is-swapping" : ""}`}>
        {rows.map((r) => {
          const { date, i, plan, logged, d, blocked } = r;
          const label = `${i === 0 ? "Aujourd'hui" : `${JOURS[d.getUTCDay()]} ${d.getUTCDate()}`} : ${plan.title}`;
          const inner = (
            <>
              <span className="d">{WD[d.getUTCDay()]} {d.getUTCDate()}</span>
              <span className="t">
                <i aria-hidden style={{ ["--k" as string]: kindColor(plan.kind) }} />{plan.title}
                {plan.swappedWith && <small>échangée avec {short(plan.swappedWith)}</small>}
              </span>
              <span className="m">
                {swapping && blocked ? blocked : logged ? "faite" : plan.durationMin ? `${plan.durationMin} min` : ""}
              </span>
            </>
          );
          const picked = date === first || date === second;
          return (
            <li key={date} className={`${i === 0 ? "is-today" : ""} ${logged ? "is-done" : ""} ${picked ? "is-picked" : ""}`}>
              {swapping ? (
                <button type="button" disabled={!canPick(r)} aria-pressed={picked} onClick={() => pick(date)}
                  aria-label={`${label}${blocked ? `, ${blocked}` : ""}`}>
                  {inner}
                </button>
              ) : (
                <Link href={i === 0 ? "/seance" : `/seance?date=${date}`} aria-label={`${label}${logged ? ", faite" : ""}`}>{inner}</Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const KIND_NAME: Record<string, string> = { force: "Force", endurance: "Endurance", mixte: "Mixte", mobilite: "Mobilité", foot: "Foot", test: "Test", competition: "Compétition", repos: "Récup" };

/** En tête des 7 prochains jours : nombre de séances, temps total, et la répartition par type. */
function WeekSummary({ rows }: { rows: { plan: ReturnType<typeof sessionFor> }[] }) {
  const work = rows.filter((r) => r.plan.durationMin > 0 && r.plan.kind !== "repos");
  const tot = rows.reduce((a, r) => a + (r.plan.durationMin || 0), 0);
  if (!tot) return null;
  const by: Record<string, number> = {};
  rows.forEach((r) => { if (r.plan.durationMin) by[r.plan.kind] = (by[r.plan.kind] ?? 0) + r.plan.durationMin; });
  const kinds = Object.keys(by).sort((a, b) => by[b] - by[a]);
  const tests = rows.filter((r) => r.plan.kind === "test").length;
  return (
    <div className="week2-sum">
      <div className="l">
        <b>{work.length} {work.length > 1 ? "séances" : "séance"} · {Math.floor(tot / 60)} h {String(tot % 60).padStart(2, "0")}</b>
        {tests > 0 && <span>dont {tests} {tests > 1 ? "tests" : "test"}</span>}
      </div>
      <div className="bar" aria-hidden>{kinds.map((k) => <i key={k} style={{ flex: by[k], background: kindColor(k as Parameters<typeof kindColor>[0]) }} />)}</div>
      <div className="leg">{kinds.map((k) => <span key={k}><i style={{ background: kindColor(k as Parameters<typeof kindColor>[0]) }} />{KIND_NAME[k] ?? k} {by[k]} min</span>)}</div>
    </div>
  );
}

const frN = (n: number, d = 1) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });

/** Séance faite : trois chiffres de la séance (durée, volume ou distance, ressenti ou cardio, exos). */
function DoneStats({ data, date, logged, plan }: { data: Data; date: string; logged: Data["sessions"][number]; plan: ReturnType<typeof sessionFor> }) {
  const st = logged.stravaId ? data.sessions.find((x) => x.strava?.id === logged.stravaId)?.strava : undefined;
  const out: { v: string; l: string }[] = [];
  const mins = logged.durationMin ?? (st ? Math.round(st.movingTimeS / 60) : undefined);
  if (mins) out.push({ v: mins >= 60 ? `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")}` : `${mins} min`, l: "durée" });
  const km = st && st.distanceM > 500 ? st.distanceM / 1000 : 0;
  const ton = dayTonnage(data, date);
  if (km && (logged.kind === "endurance" || logged.kind === "foot" || !ton)) out.push({ v: `${frN(km)} km`, l: "distance" });
  else if (ton > 0) out.push({ v: ton >= 1000 ? `${frN(ton / 1000)} t` : `${Math.round(ton)} kg`, l: "soulevés" });
  if (logged.rpe) out.push({ v: `${logged.rpe}/10`, l: "ressenti" });
  if (out.length < 3 && st?.avgHr) out.push({ v: `${Math.round(st.avgHr)}`, l: "bpm moy." });
  const checks = data.checks[date] ?? {};
  const keys = plan.sections.flatMap((sec, si) => sec.items.map((it, ii) => it.key ?? `${si}-${ii}`));
  const done = keys.filter((k) => checks[k]?.done).length;
  if (out.length < 3 && done > 0) out.push({ v: `${done}/${keys.length}`, l: "exos" });
  if (!out.length) return null;
  return (
    <dl className="facts">
      {out.slice(0, 3).map((x) => <div key={x.l}><dt>{x.l}</dt><dd>{x.v}</dd></div>)}
    </dl>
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
    <figure className="verse2">
      <blockquote>« {m.text} »</blockquote>
      <figcaption>{m.by}{m.note ? `, ${m.note}` : ""}</figcaption>
    </figure>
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
  const touch = useRef<{ x: number; y: number } | null>(null);

  // rattache automatiquement les activités Strava évidentes (ex. séance dictée au coach + course du jour)
  useEffect(() => { if (today && !data.settings.guest) autoLinkStrava(today); }, [today, data.sessions.length]);

  if (!today) return <TopBar />;
  const guest = !!data.settings.guest;

  // glisser sur le bloc du jour : jour suivant / précédent (flèches du clavier aussi)
  const onTouchStart = (e: React.TouchEvent) => {
    touch.current = (e.target as HTMLElement).closest("input, textarea, button") ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const t0 = touch.current;
    touch.current = null;
    if (!t0) return;
    const dx = e.changedTouches[0].clientX - t0.x, dy = e.changedTouches[0].clientY - t0.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) setOffset((o) => o + (dx < 0 ? 1 : -1));
  };

  // profil sans programme : rien à montrer jour par jour, le questionnaire d'abord
  if (guest && !data.coachPlan) return (
    <div className="home home2">
      <TopBar />
      <GuestStart />
      <MotivationLine today={today} />
    </div>
  );

  return (
    <div className="home home2">
      <TopBar />
      <ResumeLive />
      {!guest && <SeasonHero data={data} today={today} />}
      <div
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onKeyDown={(e) => { if (e.key === "ArrowRight") setOffset((o) => o + 1); if (e.key === "ArrowLeft") setOffset((o) => o - 1); }}
        tabIndex={-1}
        style={{ outline: "none" }}
      >
        <TodayBlock data={data} today={today} off={offset} onToday={() => setOffset(0)} />
      </div>

      <div className="extras">
        {!guest && <StravaQuestions data={data} today={today} />}
        <WeighCard data={data} today={today} />
        {!guest && <DayStrava data={data} today={today} date={addDays(today, offset)} />}
      </div>

      <WeekList data={data} today={today} />
      {guest ? <GuestSeason data={data} today={today} /> : <Season data={data} today={today} hideCount />}

      {!guest && <div className="extras"><div className="strava-sync-row"><StravaSyncButton /></div></div>}

      <MotivationLine today={today} />
    </div>
  );
}
