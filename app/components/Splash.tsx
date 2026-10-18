"use client";

import { useEffect, useState } from "react";

/** Écran d'ouverture : logo + nom, une fois par lancement de l'app, puis fondu. */
export default function Splash() {
  const [state, setState] = useState<"show" | "out" | "gone">("show");
  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem("sthenos-splash") === "1"; sessionStorage.setItem("sthenos-splash", "1"); } catch { /* ignore */ }
    if (seen) { setState("gone"); return; }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t1 = setTimeout(() => setState("out"), reduce ? 400 : 1100);
    const t2 = setTimeout(() => setState("gone"), reduce ? 600 : 1500);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);
  if (state === "gone") return null;
  return (
    <div className={`splash ${state === "out" ? "out" : ""}`} aria-hidden onClick={() => setState("gone")}>
      <img src="/icons/icon-512.png?v=4" alt="" width={112} height={112} className="splash-mark" />
      <div className="splash-name">σθένος</div>
      <div className="splash-sub">ATHX · Paris → Madrid</div>
    </div>
  );
}
