"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { finish, go, setVoice, speak, stop, tick, unlockAudio, voiceOn } from "@/lib/sound";
import { mmss, toSegs, type Seg, type Work } from "@/lib/timing";

type Phase = "idle" | "pre" | "run" | "done";
type Lap = { name: string; s: number };

/** Fin d'une étape (ms), selon le moment où elle a commencé et le départ du chrono. */
function endOf(seg: Seg, start: number, t0: number): number {
  if (seg.untilTotal) return t0 + seg.untilTotal * 1000;
  if (seg.sec !== undefined) return start + seg.sec * 1000;
  if (seg.cap) return start + seg.cap * 1000;
  return Infinity; // étape ouverte : finie au tap
}

/** Temps de chaque tour, à garder avec l'exercice (« 1 km : 4:31 · 4:29 · 4:35 »). */
export function lapNote(laps: Lap[]): string | undefined {
  const kept = laps.filter((l) => l.s > 0);
  if (!kept.length) return undefined;
  const base = (n: string) => n.split(" · ")[0].replace(/\s*n°\d+\/\d+$/, "");
  if (kept.length === 1) return `${base(kept[0].name)} : ${mmss(kept[0].s)}`;
  const same = kept.every((l) => base(l.name) === base(kept[0].name));
  return same
    ? `${base(kept[0].name)} : ${kept.map((l) => mmss(l.s)).join(" · ")}`
    : kept.map((l) => `${base(l.name)} ${mmss(l.s)}`).join(" · ");
}

/**
 * Chrono d'exercice : une suite d'étapes, en compte à rebours (gainage, intervalles, récup)
 * ou ouvertes (un 1 km, un WOD pour le temps : « Suivant » / « Stop » quand c'est fait).
 * Décompte sonore 3-2-1, annonce vocale de chaque étape, bip « change de côté » à mi-temps.
 * Les temps sont calculés depuis l'heure de départ : si tu quittes l'app, le chrono rattrape.
 */
export default function WorkTimer({ work, onDone, compact, title, label: name }: {
  work: Work;
  /** nom de l'exercice : nomme les tours (« SkiErg 2/4 ») */
  label?: string;
  /** timeS : temps total d'un chrono libre ; note : temps des tours */
  onDone: (timeS?: number, note?: string) => void;
  compact?: boolean;
  title?: string;
}) {
  const segs = useMemo(() => toSegs(work, title ?? name ?? "Effort"), [work, title, name]);
  const single = segs.length === 1;
  const [phase, setPhase] = useState<Phase>("idle");
  const [i, setI] = useState(0);
  const [segStart, setSegStart] = useState(0);
  const [t0, setT0] = useState(0);
  const [pausedAt, setPausedAt] = useState<number | null>(null);
  const [laps, setLaps] = useState<Lap[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const preEnd = useRef(0);
  const beeped = useRef<string>("");
  const [voice, setVoiceState] = useState(true);
  useEffect(() => { setVoiceState(voiceOn()); }, []);
  const say = (t?: string) => { if (voice && t) speak(t); };
  const segSay = (s?: Seg) => s?.say ?? s?.name.split(" · ")[0];

  // écran allumé tant que le chrono tourne
  useEffect(() => {
    if (phase === "idle" || phase === "done") return;
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    const ask = () => { nav.wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {}); };
    ask();
    const back = () => { if (document.visibilityState === "visible") { ask(); setNow(Date.now()); } };
    document.addEventListener("visibilitychange", back);
    return () => { document.removeEventListener("visibilitychange", back); void lock?.release().catch(() => {}); };
  }, [phase]);

  useEffect(() => {
    if ((phase !== "pre" && phase !== "run") || pausedAt !== null) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [phase, pausedAt]);

  function end(total: number, all: Lap[]) {
    finish();
    say("Terminé, bravo");
    setPhase("done");
    const open = segs.filter((s) => s.sec === undefined && !s.untilTotal);
    onDone(single && open.length ? Math.round(total) : undefined, single ? undefined : lapNote(all));
  }

  // transitions (avec rattrapage si l'app était en arrière-plan) et bips
  useEffect(() => {
    if (pausedAt !== null) return;
    if (phase === "pre") {
      const left = Math.ceil((preEnd.current - now) / 1000);
      if (left >= 1 && left <= 3 && beeped.current !== `pre-${left}`) { beeped.current = `pre-${left}`; tick(); }
      if (now >= preEnd.current) {
        const start = preEnd.current;
        go();
        say(single ? "C'est parti" : `C'est parti : ${segSay(segs[0])}`);
        setT0(start); setSegStart(start); setI(0); setPhase("run");
      }
      return;
    }
    if (phase !== "run") return;
    let idx = i, start = segStart;
    const got: Lap[] = [];
    let crossed = 0;
    for (;;) {
      const seg = segs[idx];
      const e = endOf(seg, start, t0);
      if (now < e) break;
      if (seg.lap || seg.cap) got.push({ name: seg.name, s: (e - start) / 1000 });
      idx++; start = e; crossed++;
      if (idx >= segs.length) {
        const all = [...laps, ...got];
        setLaps(all);
        if (seg.cap && seg.sec === undefined) say("Time cap");
        end((e - t0) / 1000, all);
        return;
      }
    }
    if (crossed) {
      if (got.length) setLaps((l) => [...l, ...got]);
      setI(idx); setSegStart(start);
      const next = segs[idx];
      if (next.rest) { stop(); say(next.name.startsWith("Mise en place") ? `Ensuite : ${segSay(segs[idx + 1])}` : `${segSay(next) ?? "Récup"}${segs[idx + 1] ? `. Ensuite : ${segSay(segs[idx + 1])}` : ""}`); }
      else { go(); say(segSay(next)); }
      return;
    }
    // décompte 3-2-1 de fin d'étape en temps
    const seg = segs[idx];
    const e = endOf(seg, start, t0);
    if (e !== Infinity) {
      const left = Math.ceil((e - now) / 1000);
      const k = `${idx}-${left}`;
      if (left >= 1 && left <= 3 && beeped.current !== k) { beeped.current = k; tick(); }
      // tenue par côté : signal à mi-temps
      if (seg.side && seg.sec && seg.sec >= 20) {
        const half = start + (seg.sec * 1000) / 2;
        if (now >= half && now < half + 1000 && beeped.current !== `${idx}-side`) { beeped.current = `${idx}-side`; tick(); say("Change de côté"); }
      }
    }
  }, [now, phase, i, segStart, t0, pausedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  function start() {
    unlockAudio();
    beeped.current = "";
    setLaps([]);
    setI(0);
    setPausedAt(null);
    const n = Date.now();
    preEnd.current = n + 3000;
    setNow(n);
    setPhase("pre");
  }
  function pause() {
    const n = Date.now();
    if (pausedAt !== null) {
      const shift = n - pausedAt;
      setSegStart((s) => s + shift);
      setT0((s) => s + shift);
      setPausedAt(null);
      setNow(n);
      return;
    }
    setPausedAt(n);
    setNow(n);
  }
  /** étape ouverte finie (un tour, un km) ou étape en temps passée */
  function next() {
    unlockAudio();
    const n = pausedAt ?? Date.now();
    const seg = segs[i];
    const lap = seg.lap || seg.sec === undefined ? [{ name: seg.name, s: (n - segStart) / 1000 }] : [];
    const all = [...laps, ...lap];
    setLaps(all);
    if (i + 1 >= segs.length) { setPausedAt(null); end((n - t0) / 1000, all); return; }
    const nx = segs[i + 1];
    if (pausedAt !== null) { setT0((t) => t + (Date.now() - pausedAt)); setPausedAt(null); }
    setI(i + 1);
    setSegStart(Date.now());
    setNow(Date.now());
    if (nx.rest) { stop(); say(`${segSay(nx)}${segs[i + 2] ? `. Ensuite : ${segSay(segs[i + 2])}` : ""}`); }
    else { go(); say(segSay(nx)); }
  }
  function stopAll() {
    const n = pausedAt ?? Date.now();
    const seg = segs[i];
    const lap = phase === "run" && (seg.lap || seg.sec === undefined) ? [{ name: seg.name, s: (n - segStart) / 1000 }] : [];
    const all = [...laps, ...lap];
    setLaps(all);
    setPausedAt(null);
    end(phase === "run" ? (n - t0) / 1000 : 0, all);
  }
  const reset = () => { setPhase("idle"); setPausedAt(null); setI(0); setLaps([]); beeped.current = ""; };

  const at = pausedAt ?? now;
  const seg = segs[Math.min(i, segs.length - 1)];
  const e = phase === "run" ? endOf(seg, segStart, t0) : Infinity;
  const timed = e !== Infinity;
  const openCap = seg.sec === undefined && !seg.untilTotal && seg.cap;
  const shown = phase === "idle" ? (single && seg.sec ? seg.sec : 0)
    : phase === "pre" ? Math.max(0, (preEnd.current - at) / 1000)
    : phase === "done" ? (laps.length === 1 && single ? laps[0].s : 0)
    : timed && !openCap ? Math.max(0, (e - at) / 1000) : (at - segStart) / 1000;
  const total = seg.untilTotal ? seg.untilTotal * 1000 - (segStart - t0) : (seg.sec ?? seg.cap ?? 0) * 1000;
  const pct = phase === "run" && timed && total > 0 ? Math.max(0, Math.min(100, ((e - at) / total) * 100)) : phase === "done" ? 0 : 100;
  const nextSeg = segs[i + 1];
  const label = phase === "pre" ? "Prêt" : phase === "done" ? "Terminé" : phase === "idle"
    ? (single ? title ?? (seg.sec ? "Effort" : "Chrono") : `${segs.filter((s) => !s.rest).length} étapes`)
    : seg.name;
  const open = phase === "run" && seg.sec === undefined && !seg.untilTotal;
  const stage = !single && phase === "run" ? `Étape ${i + 1}/${segs.length} · total ${mmss((at - t0) / 1000)}` : "";
  const isRest = phase === "run" && seg.rest;

  return (
    <div className={`wtimer ${phase === "run" ? (isRest ? "rest" : "work") : phase} ${compact ? "compact" : ""}`} aria-live="polite">
      <div className="between wtimer-head">
        <span className="eyebrow">{label}</span>
        <span className="row" style={{ gap: 6 }}>
          <button type="button" className="btn small ghost" aria-pressed={voice} aria-label={voice ? "Couper la voix" : "Activer la voix"}
            onClick={() => { setVoice(!voice); setVoiceState(!voice); }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 5 6 9H3v6h3l5 4z" />
              {voice ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="M16 9l5 6M21 9l-5 6" />}
            </svg>
          </button>
          {phase !== "idle" && <button className="btn small ghost" onClick={reset} aria-label="Réinitialiser">↺</button>}
        </span>
      </div>
      <div className="wtimer-num">{phase === "pre" ? Math.max(1, Math.ceil(shown)) : mmss(shown)}</div>
      {(timed || phase === "pre") && phase !== "done" && <div className="progress"><span style={{ width: `${pct}%` }} /></div>}
      {phase === "idle" && !single && (
        <ol className="wtimer-plan">
          {segs.filter((s) => !s.rest).slice(0, 8).map((s, k) => <li key={k}>{s.name}{s.sec ? <b>{mmss(s.sec)}</b> : s.untilTotal ? <b>→ {mmss(s.untilTotal)}</b> : null}</li>)}
          {segs.filter((s) => !s.rest).length > 8 && <li className="faint">+ {segs.filter((s) => !s.rest).length - 8} étapes</li>}
        </ol>
      )}
      {(stage || (phase === "run" && nextSeg)) && (
        <div className="wtimer-sub">
          {stage && <span>{stage}</span>}
          {phase === "run" && nextSeg && <span>Ensuite : {nextSeg.rest ? `${nextSeg.name}${segs[i + 2] ? ` puis ${segs[i + 2].name}` : ""}` : nextSeg.name}</span>}
        </div>
      )}
      {laps.length > 0 && !single && <div className="wtimer-laps">{laps.map((l, k) => <span key={k}><small>{l.name.split(" · ")[0]}</small><b>{mmss(l.s)}</b></span>)}</div>}
      <div className="grid2" style={{ marginTop: 10 }}>
        {phase === "idle" || phase === "done" ? (
          <button className="btn primary" style={{ gridColumn: "1 / -1" }} onClick={start}>
            {phase === "done" ? "Relancer" : single && !seg.sec ? (title ? `Démarrer · ${title.toLowerCase()}` : "Démarrer") : "Démarrer le chrono"}
          </button>
        ) : (
          <>
            <button className="btn" onClick={pause} disabled={phase === "pre"}>{pausedAt !== null ? "Reprendre" : "Pause"}</button>
            {open ? (
              <button className="btn primary" onClick={next}>
                {!nextSeg ? (title ? "Fin de série" : "Stop") : seg.lap ? "Tour fait ›" : "Suivant ›"}
              </button>
            ) : (
              <button className="btn" onClick={nextSeg ? next : stopAll} disabled={phase === "pre"}>{nextSeg ? "Passer ›" : "Terminer"}</button>
            )}
          </>
        )}
      </div>
      {phase === "run" && !single && nextSeg && (
        <button type="button" className="btn small ghost block" style={{ marginTop: 6 }} onClick={stopAll}>Tout arrêter</button>
      )}
    </div>
  );
}
