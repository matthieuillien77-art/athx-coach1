"use client";

import { useState } from "react";
import type { PlanItem, PlanStep } from "@/lib/program";
import { workOf } from "@/lib/timing";
import WorkTimer from "./WorkTimer";

/** Le détail mouvement par mouvement ; les mouvements en temps ont leur propre chrono. */
export default function Steps({ steps, big, timers }: { steps: PlanStep[]; big?: boolean; timers?: boolean }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <ol className={`steps ${big ? "big" : ""}`}>
      {steps.map((s, i) => {
        const w = timers ? workOf({ name: s.name, detail: s.detail } as PlanItem) : null;
        const timed = w && w.mode !== "stopwatch" ? w : null;
        return (
          <li key={i}>
            <span className="steps-n">{i + 1}</span>
            <span style={{ minWidth: 0, flex: 1 }}>
              <span className="steps-line">
                <span><b>{s.name}</b> <span className="steps-d">{s.detail}</span></span>
                {timed && (
                  <button type="button" className={`btn small steps-t ${open === i ? "on" : ""}`}
                    onClick={() => setOpen(open === i ? null : i)} aria-label={`Chrono : ${s.name}`}>⏱</button>
                )}
              </span>
              {s.cue && <small>{s.cue}</small>}
              {timed && open === i && (
                <div style={{ marginTop: 8 }}>
                  <WorkTimer work={timed} compact onDone={() => setOpen(null)} />
                </div>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
