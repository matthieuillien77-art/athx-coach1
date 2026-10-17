"use client";

import { useState } from "react";
import { formatLong, mondayOf, formatShort } from "@/lib/dates";
import { update, uid, useData } from "@/lib/store";
import type { SessionKind, SessionLog } from "@/lib/types";
import { useToday } from "@/lib/useToday";
import { IconPlus, IconSync } from "../components/Icons";
import LogSheet from "../components/LogSheet";
import { KIND_LABEL, kindColor } from "../components/SessionCard";
import TopBar from "../components/TopBar";

type StravaActivity = {
  id: number; name: string; sport: string; date: string; distanceM: number;
  movingTimeS: number; elevationM?: number; avgHr?: number; maxHr?: number;
};

function stravaKind(sport: string): SessionKind {
  const s = sport.toLowerCase();
  if (s.includes("weight") || s.includes("crossfit") || s.includes("workout") || s.includes("hiit")) return "mixte";
  if (s.includes("yoga") || s.includes("pilates")) return "mobilite";
  return "endurance";
}

export default function JournalPage() {
  const data = useData();
  const today = useToday();
  const [sheet, setSheet] = useState<{ log?: SessionLog } | null>(null);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone?: "warn" | "err" } | null>(null);

  async function importStrava() {
    setImporting(true);
    setMessage(null);
    try {
      const last = data.sessions.filter((s) => s.source === "strava").map((s) => s.date).sort().pop();
      const after = last ? Math.floor(new Date(`${last}T00:00:00`).getTime() / 1000) - 86_400 : undefined;
      const res = await fetch(`/api/strava/activities${after ? `?after=${after}` : ""}`, { cache: "no-store" });
      if (res.status === 401) {
        setMessage({ text: "Strava n'est pas connecté. Va dans Réglages pour le brancher.", tone: "warn" });
        return;
      }
      if (!res.ok) throw new Error();
      const { activities } = (await res.json()) as { activities: StravaActivity[] };
      const known = new Set(data.sessions.map((s) => s.strava?.id).filter(Boolean));
      const fresh: SessionLog[] = activities
        .filter((a) => !known.has(a.id))
        .map((a) => ({
          id: uid(),
          date: a.date,
          title: a.name,
          kind: stravaKind(a.sport),
          source: "strava",
          durationMin: Math.round(a.movingTimeS / 60),
          strava: { id: a.id, sport: a.sport, distanceM: a.distanceM, movingTimeS: a.movingTimeS, avgHr: a.avgHr, maxHr: a.maxHr, elevationM: a.elevationM },
        }));
      if (fresh.length) {
        update((d) => ({ ...d, sessions: [...d.sessions, ...fresh].sort((a, b) => b.date.localeCompare(a.date)) }));
      }
      setMessage({ text: fresh.length ? `${fresh.length} activité(s) importée(s).` : "Rien de nouveau sur Strava." });
    } catch {
      setMessage({ text: "Import impossible pour le moment. Réessaie plus tard.", tone: "err" });
    } finally {
      setImporting(false);
    }
  }

  function remove(id: string) {
    if (!confirm("Supprimer cette séance du journal ?")) return;
    update((d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== id) }));
  }

  // Regroupement par semaine
  const groups = new Map<string, SessionLog[]>();
  for (const s of data.sessions) {
    const k = mondayOf(s.date);
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }

  return (
    <>
      <TopBar />
      <div className="between" style={{ alignItems: "flex-end" }}>
        <div>
          <div className="eyebrow">Journal</div>
          <h1 className="display" style={{ marginTop: 6 }}>Tes séances</h1>
        </div>
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        <button className="btn" onClick={importStrava} disabled={importing}>
          <IconSync size={18} /> {importing ? "Import…" : "Strava"}
        </button>
        <button className="btn primary" onClick={() => setSheet({})} disabled={!today}>
          <IconPlus size={18} /> Séance libre
        </button>
      </div>
      {message && <div className={`notice ${message.tone ?? ""}`} style={{ marginTop: 10 }}>{message.text}</div>}

      {data.sessions.length === 0 && (
        <div className="empty">
          Aucune séance pour l'instant. Valide ta séance du jour depuis l'onglet Aujourd'hui, ou importe tes activités Strava.
        </div>
      )}

      {[...groups.entries()].map(([monday, list]) => {
        const minutes = list.reduce((t, s) => t + (s.durationMin ?? 0), 0);
        const km = list.reduce((t, s) => t + (s.strava?.distanceM ?? 0), 0) / 1000;
        return (
          <section key={monday}>
            <div className="between section-title">
              <h3 className="display">Semaine du {formatShort(monday)}</h3>
              <span className="faint" style={{ fontSize: 12 }}>
                {list.length} séances · {Math.floor(minutes / 60)} h {String(minutes % 60).padStart(2, "0")}
                {km > 0 ? ` · ${km.toFixed(1)} km` : ""}
              </span>
            </div>
            <div className="card" style={{ paddingTop: 4, paddingBottom: 4 }}>
              {list.map((s) => (
                <div key={s.id} className="item" style={{ alignItems: "center" }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="row">
                      <span className="kind-dot" style={{ background: kindColor(s.kind) }} />
                      <span className="item-name" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.title}</span>
                    </div>
                    <div className="item-detail">
                      {formatLong(s.date)} · {KIND_LABEL[s.kind]}
                      {s.durationMin ? ` · ${s.durationMin} min` : ""}
                      {s.rpe ? ` · RPE ${s.rpe}` : ""}
                      {s.strava && s.strava.distanceM > 0 ? ` · ${(s.strava.distanceM / 1000).toFixed(1)} km` : ""}
                      {s.strava?.avgHr ? ` · ${s.strava.avgHr} bpm` : ""}
                      {s.source === "strava" ? " · Strava" : ""}
                      {s.coach ? ` · coach ${s.coach.score}/100` : ""}
                    </div>
                    {s.notes && <div className="item-detail" style={{ color: "var(--text)", opacity: 0.8 }}>« {s.notes} »</div>}
                  </div>
                  <div className="row" style={{ gap: 6 }}>
                    <button className="btn small" onClick={() => setSheet({ log: s })}>Ouvrir</button>
                    <button className="btn small ghost danger" onClick={() => remove(s.id)} aria-label="Supprimer">✕</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}

      {sheet && today && (
        <LogSheet date={sheet.log?.date ?? today} existing={sheet.log} onClose={() => setSheet(null)} />
      )}
    </>
  );
}
