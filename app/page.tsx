"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadLive, type Live } from "@/lib/live";
import { Fragment, useEffect, useRef, useState } from "react";
import { addDays, formatShort, toDate } from "@/lib/dates";
import { blockWeeks, sessionFor } from "@/lib/program";
import { dayDone, nextPart, partLog, partSession } from "@/lib/parts";
import { swapBlocked, swapDays, swapWarning, unswap } from "@/lib/day-options";
import { workOf } from "@/lib/timing";
import { useData } from "@/lib/store";
import { useToday } from "@/lib/useToday";
import SeasonHero from "./components/SeasonHero";
import { autoLinkStrava } from "@/lib/strava-link";
import { KIND_LABEL, kindColor } from "./components/SessionCard";
import TopBar from "./components/TopBar";
import { GuestSeason, GuestStart } from "./components/GuestProgramme";
import { PartsBar, PartsLines, sessionCount } from "./components/DayParts";
import { MissedYesterday } from "./components/DayOptions";
import { PART_LABEL } from "@/lib/parts";

type Data = ReturnType<typeof useData>;

const WD = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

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

/** Premier mot en minuscule, sauf sigle (« SkiErg », « RDL ») : pour enchaîner les exos dans une phrase. */
const low = (t: string) => (/^[A-ZÀ-Ý][a-zà-ÿ]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);

/** Résumé d'une séance en une ligne : ses premiers exos. */
function oneLine(plan: ReturnType<typeof sessionFor>, n = 3): string {
  if (plan.skipped) return `Sautée · ${plan.skipped.reason.toLowerCase()}`;
  // « Essai 1 · Split jerk », « Essai 2 · Split jerk » → « split jerk » une seule fois
  const names = [...new Set(sessionBullets(plan).map((b) => b.name.split(" · ").pop()!.trim()).filter((x) => x && !/^\+ \d/.test(x)))].slice(0, n);
  return names.map((x, i) => (i ? low(x) : x)).join(", ");
}

/** La séance du jour en une carte : on la touche, on arrive dans Séance (c'est là qu'on la lance). */
function TodayCard({ data, today }: { data: Data; today: string }) {
  const plan = sessionFor(data, today);
  if (plan.parts?.length) return <TodayParts data={data} plan={plan} />;
  const logged = data.sessions.find((s) => s.date === today && s.source !== "strava");
  const sub = oneLine(plan);
  return (
    <Link href="/seance" className={`card v-today press${logged ? " done" : ""}`}>
      <span>
        <span className="v-k"><i style={{ background: kindColor(plan.kind) }} />Aujourd&apos;hui · {KIND_LABEL[plan.kind]}{plan.durationMin > 0 ? ` · ${plan.durationMin} min` : ""}</span>
        <b>{plan.title}</b>
        {logged ? <small className="ok">Faite · {logged.title}</small> : sub && <small>{sub}</small>}
      </span>
      <span className="v-chev" aria-hidden />
    </Link>
  );
}

/** Journée en double : une carte, deux séances (matin, soir), chacune sur sa ligne et faite à part. */
function TodayParts({ data, plan }: { data: Data; plan: ReturnType<typeof sessionFor> }) {
  const total = plan.parts!.reduce((t, p) => t + p.durationMin, 0);
  const done = dayDone(data, plan.date, plan);
  const next = nextPart(data, plan.date, plan);
  return (
    <section className={`card v-today2${done ? " done" : ""}`} aria-label="Aujourd'hui, deux séances">
      <span className="v-k">Aujourd&apos;hui · {plan.parts!.length} séances · {total} min</span>
      {plan.parts!.map((p) => {
        const s = partSession(plan, p.id);
        const log = partLog(data, plan.date, plan, p.id);
        const line = oneLine(s);
        // « Footing zone 2 » sous « Footing zone 2 » : rien à ajouter
        const sub = log ? `Faite${log.rpe ? ` · RPE ${log.rpe}` : ""}` : line.toLowerCase() === s.title.toLowerCase() ? "" : line;
        return (
          <Link key={p.id} href="/seance" className={`v-tp press${log ? " is-done" : ""}${!done && next === p.id ? " is-next" : ""}`}
            aria-label={`${PART_LABEL[p.id]} : ${s.title}${log ? ", faite" : ""}`}>
            <span className="kb" aria-hidden style={{ background: kindColor(p.kind) }} />
            <span className="t">
              <span className="v-when">{PART_LABEL[p.id]}</span>
              <b>{s.title}</b>
              {sub && <small className={log ? "ok" : undefined}>{sub}</small>}
            </span>
            <span className="r">{log ? "" : `${p.durationMin} min`}</span>
            <span className="v-chev" aria-hidden />
          </Link>
        );
      })}
    </section>
  );
}

/** Sous le J-xx : le bloc en cours, la semaine, et jusqu'à quand. */
function PhaseLine({ data, today }: { data: Data; today: string }) {
  const plan = sessionFor(data, today);
  if (!plan.block || !plan.week) return null;
  return <p className="v-phase">{plan.block.name} · semaine {plan.week} sur {blockWeeks(plan.block)} · jusqu&apos;au {formatShort(plan.block.end)}</p>;
}

/**
 * Les sept prochains jours : une ligne par jour, la durée à droite.
 * « Intervertir » : on touche un jour, puis un autre, et les deux séances changent de place.
 */
function WeekList({ data, today }: { data: Data; today: string }) {
  const [swapping, setSwapping] = useState(false);
  const [first, setFirst] = useState<string | null>(null);
  const [second, setSecond] = useState<string | null>(null);
  // en mode échange : aujourd'hui compris, et la semaine d'après aussi (pour décaler un test ou une grosse séance)
  const rows = Array.from({ length: swapping ? 14 : 7 }, (_, k) => {
    const i = swapping ? k : k + 1;
    const date = addDays(today, i);
    const d = toDate(date);
    const plan = sessionFor(data, date);
    const logged = dayDone(data, date, plan);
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
  const panelRef = useRef<HTMLDivElement>(null);

  // glisser-déposer : on attrape une séance par sa poignée et on la lâche sur un autre jour (avant ou après)
  const [drag, setDrag] = useState<{ from: string; over: string | null; dy: number } | null>(null);
  const startDrag = (e: React.PointerEvent<HTMLElement>, date: string) => {
    e.preventDefault();
    e.stopPropagation();
    const li = e.currentTarget.closest("li");
    if (!li) return;
    const y0 = e.clientY, sy0 = window.scrollY;
    let lastX = e.clientX, lastY = e.clientY, over: string | null = null, raf = 0;
    setFirst(date); setSecond(null);
    setDrag({ from: date, over: null, dy: 0 });
    navigator.vibrate?.(8);
    li.style.pointerEvents = "none";
    const look = () => {
      const hit = document.elementFromPoint(lastX, lastY)?.closest<HTMLElement>("li[data-date]");
      const d = hit?.dataset.date ?? null;
      over = d && d !== date && hit?.dataset.ok === "1" ? d : null;
      setDrag({ from: date, over, dy: lastY - y0 + window.scrollY - sy0 });
    };
    // près du haut ou du bas de l'écran, la page défile toute seule
    // (seulement une fois que la séance a vraiment bougé, pour ne pas partir tout seul si on l'attrape près d'un bord)
    const tick = () => {
      const edge = 80, h = window.innerHeight, moved = Math.abs(lastY - y0) > 24;
      const v = !moved ? 0 : lastY < edge ? -(edge - lastY) / 6 : lastY > h - edge - 70 ? (lastY - (h - edge - 70)) / 6 : 0;
      if (v) { window.scrollBy(0, v); look(); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const move = (ev: PointerEvent) => { lastX = ev.clientX; lastY = ev.clientY; look(); };
    const up = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      li.style.pointerEvents = "";
      setDrag(null);
      if (over) {
        setSecond(over);
        navigator.vibrate?.(12);
        requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
      } else setFirst(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const secondPlan = second ? rows.find((r) => r.date === second)?.plan : undefined;

  return (
    <section className="week2" aria-labelledby="week-title">
      <div className="v-sec">
        <h2 id="week-title">{swapping ? "Échanger deux séances" : "Les 7 prochains jours"}</h2>
        <span className="v-sec-r">
          <button type="button" className="v-lnk" aria-pressed={swapping} onClick={() => (swapping ? stop() : setSwapping(true))}>
            {swapping ? "Terminé" : "Intervertir"}
          </button>
          {!swapping && <Link className="v-lnk" href="/programme">Programme</Link>}
        </span>
      </div>

      {!swapping && <WeekSummary rows={rows} />}

      {swapping && (
        <div ref={panelRef} className="swap2" aria-live="polite">
          {(!first || drag) && <p>Fais glisser une séance par sa poignée <span aria-hidden>⠿</span> sur un autre jour, ou touche deux jours l&apos;un après l&apos;autre. Aujourd&apos;hui, cette semaine ou la suivante.</p>}
          {first && !drag && firstSwappedWith && (
            <>
              <p><b>{short(first)}</b> est déjà échangée avec <b>{short(firstSwappedWith)}</b>.</p>
              <button type="button" className="btn primary block" onClick={() => { unswap(data, first); stop(); }}>
                Remettre {short(first)} et {short(firstSwappedWith)} comme prévu
              </button>
            </>
          )}
          {first && !drag && !firstSwappedWith && !second && <p>Avec quel jour échanger <b>{firstPlan?.title}</b> ?</p>}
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

      <ol className={`v-list v-days ${swapping ? "is-swapping" : ""}`}>
        {rows.map((r) => {
          const { date, plan, logged, d, blocked } = r;
          const label = `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} : ${plan.title}`;
          const sub = plan.swappedWith ? `échangée avec ${short(plan.swappedWith)}` : low(oneLine(plan, 2));
          const inner = plan.parts?.length && !swapping ? (
            <>
              <span className="dn"><small>{WD[d.getUTCDay()]}</small><b>{d.getUTCDate()}</b></span>
              <PartsBar plan={plan} />
              <span className="t"><PartsLines data={data} plan={plan} /></span>
            </>
          ) : (
            <>
              <span className="dn"><small>{WD[d.getUTCDay()]}</small><b>{d.getUTCDate()}</b></span>
              <span className="kb" aria-hidden style={{ background: kindColor(plan.kind) }} />
              <span className="t">{plan.title}{sub && <small>{sub}</small>}</span>
              <span className="r">
                {swapping && blocked ? blocked : logged ? "faite" : plan.durationMin ? `${plan.durationMin} min` : ""}
              </span>
            </>
          );
          const picked = date === first || date === second;
          // repère de semaine dans la liste allongée : chaque lundi après le premier jour
          const monday = swapping && r.i > 0 && d.getUTCDay() === 1;
          return (
            <Fragment key={date}>
            {monday && <li className="v-wkdiv" aria-hidden>Semaine du {short(date)}</li>}
            <li data-date={date} data-ok={canPick(r) ? "1" : "0"}
              className={`${logged ? "is-done" : ""} ${picked ? "is-picked" : ""} ${drag?.from === date ? "is-dragging" : ""} ${drag?.over === date ? "is-over" : ""}`}
              style={drag?.from === date ? { transform: `translateY(${drag.dy}px)` } : undefined}>
              {swapping ? (
                <>
                  <button type="button" disabled={!canPick(r)} aria-pressed={picked} onClick={() => pick(date)}
                    aria-label={`${label}${blocked ? `, ${blocked}` : ""}`}>
                    {inner}
                  </button>
                  {!blocked && !plan.swappedWith && (
                    <span className="v-grip" aria-hidden onPointerDown={(e) => startDrag(e, date)}>⠿</span>
                  )}
                </>
              ) : (
                <Link href={`/seance?date=${date}`} aria-label={`${label}${logged ? ", faite" : ""}`}>{inner}</Link>
              )}
            </li>
            </Fragment>
          );
        })}
      </ol>
    </section>
  );
}

const KIND_NAME: Record<string, string> = { force: "Force", endurance: "Endurance", mixte: "Mixte", mobilite: "Mobilité", foot: "Foot", test: "Test", competition: "Compétition", repos: "Récup" };

/** En tête des 7 prochains jours : nombre de séances, temps total, et la répartition par type. */
function WeekSummary({ rows }: { rows: { plan: ReturnType<typeof sessionFor> }[] }) {
  // journée en double : deux séances, chacune comptée avec son type (force le matin, endurance le soir)
  const work = rows.filter((r) => r.plan.durationMin > 0 && r.plan.kind !== "repos").reduce((n, r) => n + sessionCount(r.plan), 0);
  const tot = rows.reduce((a, r) => a + (r.plan.durationMin || 0), 0);
  if (!tot) return null;
  const by: Record<string, number> = {};
  rows.forEach((r) => {
    const pieces = r.plan.parts?.length ? r.plan.parts : r.plan.durationMin ? [{ kind: r.plan.kind, durationMin: r.plan.durationMin }] : [];
    pieces.forEach((p) => { by[p.kind] = (by[p.kind] ?? 0) + p.durationMin; });
  });
  const kinds = Object.keys(by).sort((a, b) => by[b] - by[a]);
  const tests = rows.filter((r) => r.plan.kind === "test").length;
  return (
    <div className="card v-wsum">
      <div className="l">
        <b>{work} {work > 1 ? "séances" : "séance"} · {Math.floor(tot / 60)} h {String(tot % 60).padStart(2, "0")}</b>
        {tests > 0 && <span>dont {tests} {tests > 1 ? "tests" : "test"}</span>}
      </div>
      <div className="bar" aria-hidden>{kinds.map((k) => <i key={k} style={{ flex: by[k], background: kindColor(k as Parameters<typeof kindColor>[0]) }} />)}</div>
      <div className="leg">{kinds.map((k) => <span key={k}><i style={{ background: kindColor(k as Parameters<typeof kindColor>[0]) }} />{KIND_NAME[k] ?? k} {by[k]} min</span>)}</div>
    </div>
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
    if (cold && Date.now() - l.at < 30 * 60_000) router.replace(`/seance?date=${l.date}${l.part ? `&part=${l.part}` : ""}&focus=1`);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [router]);
  if (!live) return null;
  const rest = live.restEnd ? Math.ceil((live.restEnd - now) / 1000) : 0;
  return (
    <Link href={`/seance?date=${live.date}${live.part ? `&part=${live.part}` : ""}&focus=1`} className="resume-live">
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

  // rattache automatiquement les activités Strava évidentes (ex. séance dictée au coach + course du jour)
  useEffect(() => { if (today && !data.settings.guest) autoLinkStrava(today); }, [today, data.sessions.length]);

  if (!today) return <TopBar />;
  const guest = !!data.settings.guest;

  // profil sans programme : rien à montrer jour par jour, le questionnaire d'abord
  if (guest && !data.coachPlan) return (
    <div className="home v11">
      <TopBar />
      <GuestStart />
    </div>
  );

  // l'accueil donne la vue d'ensemble ; le reste vit dans son onglet (Séance, Programme, Progrès, Journal)
  return (
    <div className="home v11">
      <TopBar />
      <ResumeLive />
      {!guest && <SeasonHero data={data} today={today} />}
      {!guest && <PhaseLine data={data} today={today} />}
      <MissedYesterday data={data} today={today} />
      <TodayCard data={data} today={today} />
      <WeekList data={data} today={today} />
      {guest && <GuestSeason data={data} today={today} />}
    </div>
  );
}
