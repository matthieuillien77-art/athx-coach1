"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { markDone } from "@/lib/strava-link";
import { canPostpone, previewPostpone, sessionFor, swapOf } from "@/lib/program";
import { update } from "@/lib/store";
import type { AppData } from "@/lib/types";
import {
  dayLabel, expressOf, missedYesterday, recoveryOf, sameWeek, setOverride, skipDay, swapCandidates, swapDays, unskip, unswap,
} from "@/lib/day-options";
import Postpone from "./Postpone";
import { kindColor } from "./SessionCard";

const REASONS = ["Fatigue", "Malade", "Douleur / blessure", "Pas le temps", "Autre"];

type Panel = null | "modify" | "skip";
type Pick = null | "demain" | "echange" | "express" | "recup" | "sauter";

/**
 * Sous les boutons de lancement : « Modifier » (le coach adapte la séance) et « Reporter / sauter »
 * (demain, échange avec un autre jour, version express, récup active, ou séance sautée avec sa raison).
 * Chaque choix se voit ensuite dans un bandeau, avec de quoi l'annuler.
 */
export default function DayOptions({ data, date, today }: { data: AppData; date: string; today: string }) {
  const [panel, setPanel] = useState<Panel>(null);
  const plan = sessionFor(data, date);
  const logged = data.sessions.some((s) => s.date === date && s.source !== "strava");
  const swapped = swapOf(data, date);
  const otherLogged = swapped && data.sessions.some((s) => s.date === swapped && s.source !== "strava");

  // états déjà choisis : un bandeau + annuler
  if (plan.skipped) {
    return (
      <div className="dayopt-state" style={{ ["--k" as string]: "var(--k-repos)" }}>
        <span><b>« {plan.skipped.title} »</b> sautée · {plan.skipped.reason.toLowerCase()}</span>
        {!logged && <button className="btn small ghost" onClick={() => unskip(date)}>Annuler</button>}
      </div>
    );
  }
  if (logged || plan.kind === "competition") return null;
  if (plan.postponed) return <Postpone data={data} date={date} today={today} />;

  const banner = swapped ? (
    <div className="dayopt-state" style={{ ["--k" as string]: kindColor(plan.kind) }}>
      <span>Échangée avec <b>{dayLabel(swapped)}</b> · {sessionFor(data, swapped).title}</span>
      {!otherLogged && <button className="btn small ghost" onClick={() => unswap(data, date)}>Annuler l&apos;échange</button>}
    </div>
  ) : null;
  if (plan.kind === "repos") return banner;
  if (date < today) return banner;

  return (
    <>
      {banner}
      <button type="button" className="v-li" aria-expanded={panel === "modify"} onClick={() => setPanel(panel === "modify" ? null : "modify")}>
        <div>Modifier la séance<small>moins de temps, matériel, fatigue</small></div><span className="v-chev" aria-hidden />
      </button>
      {panel === "modify" && <div className="v-panel"><ModifyPanel date={date} title={plan.title} durationMin={plan.durationMin} onClose={() => setPanel(null)} /></div>}
      <button type="button" className="v-li" aria-expanded={panel === "skip"} onClick={() => setPanel(panel === "skip" ? null : "skip")}>
        <div>Reporter ou sauter<small>à demain, un autre jour, ou pas du tout</small></div><span className="v-chev" aria-hidden />
      </button>
      {panel === "skip" && <div className="v-panel"><SkipPanel data={data} date={date} today={today} onClose={() => setPanel(null)} /></div>}
    </>
  );
}

/** Le coach adapte la séance prévue (moins de temps, matériel, fatigue, autre chose). */
function ModifyPanel({ date, title, durationMin, onClose }: { date: string; title: string; durationMin: number; onClose: () => void }) {
  const ask = (t: string) => `/coach?mode=idee&date=${date}&text=${encodeURIComponent(t)}`;
  return (
    <div className="modify">
      <div className="between">
        <span className="item-name">Modifier « {title} »</span>
        <button className="btn small ghost" onClick={onClose}>Fermer</button>
      </div>
      <div className="eyebrow" style={{ marginTop: 12 }}>Moins de temps aujourd&apos;hui</div>
      <div className="modify-chips">
        {[20, 30, 45, 60].filter((m) => !durationMin || m < durationMin).map((m) => (
          <Link key={m} className="btn small" href={ask(`Je n'ai que ${m} min aujourd'hui. Adapte la séance prévue « ${title} » en gardant l'essentiel.`)}>
            {m} min
          </Link>
        ))}
      </div>
      <div className="eyebrow" style={{ marginTop: 14 }}>Autre contrainte</div>
      <div className="stack" style={{ gap: 8, marginTop: 8 }}>
        <Link className="btn small block" href={ask(`Pas accès à tout le matériel aujourd'hui (je n'ai que : ). Adapte la séance prévue « ${title} ».`)}>Matériel ou lieu différent</Link>
        <Link className="btn small block" href={ask(`Je suis fatigué / un peu courbaturé aujourd'hui (précise : ). Adapte la séance prévue « ${title} ».`)}>Fatigue ou petite gêne</Link>
        <Link className="btn small block" href={ask(`Aujourd'hui je voudrais modifier la séance prévue « ${title} » : `)}>Autre chose, je l&apos;explique au coach</Link>
      </div>
    </div>
  );
}

function SkipPanel({ data, date, today, onClose }: { data: AppData; date: string; today: string; onClose: () => void }) {
  const [pick, setPick] = useState<Pick>(null);
  const [reason, setReason] = useState<string | null>(null);
  const [swapWith, setSwapWith] = useState<string | null>(null);
  const plan = sessionFor(data, date);
  const foot = plan.kind === "foot";
  const canTomorrow = canPostpone(data, date, today);
  const swaps = foot ? [] : swapCandidates(data, date);
  const express = expressOf(plan);
  const recup = plan.kind !== "mobilite" && !foot ? recoveryOf(plan) : null;
  const toggle = (p: Pick) => { setPick(pick === p ? null : p); setReason(null); setSwapWith(null); };

  return (
    <div className="dayopts">
      <div className="between">
        <span className="item-name">« {plan.title} » pas comme prévu ?</span>
        <button className="btn small ghost" onClick={onClose}>Fermer</button>
      </div>

      {(canTomorrow || swaps.length > 0) && <div className="eyebrow dayopts-h">La reporter</div>}
      {canTomorrow && (
        <Option on={pick === "demain"} onClick={() => toggle("demain")} title="À demain" sub="La suite de la semaine glisse d'un jour, les compétitions ne bougent pas">
          <Postpone data={data} date={date} today={today} startOpen onCancel={() => setPick(null)} />
        </Option>
      )}
      {swaps.length > 0 && (
        <Option on={pick === "echange"} onClick={() => toggle("echange")} title="Échanger avec un autre jour" sub="Tu fais la séance de ce jour-là aujourd'hui, et celle-ci à sa place">
          <div className="swap-list">
            {swaps.map((c) => (
              <button key={c.date} type="button" className={`swap-row ${swapWith === c.date ? "on" : ""}`} style={{ ["--k" as string]: kindColor(c.session.kind) }}
                onClick={() => setSwapWith(swapWith === c.date ? null : c.date)}>
                <span className="pday-bar" aria-hidden />
                <span className="swap-day">{dayLabel(c.date)}</span>
                <span className="swap-title">{c.session.title}</span>
              </button>
            ))}
          </div>
          {swapWith && (() => {
            const c = swaps.find((x) => x.date === swapWith)!;
            return (
              <div className="swap-confirm">
                <p className="caption" style={{ margin: 0 }}>
                  Aujourd&apos;hui : <b>{c.session.title}</b> · {dayLabel(c.date)} : <b>{plan.title}</b>
                </p>
                {c.warn && <div className="notice warn" style={{ marginTop: 8 }}>Attention : {c.warn}.</div>}
                <button className="btn small primary block" style={{ marginTop: 10 }} onClick={() => { swapDays(date, c.date); onClose(); }}>
                  Échanger avec {dayLabel(c.date)}
                </button>
              </div>
            );
          })()}
        </Option>
      )}

      <div className="eyebrow dayopts-h">Ne pas la faire en entier</div>
      {express && (
        <Option on={pick === "express"} onClick={() => toggle("express")} title={`Version express · ${express.durationMin} min`} sub="L'essentiel : échauffement court, le travail principal, une série de moins">
          <ul className="dayopt-list">
            {express.sections!.flatMap((sec) => sec.items).filter((i) => !i.warmup).map((i, k) => <li key={k}><b>{i.name}</b> {i.detail}</li>)}
          </ul>
          <button className="btn small primary block" onClick={() => { setOverride(date, express); onClose(); }}>Faire la version express</button>
        </Option>
      )}
      {recup && (
        <Option on={pick === "recup"} onClick={() => toggle("recup")} title="Récup active · 30 min" sub="Bouger doucement et mobilité, pour être frais demain">
          <button className="btn small primary block" onClick={() => { setOverride(date, recup); onClose(); }}>Remplacer par la récup active</button>
        </Option>
      )}
      <Option on={pick === "sauter"} onClick={() => toggle("sauter")} title={foot ? "Pas de match" : "Sauter la séance"} sub="La suite du programme ne bouge pas">
        <div className="reason-chips">
          {REASONS.map((r) => (
            <button key={r} type="button" className={`pill ${reason === r ? "on" : ""}`} onClick={() => setReason(r)}>{r}</button>
          ))}
        </div>
        {reason && /malade|douleur/i.test(reason) && (
          <p className="caption muted" style={{ margin: "8px 0 0" }}>Repos complet aujourd&apos;hui. Si ça dure plus de deux jours, parle-en au coach : il allégera la suite.</p>
        )}
        <button className="btn small primary block" style={{ marginTop: 10 }} disabled={!reason} onClick={() => { skipDay(date, reason!); onClose(); }}>
          {reason ? `Sauter · ${reason.toLowerCase()}` : "Choisis une raison"}
        </button>
      </Option>
    </div>
  );
}

function Option({ on, onClick, title, sub, children }: { on: boolean; onClick: () => void; title: string; sub: string; children: React.ReactNode }) {
  return (
    <div className={`dayopt ${on ? "on" : ""}`}>
      <button type="button" className="dayopt-head" aria-expanded={on} onClick={onClick}>
        <span><b>{title}</b><small>{sub}</small></span>
        <span className="dayopt-chev" aria-hidden>{on ? "▴" : "▾"}</span>
      </button>
      {on && <div className="dayopt-body">{children}</div>}
    </div>
  );
}

/**
 * Accueil : la séance d'hier n'est pas notée, on demande juste si elle a été faite.
 * Oui : tout est coché et on ouvre le ressenti. Non : elle est marquée non faite.
 */
export function MissedYesterday({ data, today }: { data: AppData; today: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const s = missedYesterday(data, today);
  if (!s) return null;
  const y = s.date;
  const todayStarted = data.sessions.some((x) => x.date === today && x.source !== "strava") || Object.values(data.checks[today] ?? {}).some((c) => c.done || c.skipped);
  const canToday = sameWeek(y, today) && !todayStarted && s.kind !== "foot" && !s.custom && !s.parts?.length && new Date(`${y}T12:00:00`).getDay() !== 0;
  const prev = open && canToday ? previewPostpone(data, y) : null;
  return (
    <section className="card v-ask" style={{ ["--k" as string]: kindColor(s.kind) }} aria-labelledby="v-ask-t">
      <span className="v-k"><i style={{ background: kindColor(s.kind) }} />Hier · pas encore notée</span>
      <b id="v-ask-t">{s.title}</b>
      <p>Tu l&apos;as faite ?</p>
      <div className="v-ask-btns">
        <button type="button" className="v-ask-yes" onClick={() => { markDone(y, s); router.push(`/seance?date=${y}&finish=1`); }}>
          Oui, je l&apos;ai faite
        </button>
        <button type="button" className="v-ask-no" onClick={() => skipDay(y, "Non faite")}>Non</button>
      </div>
      {canToday && (
        <button type="button" className="v-ask-link" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          {open ? "Garder la semaine comme elle est" : "La faire aujourd'hui à la place"}
        </button>
      )}
      {open && prev && (
        <div className="missed-preview">
          <p className="caption muted" style={{ margin: "0 0 8px" }}>La semaine glisse d&apos;un jour à partir d&apos;hier :</p>
          <div className="postpone-list">
            {prev.sessions.filter((x) => x.date >= today).slice(0, 4).map((x) => (
              <div key={x.date} className="postpone-row" style={{ ["--k" as string]: kindColor(x.kind) }}>
                <span className="postpone-day">{dayLabel(x.date)}</span>
                <span className="pday-bar" aria-hidden />
                <span style={{ minWidth: 0 }}>{x.title}</span>
              </div>
            ))}
          </div>
          {prev.dropped.length > 0 && <div className="notice warn" style={{ marginTop: 8 }}>« {prev.dropped.map((x) => x.title).join(" », « ")} » saute pour garder de la récup.</div>}
          <button className="btn small primary block" style={{ marginTop: 10 }}
            onClick={() => update((d) => ({ ...d, postponed: [...(d.postponed ?? []).filter((x) => x !== y), y] }))}>
            Faire « {s.title} » aujourd&apos;hui
          </button>
        </div>
      )}
    </section>
  );
}
