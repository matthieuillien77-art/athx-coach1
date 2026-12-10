"use client";

import { useState } from "react";
import { formatLong, mondayOf, formatShort } from "@/lib/dates";
import { update, useData } from "@/lib/store";
import { tomb } from "@/lib/sync-merge";
import { importStrava as runImport, sportLabel } from "@/lib/strava-client";
import type { SessionKind, SessionLog } from "@/lib/types";
import StravaQuestions from "../components/StravaQuestions";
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
  const [filter, setFilter] = useState<SessionKind | null>(null);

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

  const kinds = [...new Set(data.sessions.map((s) => s.kind))];
  const shown = filter ? data.sessions.filter((s) => s.kind === filter) : data.sessions;
  const lastStrava = data.sessions.filter((s) => s.source === "strava").map((s) => s.date).sort().pop();

  // Regroupement par semaine
  const groups = new Map<string, SessionLog[]>();
  for (const s of shown) {
    const k = mondayOf(s.date);
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }

  return (
    <div className="v11">
      <TopBar title="Journal" />
      <p className="v-sub">Tes séances notées, les plus récentes d&apos;abord.</p>

      {!data.settings.guest && (
        <div className="card v-strava">
          <div className="v-strava-row">
            <span className="v-strava-ic" aria-hidden>S</span>
            <div><b>Strava</b><small>{importing ? "import en cours…" : lastStrava ? `dernière activité : ${formatShort(lastStrava)}` : "pas encore synchronisé"}</small></div>
            <button className="v-btn2" type="button" onClick={importStrava} disabled={importing}><IconSync size={16} /> Synchroniser</button>
          </div>
          <div className="v-acts">
            <button className="v-btn2" type="button" onClick={() => setWrite(true)} disabled={!today}>Écrire une activité</button>
            <button className="v-btn2" type="button" onClick={() => setSheet({})} disabled={!today}><IconPlus size={16} /> Séance libre</button>
          </div>
        </div>
      )}
      {data.settings.guest && (
        <button className="btn primary block" onClick={() => setSheet({})} disabled={!today}><IconPlus size={18} /> Séance libre</button>
      )}
      {write && today && <StravaWrite date={today} onClose={() => setWrite(false)} />}
      {message && <div className={`notice ${message.tone ?? ""}`} style={{ marginTop: 10 }}>{message.text}</div>}
      {!data.settings.guest && today && <StravaQuestions data={data} today={today} />}

      {kinds.length > 1 && (
        <div className="v-chips" role="group" aria-label="Filtrer par type">
          <button type="button" aria-pressed={!filter} onClick={() => setFilter(null)}>Tout</button>
          {kinds.map((k) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(filter === k ? null : k)}>{KIND_LABEL[k]}</button>)}
        </div>
      )}

      {data.sessions.length === 0 && (
        <div className="empty">
          Aucune séance pour l&apos;instant. Termine ta séance du jour depuis l&apos;onglet Séance, ou synchronise Strava.
        </div>
      )}

      {[...groups.entries()].slice(0, shownWeeks).map(([monday, list]) => {
        const minutes = list.reduce((t, s) => t + (s.durationMin ?? 0), 0);
        const km = list.reduce((t, s) => t + (s.strava?.distanceM ?? 0), 0) / 1000;
        return (
          <section key={monday}>
            <div className="v-sec v-sec-s">
              <h2>Semaine du {formatShort(monday)}</h2>
              <span className="v-sec-r">
                {list.length} séance{list.length > 1 ? "s" : ""} · {Math.floor(minutes / 60)} h {String(minutes % 60).padStart(2, "0")}{km > 0 ? ` · ${km.toFixed(1)} km` : ""}
              </span>
            </div>
            <div className="v-list">
              {list.map((s) => (
                <div key={s.id} className="v-li v-jrow">
                  <button type="button" className="v-jmain" onClick={() => setSheet({ log: s })} aria-label={`Ouvrir ${s.title}`}>
                    <span className="v-dot" style={{ background: kindColor(s.kind) }} aria-hidden />
                    <div>
                      {s.title}
                      <small>
                        {formatLong(s.date)}{s.durationMin ? ` · ${s.durationMin} min` : ""}
                        {s.strava && s.strava.distanceM > 0 ? ` · ${(s.strava.distanceM / 1000).toFixed(1)} km` : ""}
                        {s.strava ? ` · ${sportLabel(s.strava.sport)}` : ""}{s.source === "strava" ? " · Strava" : ""}
                        {s.coach ? ` · coach ${s.coach.score}/100` : ""}
                      </small>
                      {s.notes && <small className="v-quote">« {s.notes} »</small>}
                    </div>
                    {s.rpe ? <span className="v-rpe">RPE {s.rpe}</span> : s.source !== "strava" ? <span className="r">à noter</span> : null}
                  </button>
                  <button className="v-x" type="button" onClick={() => remove(s.id)} aria-label={`Supprimer ${s.title}`}><span aria-hidden>✕</span></button>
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
    </div>
  );
}
