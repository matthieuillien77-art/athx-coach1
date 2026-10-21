"use client";

import Link from "next/link";
import { useState } from "react";
import { canPostpone, sessionFor } from "@/lib/program";
import type { AppData } from "@/lib/types";
import Postpone from "./Postpone";

/**
 * « Modifier la séance » : moins de temps, autre contrainte (lieu, matériel, fatigue…) ou décaler à demain.
 * Le coach adapte la séance prévue ; tu valides ensuite sa version pour ce jour-là.
 */
export default function ModifySession({ data, date, today }: { data: AppData; date: string; today: string }) {
  const [open, setOpen] = useState(false);
  const [postpone, setPostpone] = useState(false);
  const plan = sessionFor(data, date);
  const logged = data.sessions.some((s) => s.date === date && s.source !== "strava");
  if (logged || plan.kind === "competition") return null;
  // séance décalée : on garde le bouton d'annulation du décalage
  if (plan.postponed) return <Postpone data={data} date={date} today={today} />;

  const ask = (t: string) => `/coach?mode=idee&date=${date}&text=${encodeURIComponent(t)}`;
  const title = plan.title;

  if (postpone) return <Postpone data={data} date={date} today={today} startOpen onCancel={() => setPostpone(false)} />;

  if (!open) {
    return (
      <button className="btn small block modify-btn" onClick={() => setOpen(true)}>
        ✎ Modifier la séance
      </button>
    );
  }
  return (
    <div className="modify">
      <div className="between">
        <span className="item-name">Modifier « {title} »</span>
        <button className="btn small ghost" onClick={() => setOpen(false)}>Fermer</button>
      </div>

      <div className="eyebrow" style={{ marginTop: 12 }}>Moins de temps aujourd&apos;hui</div>
      <div className="modify-chips">
        {[20, 30, 45, 60].filter((m) => !plan.durationMin || m < plan.durationMin).map((m) => (
          <Link key={m} className="btn small" href={ask(`Je n'ai que ${m} min aujourd'hui. Adapte la séance prévue « ${title} » en gardant l'essentiel.`)}>
            {m} min
          </Link>
        ))}
      </div>

      <div className="eyebrow" style={{ marginTop: 14 }}>Autre contrainte</div>
      <div className="stack" style={{ gap: 8, marginTop: 8 }}>
        <Link className="btn small block" href={ask(`Pas accès à tout le matériel aujourd'hui (je n'ai que : ). Adapte la séance prévue « ${title} ».`)}>Matériel / lieu différent</Link>
        <Link className="btn small block" href={ask(`Je suis fatigué / un peu courbaturé aujourd'hui (précise : ). Adapte la séance prévue « ${title} ».`)}>Fatigue ou petite gêne</Link>
        <Link className="btn small block" href={ask(`Aujourd'hui je voudrais modifier la séance prévue « ${title} » : `)}>Autre chose, je l&apos;explique au coach</Link>
      </div>

      {canPostpone(data, date, today) && (
        <>
          <div className="eyebrow" style={{ marginTop: 14 }}>Pas en forme du tout</div>
          <button className="btn small ghost block" style={{ marginTop: 8 }} onClick={() => setPostpone(true)}>Décaler à demain</button>
        </>
      )}
      <p className="caption faint" style={{ margin: "12px 0 0" }}>
        Le coach te propose une version adaptée ; tu la places sur ce jour en un tap. « Revenir au plan » annule à tout moment.
      </p>
    </div>
  );
}
