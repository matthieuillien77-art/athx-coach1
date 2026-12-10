"use client";

import { useRef } from "react";

/**
 * Bouton à maintenir (0,6 s) : la jauge se remplit sous le doigt, on relâche avant et rien ne se passe.
 * Évite de lancer une séance par erreur. Au clavier (Entrée, Espace), il agit directement.
 */
export default function HoldButton({ label, onDone, ms = 600 }: { label: string; onDone: () => void; ms?: number }) {
  const ref = useRef<HTMLButtonElement>(null);
  const raf = useRef(0);
  const set = (p: number) => ref.current?.style.setProperty("--p", String(p));
  const stop = () => { cancelAnimationFrame(raf.current); set(0); };
  const start = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      set(p);
      if (p < 1) { raf.current = requestAnimationFrame(tick); return; }
      try { navigator.vibrate?.(15); } catch { /* ignore */ }
      set(0);
      onDone();
    };
    raf.current = requestAnimationFrame(tick);
  };
  return (
    <button ref={ref} type="button" className="v-hold"
      onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onDone(); } }}>
      <span>{label}</span>
    </button>
  );
}
