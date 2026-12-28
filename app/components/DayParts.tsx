"use client";

// Journée en double dans une liste de jours (accueil, programme) : les deux séances se voient,
// chacune sur sa ligne avec « Matin » / « Soir », sa durée, et coche quand elle est faite.

import { PART_LABEL, partLog, partSession } from "@/lib/parts";
import type { PlanSession } from "@/lib/program";
import type { AppData } from "@/lib/types";
import { IconCheck } from "./Icons";
import { kindColor } from "./SessionCard";

/** Barre de couleur partagée : une couleur par séance. */
export function PartsBar({ plan }: { plan: PlanSession }) {
  return (
    <span className="kb two" aria-hidden>
      {plan.parts!.map((p) => <i key={p.id} style={{ background: kindColor(p.kind) }} />)}
    </span>
  );
}

/** Les deux séances, une ligne chacune (titre + durée ou « faite »). */
export function PartsLines({ data, plan, check }: { data: AppData; plan: PlanSession; check?: boolean }) {
  return (
    <span className="v-parts">
      {plan.parts!.map((p) => {
        const done = !!partLog(data, plan.date, plan, p.id);
        return (
          <span key={p.id} className={`pl${done ? " is-done" : ""}`}>
            <span className="v-when">{PART_LABEL[p.id]}</span>
            <span className="pt">{partSession(plan, p.id).title}</span>
            <span className="pr">
              {done ? (check ? <IconCheck size={16} /> : "faite") : `${p.durationMin} min`}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Nombre de séances d'un jour (2 les jours en double). */
export const sessionCount = (plan: PlanSession) => plan.parts?.length || 1;
