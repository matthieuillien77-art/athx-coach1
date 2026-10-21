"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Écran d'ouverture : logo + définition et étymologie de σθένος.
 * Puis le logo se rétracte et explose vers l'écran (à la manière de l'ouverture de X / Twitter).
 * Une fois par lancement de l'app ; un tap passe directement.
 */
export default function Splash() {
  const [state, setRaw] = useState<"show" | "zoom" | "gone">("show");
  const over = useRef(false);
  // une fois partie, la page d'ouverture ne revient jamais (avant : un tap la fermait, puis le minuteur des 6 s la relançait)
  const setState = (s: "show" | "zoom" | "gone") => {
    if (over.current) return;
    if (s === "gone") over.current = true;
    setRaw(s);
  };
  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem("sthenos-splash") === "1"; sessionStorage.setItem("sthenos-splash", "1"); } catch { /* ignore */ }
    if (seen) { setState("gone"); return; }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t1 = setTimeout(() => setState("zoom"), reduce ? 5500 : 6000);
    const t2 = setTimeout(() => setState("gone"), reduce ? 5800 : 6750);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  useEffect(() => {
    if (state !== "zoom") return;
    const t = setTimeout(() => setState("gone"), 900); // filet de sécurité si l'animation ne se termine pas
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  if (state === "gone") return null;
  return (
    <div className={`splash ${state}`} aria-hidden onClick={() => { if (state === "show") setState("zoom"); }}
      onAnimationEnd={(e) => { if (e.animationName === "splash-bg-out") setState("gone"); }}>
      <img src="/icons/icon-512.png?v=4" alt="" width={104} height={104} className="splash-mark" />
      <div className="splash-text">
        <div className="splash-name">σθένος</div>
        <div className="splash-pron"><i>sthénos</i> · nom neutre</div>
        <p className="splash-def">Force, vigueur : la puissance du corps et la fermeté de l&apos;âme.</p>
        <p className="splash-ety">
          Du grec ancien σθένος, « force, puissance ». On le retrouve dans <i>asthénie</i> (a- privatif : « sans force »)
          et dans <i>callisthénie</i> (καλός, « beau », et σθένος : « la belle force »).
        </p>
      </div>
    </div>
  );
}
