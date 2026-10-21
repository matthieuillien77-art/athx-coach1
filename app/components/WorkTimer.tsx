"use client";

import { useEffect, useRef, useState } from "react";
import { finish, go, stop, tick, unlockAudio } from "@/lib/sound";
import { mmss, type Work } from "@/lib/timing";

type Phase = "idle" | "pre" | "work" | "rest" | "done";

/**
 * Chrono d'exercice : compte à rebours (gainage, mobilité, zone 2…) avec tours et récup,
 * ou chrono libre (rameur, SkiErg, distances). Décompte sonore 3-2-1 au départ et à la fin.
 */
export default function WorkTimer({ work, onDone, compact, title }: { work: Work; onDone: (timeS?: number) => void; compact?: boolean; title?: string }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [round, setRound] = useState(1);
  const [endAt, setEndAt] = useState(0); // fin de la phase en cours (compte à rebours)
  const [startAt, setStartAt] = useState(0); // départ du chrono libre
  const [paused, setPaused] = useState<number | null>(null); // ms restants (ou écoulés) au moment de la pause
  const [now, setNow] = useState(() => Date.now());
  const lastBeep = useRef<number | null>(null);
  const cd = work.mode === "countdown" ? work : null;

  useEffect(() => {
    if (phase === "idle" || phase === "done" || paused !== null) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [phase, paused]);

  const left = Math.ceil((endAt - now) / 1000);

  // transitions et bips
  useEffect(() => {
    if (paused !== null) return;
    if (phase === "pre" || phase === "work" || phase === "rest") {
      if (phase === "work" && !cd) return; // chrono libre : pas de fin
      if (left <= 3 && left >= 1 && lastBeep.current !== left) { lastBeep.current = left; tick(); }
      if (left <= 0) {
        lastBeep.current = null;
        if (phase === "pre") { go(); if (cd) { setPhase("work"); setEndAt(Date.now() + cd.work * 1000); } else { setPhase("work"); setStartAt(Date.now()); } return; }
        if (phase === "work" && cd) {
          if (round < cd.rounds) {
            if (cd.rest > 0) { stop(); setPhase("rest"); setEndAt(Date.now() + cd.rest * 1000); }
            else { go(); setRound((r) => r + 1); setEndAt(Date.now() + cd.work * 1000); }
          } else { finish(); setPhase("done"); onDone(); }
          return;
        }
        if (phase === "rest" && cd) { go(); setRound((r) => r + 1); setPhase("work"); setEndAt(Date.now() + cd.work * 1000); }
      }
    }
  }, [left, phase, round, cd, paused, onDone]);

  function start() {
    unlockAudio();
    lastBeep.current = null;
    setRound(1);
    setPaused(null);
    setNow(Date.now());
    setPhase("pre");
    setEndAt(Date.now() + 3000);
  }
  function pause() {
    if (paused !== null) {
      // reprise
      if (phase === "work" && !cd) setStartAt(Date.now() - paused);
      else setEndAt(Date.now() + paused);
      setPaused(null);
      setNow(Date.now());
      return;
    }
    setPaused(phase === "work" && !cd ? Date.now() - startAt : Math.max(0, endAt - Date.now()));
  }
  function stopStopwatch() {
    const el = paused ?? Date.now() - startAt;
    finish();
    setPhase("done");
    onDone(Math.round(el / 1000));
  }
  const reset = () => { setPhase("idle"); setPaused(null); setRound(1); lastBeep.current = null; };

  const shown = (() => {
    if (phase === "idle") return cd ? cd.work : 0;
    if (phase === "done") return cd ? 0 : Math.round(((paused ?? 0) || now - startAt) / 1000);
    if (paused !== null) return phase === "work" && !cd ? paused / 1000 : paused / 1000;
    if (phase === "work" && !cd) return (now - startAt) / 1000;
    return Math.max(0, (endAt - now) / 1000);
  })();
  const label = phase === "pre" ? "Prêt…" : phase === "rest" ? "Récup" : phase === "done" ? "Terminé" :
    cd ? (cd.rounds > 1 ? `Effort ${round}/${cd.rounds}` : "Effort") : title ?? "Chrono";
  const total = phase === "rest" ? cd?.rest ?? 1 : phase === "pre" ? 3 : cd?.work ?? 1;
  const pct = cd && phase !== "idle" && phase !== "done" ? Math.max(0, Math.min(100, (shown / total) * 100)) : phase === "done" ? 0 : 100;

  return (
    <div className={`wtimer ${phase} ${compact ? "compact" : ""}`} aria-live="polite">
      <div className="between">
        <span className="eyebrow">⏱ {label}{cd && cd.rounds > 1 && phase === "idle" ? ` · ${cd.rounds} × ${mmss(cd.work)}${cd.rest ? `, récup ${mmss(cd.rest)}` : ""}` : ""}</span>
        {phase !== "idle" && <button className="btn small ghost" onClick={reset}>Réinitialiser</button>}
      </div>
      <div className="wtimer-num">{phase === "pre" ? Math.max(1, Math.ceil(shown)) : mmss(shown)}</div>
      {cd && <div className="progress"><span style={{ width: `${pct}%` }} /></div>}
      <div className="grid2" style={{ marginTop: 10 }}>
        {phase === "idle" || phase === "done" ? (
          <button className="btn primary" style={{ gridColumn: "1 / -1" }} onClick={start}>{phase === "done" ? "Relancer" : cd ? "Démarrer le chrono" : title ? `Démarrer · ${title.toLowerCase()}` : "Démarrer"}</button>
        ) : (
          <>
            <button className="btn" onClick={pause} disabled={phase === "pre"}>{paused !== null ? "Reprendre" : "Pause"}</button>
            {cd ? (
              <button className="btn" onClick={() => { finish(); setPhase("done"); onDone(); }}>Terminer</button>
            ) : (
              <button className="btn primary" onClick={stopStopwatch} disabled={phase === "pre"}>{title ? "Fin de série" : "Stop"}</button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
