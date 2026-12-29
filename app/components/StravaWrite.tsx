"use client";

import { useEscape } from "./useEscape";
import { useState } from "react";
import { update } from "@/lib/store";
import { importStrava } from "@/lib/strava-client";
import type { PlanSession } from "@/lib/program";
import type { SessionKind, SessionLog } from "@/lib/types";

const SPORTS: [string, string][] = [
  ["WeightTraining", "Musculation"],
  ["Crossfit", "CrossFit"],
  ["HighIntensityIntervalTraining", "HIIT"],
  ["Workout", "Entraînement"],
  ["Run", "Course"],
  ["VirtualRun", "Course (tapis)"],
  ["VirtualRow", "Rameur"],
  ["Ride", "Vélo"],
  ["VirtualRide", "Home trainer"],
  ["Walk", "Marche"],
  ["Swim", "Natation"],
  ["Elliptical", "Elliptique"],
  ["Yoga", "Yoga / mobilité"],
  ["Soccer", "Foot"],
];
const WITH_DISTANCE = new Set(["Run", "VirtualRun", "VirtualRow", "Ride", "VirtualRide", "Walk", "Swim"]);
const INDOOR = new Set(["VirtualRun", "VirtualRow", "VirtualRide"]);

const SPORT_OF: Record<SessionKind, string> = {
  force: "WeightTraining", mixte: "Crossfit", test: "Crossfit", endurance: "Run",
  mobilite: "Yoga", foot: "Soccer", repos: "Walk", competition: "Crossfit",
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Texte de l'activité Strava : ce que tu as noté, sinon les exercices cochés du programme. */
function describe(log?: SessionLog, plan?: PlanSession, checks?: Record<string, { done?: boolean }>): string {
  const lines: string[] = [];
  if (log?.items?.length) {
    for (const it of log.items) {
      if (it.done === "non fait" && log.items.some((x) => x.done && x.done !== "non fait")) continue; // pas fait : pas publié
      const done = it.done?.trim() || it.planned || "";
      lines.push(`• ${it.name}${done ? ` : ${done}` : ""}${it.load ? ` @ ${it.load} kg` : ""}`);
    }
  } else if (plan) {
    if (checks && !Object.values(checks).some((c) => c?.done)) checks = undefined; // rien coché : toute la séance
    for (const [si, sec] of plan.sections.entries()) {
      const items = sec.items.filter((it, ii) => !it.warmup && (!checks || checks[it.key ?? `${si}-${ii}`]?.done));
      if (!items.length) continue;
      lines.push(sec.title.toUpperCase());
      for (const it of items) lines.push(`• ${it.name}${it.detail ? ` : ${it.detail}` : ""}${it.load ? ` @ ${it.load} kg` : ""}`);
      lines.push("");
    }
  }
  if (log?.rpe) lines.push(`RPE ${log.rpe}/10`);
  if (log?.notes?.trim()) lines.push(log.notes.trim());
  return lines.join("\n").trim();
}

export default function StravaWrite({ date, log, plan, checks, onClose }: {
  date: string;
  log?: SessionLog;
  plan?: PlanSession;
  checks?: Record<string, { done?: boolean }>;
  onClose: () => void;
}) {
  useEscape(onClose);
  const kind = log?.kind ?? plan?.kind ?? "force";
  const dur = log?.durationMin ?? plan?.durationMin ?? 60;
  const now = new Date();
  const isToday = date === `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const startGuess = isToday ? new Date(now.getTime() - dur * 60_000) : null;

  const [name, setName] = useState(log?.title ?? plan?.title ?? "");
  const [sport, setSport] = useState(SPORT_OF[kind] ?? "Workout");
  const [day, setDay] = useState(date);
  const [time, setTime] = useState(startGuess ? `${pad(startGuess.getHours())}:${pad(startGuess.getMinutes())}` : "18:00");
  const [minutes, setMinutes] = useState(String(dur));
  const [km, setKm] = useState("");
  const [text, setText] = useState(() => describe(log, plan, checks));
  const [state, setState] = useState<"idle" | "sending" | "scope" | "off" | { id: number } | { error: string }>("idle");

  async function send() {
    const mins = Number(minutes.replace(",", "."));
    if (!name.trim() || !mins || mins <= 0) { setState({ error: "Mets au moins un nom et une durée." }); return; }
    setState("sending");
    try {
      const res = await fetch("/api/strava/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(), sport, start: `${day}T${time || "12:00"}:00`, durationS: Math.round(mins * 60),
          distanceM: WITH_DISTANCE.has(sport) && km ? Math.round(Number(km.replace(",", ".")) * 1000) : undefined,
          description: text ? `${text}\n\n— écrit avec σθένος` : "écrit avec σθένος",
          trainer: INDOOR.has(sport),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (res.status === 401) { setState("off"); return; }
      if (j.error === "scope") { setState("scope"); return; }
      if (!res.ok || !j.id) { setState({ error: j.error ?? "Envoi impossible pour le moment." }); return; }
      const id = j.id as number;
      // la séance du journal est rattachée à l'activité créée (pas de doublon dans les bilans)
      if (log) update((d) => ({ ...d, sessions: d.sessions.map((s) => (s.id === log.id ? { ...s, stravaId: id } : s)) }));
      setState({ id });
      importStrava();
    } catch {
      setState({ error: "Pas de connexion. Réessaie." });
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Écrire sur Strava">
        {typeof state === "object" && "id" in state ? (
          <div className="stack">
            <h3 className="display">Publiée sur Strava</h3>
            <p className="muted" style={{ margin: 0 }}>{name}</p>
            <a className="btn block" href={`https://www.strava.com/activities/${state.id}`} target="_blank" rel="noreferrer">Voir sur Strava</a>
            <button className="btn primary block" onClick={onClose}>Fermer</button>
          </div>
        ) : (
          <div className="stack">
            <div className="between">
              <h3 className="display">Écrire sur Strava</h3>
              <button className="btn small ghost" onClick={onClose}>Fermer</button>
            </div>
            <label className="field"><span>Nom</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
            </label>
            <label className="field"><span>Sport</span>
              <select className="input" value={sport} onChange={(e) => setSport(e.target.value)}>
                {SPORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
            <div className="grid2">
              <label className="field"><span>Date</span>
                <input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
              </label>
              <label className="field"><span>Début</span>
                <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </label>
            </div>
            <div className="grid2">
              <label className="field"><span>Durée (min)</span>
                <input className="input" inputMode="decimal" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
              </label>
              {WITH_DISTANCE.has(sport) && (
                <label className="field"><span>Distance (km)</span>
                  <input className="input" inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value)} placeholder="ex. 8,5" />
                </label>
              )}
            </div>
            <label className="field"><span>Description</span>
              <textarea className="input" rows={7} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            {state === "scope" && (
              <div className="notice warn">
                Strava doit d'abord autoriser l'appli à écrire.{" "}
                <a className="btn small" href="/api/strava/connect">Autoriser</a>
              </div>
            )}
            {state === "off" && (
              <div className="notice warn">Strava n'est pas connecté. <a className="btn small" href="/reglages">Réglages</a></div>
            )}
            {typeof state === "object" && "error" in state && <div className="notice err">{state.error}</div>}
            <button className="btn primary block" onClick={send} disabled={state === "sending"}>
              {state === "sending" ? "Envoi…" : "Publier sur Strava"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
