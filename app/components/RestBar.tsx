"use client";

import { useEffect, useRef, useState } from "react";
import { go, tick, unlockAudio } from "@/lib/sound";
import { mmss } from "@/lib/timing";

/** Chrono de repos flottant (page Séance) : se lance quand tu coches une série. Bips 3-2-1 à la fin. */
export default function RestBar({ seconds, label, onClose }: { seconds: number; label: string; onClose: () => void }) {
  const [endAt, setEndAt] = useState(() => Date.now() + seconds * 1000);
  const [now, setNow] = useState(() => Date.now());
  const last = useRef<number | null>(null);
  const rang = useRef(false);
  useEffect(() => { unlockAudio(); const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  const left = Math.ceil((endAt - now) / 1000);
  useEffect(() => {
    if (left <= 3 && left >= 1 && last.current !== left) { last.current = left; tick(); }
    if (left <= 0 && !rang.current) { rang.current = true; go(); }
  }, [left]);
  useEffect(() => { if (left < -60) onClose(); }, [left, onClose]);
  const adj = (d: number) => { rang.current = false; last.current = null; setEndAt((e) => e + d * 1000); };
  return (
    <div className={`restbar ${left <= 0 ? "over" : ""}`} role="timer" aria-live="polite">
      <div style={{ minWidth: 0 }}>
        <div className="eyebrow">{left > 0 ? "Repos" : "C'est reparti !"}</div>
        <div className="caption muted" style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</div>
      </div>
      <span className="num restbar-num">{left > 0 ? mmss(left) : `+${mmss(-left)}`}</span>
      <div className="row" style={{ gap: 4, flex: "none" }}>
        <button className="btn small" onClick={() => adj(-15)} aria-label="Retirer 15 secondes">−15</button>
        <button className="btn small" onClick={() => adj(15)} aria-label="Ajouter 15 secondes">+15</button>
        <button className="btn small ghost" onClick={onClose} aria-label="Fermer le chrono de repos">✕</button>
      </div>
      <div className="restbar-progress" style={{ width: `${Math.max(0, Math.min(100, (left / seconds) * 100))}%` }} />
    </div>
  );
}
