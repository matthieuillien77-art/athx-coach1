import type { PlanStep } from "@/lib/program";

/** Le détail mouvement par mouvement d'un exercice qui en regroupe plusieurs. */
export default function Steps({ steps, big }: { steps: PlanStep[]; big?: boolean }) {
  return (
    <ol className={`steps ${big ? "big" : ""}`}>
      {steps.map((s, i) => (
        <li key={i}>
          <span className="steps-n">{i + 1}</span>
          <span style={{ minWidth: 0 }}>
            <b>{s.name}</b> <span className="steps-d">{s.detail}</span>
            {s.cue && <small>{s.cue}</small>}
          </span>
        </li>
      ))}
    </ol>
  );
}
