"use client";

import Link from "next/link";
import { useState } from "react";
import { addDays, diffDays } from "@/lib/dates";
import { createNextBlock } from "@/lib/guest-coach";
import { blockEnd } from "@/lib/guest-plan";
import { DAYS } from "@/lib/questionnaire";
import type { AppData, CoachPlan } from "@/lib/types";

const fmt = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Le programme écrit par le coach : objectif, règles, étapes, semaine type du bloc en cours. */
export default function GuestProgramme({ plan, blockIndex = plan.blocs.length - 1, compact }: { plan: CoachPlan; blockIndex?: number; compact?: boolean }) {
  const b = plan.blocs[Math.max(0, blockIndex)];
  return (
    <div className="gp">
      <p className="gp-goal">{plan.objectif_reformule}</p>
      {plan.echeance && <p className="muted gp-when">Échéance : {fmt(plan.echeance)}</p>}
      {!compact && <p className="gp-resume">{plan.resume}</p>}

      {plan.points_de_vigilance.length > 0 && (
        <div className="notice warn gp-watch">
          <b>À surveiller</b>
          <ul>{plan.points_de_vigilance.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}

      {b && (
        <section className="gp-block" aria-labelledby="gp-week">
          <h3 id="gp-week" className="display">{b.nom}</h3>
          <p className="muted" style={{ margin: "4px 0 10px" }}>{b.objectif}</p>
          {b.bilan && <p className="gp-bilan">{b.bilan}</p>}
          <ol className="gp-days">
            {b.semaine_type.map((s) => (
              <li key={s.jour}>
                <span className="d">{DAYS[s.jour - 1]}</span>
                <span className="t">{s.titre}</span>
                <span className="m">{s.duree_min} min</span>
              </li>
            ))}
          </ol>
          <ol className="gp-weeks">
            {b.progression.map((w, i) => (
              <li key={i}><b>Semaine {i + 1}{w.allegee ? " · allégée" : ""}</b> {w.theme}</li>
            ))}
          </ol>
        </section>
      )}

      {!compact && (
        <>
          <section className="gp-sec">
            <h3 className="display">Les règles</h3>
            <ul className="gp-list">{plan.principes.map((p) => <li key={p}>{p}</li>)}</ul>
          </section>
          <section className="gp-sec">
            <h3 className="display">Les étapes</h3>
            <ol className="gp-phases">
              {plan.phases.map((p, i) => (
                <li key={i}><b>{p.nom}</b> <span className="muted">· {p.semaines} sem.</span><br /><span className="muted">{p.objectif}</span></li>
              ))}
            </ol>
          </section>
          {plan.reperes.length > 0 && (
            <section className="gp-sec">
              <h3 className="display">Tes repères de départ</h3>
              <p className="muted" style={{ marginTop: 0 }}>À faire la première semaine, pour mesurer tes progrès ensuite.</p>
              <ul className="gp-list">{plan.reperes.map((r) => <li key={r.nom}><b>{r.nom}</b> : {r.comment}</li>)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

const fmtDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

/** Accueil d'un profil sans programme : le questionnaire d'abord. */
export function GuestStart() {
  return (
    <section className="card gp-start" aria-labelledby="gp-start">
      <h2 id="gp-start" className="display">Ton programme n&apos;est pas encore écrit</h2>
      <p className="muted">Réponds au questionnaire (7 étapes, une dizaine de minutes) : ton objectif, ton niveau, ton temps, ton matériel, ta santé.
        Le coach écrit ensuite ton programme, séance par séance.</p>
      <Link href="/bienvenue" className="btn primary block">Répondre au questionnaire</Link>
    </section>
  );
}

/** Où en est le programme : jours avant l'échéance, ou semaine du bloc en cours. */
export function GuestSeason({ data, today }: { data: AppData; today: string }) {
  const plan = data.coachPlan;
  if (!plan?.blocs.length) return null;
  const first = plan.blocs[0].start;
  const i = plan.blocs.findIndex((b) => today >= b.start && today <= blockEnd(b));
  const b = i >= 0 ? plan.blocs[i] : undefined;
  const week = b ? Math.floor(diffDays(b.start, today) / 7) + 1 : 0;
  let big: number, title: string, line: string;
  if (today < first) {
    big = diffDays(today, first); title = big === 1 ? "jour avant ton programme" : "jours avant ton programme"; line = `Première séance le ${fmtDay(first)}`;
  } else if (plan.echeance && plan.echeance >= today) {
    big = diffDays(today, plan.echeance); title = big === 1 ? "jour avant ton objectif" : "jours avant ton objectif"; line = `le ${fmtDay(plan.echeance)}`;
  } else if (b) {
    big = week; title = `semaine sur ${b.progression.length}`; line = b.nom;
  } else return null;
  return (
    <section className="season2" aria-labelledby="season-title">
      <h2 id="season-title" className="sr-only">Où tu en es dans ton programme</h2>
      <div className="count2">
        <span className="big" aria-hidden>{big}</span>
        <p><strong>{title}</strong>{line}</p>
      </div>
      {b && <p className="note">{b.nom} · semaine {week} sur {b.progression.length}. <Link href="/programme">Voir le programme</Link></p>}
      <NextBlock data={data} today={today} />
    </section>
  );
}

/** Fin de bloc : le coach fait le bilan et écrit le suivant (à partir de 3 jours avant la fin). */
export function NextBlock({ data, today }: { data: AppData; today: string }) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [err, setErr] = useState("");
  const plan = data.coachPlan;
  if (!plan?.blocs.length) return null;
  const end = blockEnd(plan.blocs[plan.blocs.length - 1]);
  if (today < addDays(end, -3)) return null;
  const over = today > end;
  async function go() {
    setState("busy"); setErr("");
    try { await createNextBlock(today); setState("idle"); }
    catch (e) { setState("error"); setErr(e instanceof Error ? e.message : "Le coach n'a pas répondu."); }
  }
  return (
    <div className="card stack gp-next">
      <p style={{ margin: 0 }}>{over ? `Ton bloc s'est terminé le ${fmtDay(end)}.` : `Ton bloc se termine le ${fmtDay(end)}.`} Le coach regarde ce que tu as fait et écrit les 4 semaines suivantes.</p>
      {state === "error" && <div className="notice err">{err} Tes données n&apos;ont pas bougé, tu peux réessayer.</div>}
      <button className="btn primary block" disabled={state === "busy"} onClick={() => void go()}>
        {state === "busy" ? "Le coach écrit… (1 à 2 min)" : "Écrire le bloc suivant"}
      </button>
    </div>
  );
}
