"use client";

import { alternatives, toOverride } from "@/lib/alternatives";
import { update } from "@/lib/store";
import type { AppData } from "@/lib/types";
import { KIND_LABEL, kindColor } from "./SessionCard";

/** « Lancer une autre » : 3 séances proposées selon le programme et la charge de la semaine. */
export default function AltPicker({ data, date, onPicked, onCoach }: {
  data: AppData; date: string; onPicked: () => void; onCoach: () => void;
}) {
  const alts = alternatives(data, date);
  return (
    <div className="alts">
      {alts.map((a) => (
        <div key={a.id} className="alt" style={{ ["--k" as string]: kindColor(a.kind) }}>
          <div className="alt-head">
            <span className="alt-kind">{KIND_LABEL[a.kind]} · {a.durationMin} min</span>
          </div>
          <div className="alt-title">{a.title}</div>
          <p className="alt-why">{a.why}</p>
          <ul className="alt-list">
            {a.sections.filter((s) => !/échauffement|retour au calme/i.test(s.title)).map((s) => (
              <li key={s.title}><b>{s.title}</b> {s.items.map((i) => i.name.replace(/^(WOD|Metcon|Benchmark) · /, "")).join(", ")}</li>
            ))}
          </ul>
          <button className="btn primary block" onClick={() => {
            update((d) => ({ ...d, overrides: { ...d.overrides, [date]: toOverride(a) } }));
            onPicked();
          }}>Faire celle-ci</button>
        </div>
      ))}
      <button className="btn ghost block small" onClick={onCoach}>Autre chose : demander au coach</button>
    </div>
  );
}
