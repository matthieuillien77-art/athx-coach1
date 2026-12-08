"use client";

import Link from "next/link";
import { useState } from "react";
import { formatLong, mondayOf, formatShort } from "@/lib/dates";
import { update, useData } from "@/lib/store";
import { tomb } from "@/lib/sync-merge";
import { importStrava as runImport, sportLabel } from "@/lib/strava-client";
import type { SessionLog } from "@/lib/types";
import { useToday } from "@/lib/useToday";
import { IconPlus, IconSync } from "../components/Icons";
import LogSheet from "../components/LogSheet";
import { KIND_LABEL, kindColor } from "../components/SessionCard";
import TopBar from "../components/TopBar";
import StravaWrite from "../components/StravaWrite";

export default function JournalPage() {
  const data = useData();
  const today = useToday();
  const [sheet, setSheet] = useState<{ log?: SessionLog } | null>(null);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone?: "warn" | "err" } | null>(null);
  const [shownWeeks, setShownWeeks] = useState(8);
  const [write, setWrite] = useState(false);

  async function importStrava() {
    setImporting(true);
    setMessage(null);
    const r = await runImport();
    setImporting(false);
    if (!r.ok && r.reason === "not-connected") setMessage({ text: "Strava n'est pas connecté. Va dans Réglages pour le brancher.", tone: "warn" });
    else if (!r.ok) setMessage({ text: "Import impossible pour le moment. Réessaie plus tard.", tone: "err" });
    else setMessage({ text: r.added ? `${r.added} activité(s) importée(s).` : "Rien de nouveau sur Strava." });
  }

  function remove(id: string) {
    if (!confirm("Supprimer cette séance du journal ?")) return;
    update((d) => {
      const s = d.sessions.find((x) => x.id === id);
      const marks = [tomb.session(id), ...(s?.strava ? [tomb.strava(s.strava.id)] : [])];
      return { ...d, sessions: d.sessions.filter((x) => x.id !== id), deleted: [...(d.deleted ?? []), ...marks] };
    });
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
          <Link href="/progres" className="eyebrow back">‹ Progrès · Journal</Link>
          <h1 className="display" style={{ marginTop: 6 }}>Tes séances</h1>
        </div>
      </div>

      <div className={data.settings.guest ? undefined : "grid2"} style={{ marginTop: 16 }}>
        {!data.settings.guest && <button className="btn" onClick={importStrava} disabled={importing}>
          <IconSync size={18} /> {importing ? "Import…" : "Strava"}
        </button>}
        <button className={`btn primary${data.settings.guest ? " block" : ""}`} onClick={() => setSheet({})} disabled={!today}>
          <IconPlus size={18} /> Séance libre
        </button>
      </div>
      {!data.settings.guest && <button className="btn small block strava-write" style={{ marginTop: 8 }} onClick={() => setWrite(true)} disabled={!today}>
        Écrire une activité sur Strava
      </button>}
      {write && today && <StravaWrite date={today} onClose={() => setWrite(false)} />}
      {message && <div className={`notice ${message.tone ?? ""}`} style={{ marginTop: 10 }}>{message.text}</div>}

      {data.sessions.length === 0 && (
        <div className="empty">
          Aucune séance pour l'instant. Valide ta séance du jour depuis l'onglet Aujourd'hui, ou importe tes activités Strava.
        </div>
      )}

      {[...groups.entries()].slice(0, shownWeeks).map(([monday, list]) => {
        const minutes = list.reduce((t, s) => t + (s.durationMin ?? 0), 0);
        const km = list.reduce((t, s) => t + (s.strava?.distanceM ?? 0), 0) / 1000;
        return (
          <section key={monday}>
            <div className="between section-title">
              <h3 className="display">Semaine du {formatShort(monday)}</h3>
              <span className="faint" style={{ fontSize: 12 }}>
                {list.length} séance{list.length > 1 ? "s" : ""} · {Math.floor(minutes / 60)} h {String(minutes % 60).padStart(2, "0")}
                {km > 0 ? ` · ${km.toFixed(1)} km` : ""}
              </span>
            </div>
            <div className="card" style={{ paddingTop: 4, paddingBottom: 4 }}>
              {list.map((s) => (
                <div key={s.id} className="item" style={{ alignItems: "center" }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="row">
                      <span className="kind-dot" style={{ background: kindColor(s.kind) }} />
                      <span className="item-name" style={{ minWidth: 0, overflowWrap: "anywhere" }}>{s.title}</span>
                    </div>
                    <div className="item-detail">
                      {formatLong(s.date)} · {s.strava ? sportLabel(s.strava.sport) : KIND_LABEL[s.kind]}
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
                    <button className="btn small ghost danger" onClick={() => remove(s.id)} aria-label={`Supprimer ${s.title}`}><span aria-hidden>✕</span></button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        );
      })}

      {groups.size > shownWeeks && (
        <button className="btn block" style={{ marginTop: 14 }} onClick={() => setShownWeeks((n) => n + 8)}>
          Voir les semaines précédentes ({groups.size - shownWeeks} restantes)
        </button>
      )}

      {sheet && today && (
        <LogSheet date={sheet.log?.date ?? today} existing={sheet.log} onClose={() => setSheet(null)} />
      )}
    </>
  );
}
