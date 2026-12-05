"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import gsap from "gsap";

/**
 * Défilement fluide (Lenis) pour la souris et le trackpad seulement : au doigt, le téléphone garde son défilement natif.
 * Coupé si l'utilisateur demande moins d'animations. Jamais dans les feuilles, le mode focus ou les zones qui défilent seules.
 */
export default function SmoothScroll() {
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!matchMedia("(pointer: fine)").matches) return;
    const lenis = new Lenis({
      duration: 1.0,
      prevent: (node: HTMLElement) => !!node.closest?.(".sheet, .sheet-backdrop, .focus, [data-lenis-prevent]"),
    });
    const tick = (t: number) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => { gsap.ticker.remove(tick); lenis.destroy(); };
  }, []);
  return null;
}
