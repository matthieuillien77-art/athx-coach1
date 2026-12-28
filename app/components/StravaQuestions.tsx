"use client";

import { toDate } from "@/lib/dates";
import { acceptLink, dismissLink, linkQuestions } from "@/lib/strava-link";
import type { AppData } from "@/lib/types";
import { kindColor } from "./SessionCard";

const WD = ["dim", "lun", "mar", "mer", "jeu", "ven", "sam"];
type Data = AppData;

/** Activités Strava à rattacher : l'app te demande quand ce n'est pas évident. */
export default function StravaQuestions({ data, today }: { data: Data; today: string }) {
  const asks = linkQuestions(data, today).slice(0, 3);
  if (!asks.length) return null;
  return (
    <div className="stack" style={{ gap: 8, marginTop: 12 }}>
      {asks.map(({ activity: a, plan, logged }) => {
        const st = a.strava!;
        const d = toDate(a.date);
        const km = st.distanceM / 1000;
        const target = logged?.title ?? plan.title;
        const when = plan.part === "matin" ? " du matin" : plan.part === "soir" ? " du soir" : "";
        return (
          <div key={st.id} className="card strava-ask" style={{ ["--kind" as string]: kindColor(plan.kind) }}>
            <div className="eyebrow"><span className="strava-dot" style={{ display: "inline-block", marginRight: 8 }} />Nouvelle activité Strava</div>
            <p style={{ margin: "8px 0 0" }}>
              <b>{a.title}</b> · {a.date === today ? "aujourd'hui" : `${WD[d.getUTCDay()]} ${d.getUTCDate()}`}{st.time ? ` à ${st.time.replace(":", "h")}` : ""}
              {km > 0.1 ? ` · ${km.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km` : ""} · {Math.round(st.movingTimeS / 60)} min
            </p>
            <p className="muted" style={{ margin: "4px 0 0", fontSize: 14 }}>C&apos;est ta séance{when} « {target} » ?</p>
            <div className="grid2" style={{ marginTop: 10 }}>
              <button className="btn small ghost" onClick={() => dismissLink(st.id)}>Non, à part</button>
              <button className="btn small primary" onClick={() => acceptLink(st.id, plan.part)}>Oui, associer</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
