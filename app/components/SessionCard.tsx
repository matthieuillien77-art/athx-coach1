import Link from "next/link";
import type { PlanSession } from "@/lib/program";
import type { SessionKind } from "@/lib/types";

export const KIND_LABEL: Record<SessionKind, string> = {
  force: "Force",
  endurance: "Endurance",
  mixte: "Mixte",
  mobilite: "Mobilité",
  test: "Test",
  repos: "Repos",
  competition: "Compétition",
};

export const kindColor = (k: SessionKind) =>
  k === "competition" ? "var(--accent)" : `var(--${k})`;

export default function SessionCard({ session }: { session: PlanSession }) {
  return (
    <article className="card session">
      <div className="session-head">
        <div className="row" style={{ marginBottom: 10, flexWrap: "wrap" }}>
          <span className="pill">
            <span className="kind-dot" style={{ background: kindColor(session.kind) }} />
            {KIND_LABEL[session.kind]}
          </span>
          {session.durationMin > 0 && <span className="pill">≈ {session.durationMin} min</span>}
          {session.deload && <span className="pill">Semaine allégée</span>}
          {session.custom && <span className="pill accent">Séance du coach</span>}
        </div>
        <h2 className="display">{session.title}</h2>
        <p className="muted" style={{ margin: "8px 0 0", fontSize: 14 }}>{session.focus}</p>
      </div>
      {session.sections.map((sec) => (
        <div className="session-block" key={sec.title}>
          <div className="eyebrow">{sec.title}</div>
          {sec.items.map((it, i) => (
            <div className="item" key={`${it.name}-${i}`}>
              <div style={{ minWidth: 0 }}>
                <div className="item-name">{it.name}</div>
                <div className="item-detail">{it.detail}</div>
                {it.testId && (
                  <Link href={`/tests?t=${it.testId}`} className="btn small" style={{ marginTop: 8 }}>
                    Saisir le résultat
                  </Link>
                )}
              </div>
              {it.load !== undefined && (
                <div className="load">
                  {it.load.toLocaleString("fr-FR")}<small>kg</small>
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
    </article>
  );
}
