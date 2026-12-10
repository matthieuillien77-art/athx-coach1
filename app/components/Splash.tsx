"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { drawCubes, fitCanvas, glyphCells, mixRgb, themeColors, voxelBus, type Cube, type RGB } from "@/lib/voxels";

/**
 * Écran d'ouverture : des petits cubes forment le σ, puis le nom, sa prononciation et sa définition apparaissent.
 * Ensuite les cubes s'envolent et se posent exactement sur ceux du compte à rebours de l'accueil (J-xx),
 * qui prend le relais sans transition visible. Hors de l'accueil, l'ouverture s'efface simplement.
 * Une fois par lancement de l'app ; un tap passe directement.
 */
/** L'ouverture est-elle à jouer pour ce chargement de l'app ? */
let shown: boolean | null = null;

export default function Splash() {
  const [gone, setGone] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const cvRef = useRef<HTMLCanvasElement>(null);
  const skip = useRef<() => void>(() => {});

  useEffect(() => {
    // décidé une seule fois par chargement (le mode développement de React lance l'effet deux fois)
    if (shown === null) {
      try { shown = sessionStorage.getItem("sthenos-splash") !== "1"; sessionStorage.setItem("sthenos-splash", "1"); } catch { shown = true; }
    }
    const seen = !shown;
    if (seen) { setGone(true); return; }
    const el = root.current, cv = cvRef.current;
    if (!el || !cv) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    voxelBus.setSplash(true);
    voxelBus.hero()?.hold();
    let done = false, raf = 0, tl: ReturnType<typeof gsap.timeline> | null = null, alive = true;
    const end = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      tl?.kill();
      voxelBus.setSplash(false);
      // l'accueil reprend la main tout de suite ; l'ouverture (identique à cet instant) disparaît deux images plus tard
      voxelBus.hero()?.reveal();
      requestAnimationFrame(() => requestAnimationFrame(() => setGone(true)));
    };
    skip.current = end;

    const begin = () => {
      if (!alive || done) return;
      const col = themeColors();
      const vw = window.innerWidth, vh = window.innerHeight;
      // σ en cubes : centré un peu au-dessus du milieu, cases de ~1,7 % de l'écran
      const step = Math.max(5, Math.round(Math.min(vw, vh) * 0.018));
      const sigma = glyphCells("σ", (px) => `600 ${px}px "Noto Serif Display Variable", Georgia, serif`, Math.min(vh * 0.5, vw * 1.1), step, Math.min(vw * 0.66, 340));
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      sigma.forEach((p) => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
      // σ et texte forment un seul bloc, centré dans l'écran (le σ ne déborde jamais sur le nom)
      const textEl = el.querySelector<HTMLElement>(".splash-text");
      const textH = textEl?.getBoundingClientRect().height ?? 160;
      const gap = Math.max(28, step * 4);
      const top = Math.max(24, (vh - (maxY - minY + step + gap + textH)) / 2);
      const cx = vw / 2 - (minX + maxX) / 2, cy = top - minY + step / 2;
      if (textEl) textEl.style.top = `${top + (maxY - minY) + step + gap}px`;
      // couleurs : dégradé de la couleur principale vers la deuxième, quelques touches de la troisième
      const sCol = sigma.map((p): RGB => {
        const u = 0.55 * (p.x - minX) / (maxX - minX || 1) + 0.45 * (maxY - p.y) / (maxY - minY || 1);
        const h = Math.abs(Math.sin(p.x * 12.9898 + p.y * 78.233) * 43758.5453) % 1;
        return h > 0.965 ? col.c3 : mixRgb(col.c1, col.c2, Math.pow(Math.min(1, Math.max(0, (u - 0.1) / 0.8)), 1.6) * 0.8);
      });

      // chaque cube : départ (hors du σ), place dans le σ, cible sur l'accueil (remplie au moment du vol)
      type P = { ax: number; ay: number; sx: number; sy: number; c: RGB; spin: number; r: number; t?: Cube };
      let parts: P[] = sigma.map((p, i) => {
        const a = Math.random() * Math.PI * 2, d = Math.max(vw, vh) * (0.6 + Math.random() * 0.5);
        return { ax: vw / 2 + Math.cos(a) * d, ay: vh / 2 + Math.sin(a) * d, sx: cx + p.x, sy: cy + p.y, c: sCol[i], spin: Math.random() * Math.PI * 2, r: Math.random() };
      });
      const st = { a: 0, b: 0 };
      const frame = () => {
        const g = fitCanvas(cv);
        if (g) {
          g.clearRect(0, 0, vw, vh);
          const out: Cube[] = [];
          for (const p of parts) {
            const a = st.a;
            let x = p.ax + (p.sx - p.ax) * a, y = p.ay + (p.sy - p.ay) * a;
            let s = step, c = p.c;
            // en vol libre, le cube tourne ; posé dans le σ, on voit encore un peu son relief
            const free = 1 - a;
            let dx = 0.16 + 0.3 * Math.cos(p.spin + a * 6) * free, dy = -0.16 - 0.3 * Math.abs(Math.sin(p.spin + a * 6)) * free;
            const e = p.t ? Math.min(1, Math.max(0, st.b * 1.12 - p.r * 0.12)) : 0;
            if (p.t && e > 0) {
              x += (p.t.x - x) * e; y += (p.t.y - y) * e; s += (p.t.s - s) * e; c = mixRgb(c, p.t.c, e);
              dx += (p.t.dx - dx) * e; dy += (p.t.dy - dy) * e;
            }
            out.push({ x, y, s, c, dx, dy });
          }
          drawCubes(g, out);
        }
        raf = requestAnimationFrame(frame);
      };

      tl = gsap.timeline({ onComplete: end });
      if (reduce) {
        st.a = 1;
        tl.to(".splash-text > *", { opacity: 1, duration: 0.01 }, 0).to(el, { opacity: 0, duration: 0.4 }, 4.5);
      } else {
        tl.to(st, { a: 1, duration: 1.8, ease: "expo.inOut" }, 0)
          .fromTo(".splash-text > *", { opacity: 0, y: 10 }, { opacity: 1, y: 0, stagger: 0.22, duration: 0.8, ease: "power3.out" }, 1.5)
          .to(".splash-text > *", { opacity: 0, y: -8, stagger: 0.04, duration: 0.35, ease: "power2.in" }, 4.5)
          .to(".splash-skip", { opacity: 0, duration: 0.3 }, 4.5)
          .call(() => {
            // les cubes visent ceux du compte à rebours de l'accueil ; sans accueil à l'écran, ils s'effacent
            const tg = voxelBus.hero()?.targets() ?? [];
            if (tg.length) {
              const nP = Math.max(parts.length, tg.length);
              parts = Array.from({ length: nP }, (_, i) => ({ ...parts[i % parts.length], r: Math.random(), t: tg[i % tg.length] }));
            } else {
              gsap.to(cv, { opacity: 0, scale: 0.96, duration: 0.6, ease: "power2.in" });
            }
          }, [], 4.52)
          .to(".splash-bg", { opacity: 0, duration: 1.0, ease: "power2.inOut" }, 4.55)
          .to(st, { b: 1, duration: 1.5, ease: "power1.inOut" }, 4.55)
          .set({}, {}, 6.05);
      }
      frame();
    };
    // le σ est dessiné avec la police du nom : on l'attend un court instant
    const SERIF = `600 64px "Noto Serif Display Variable"`;
    Promise.race([document.fonts?.load(SERIF) ?? Promise.resolve(), new Promise((r) => setTimeout(r, 450))]).then(begin, begin);
    return () => { alive = false; cancelAnimationFrame(raf); tl?.kill(); if (!done) { voxelBus.setSplash(false); voxelBus.hero()?.reveal(); } };
  }, []);

  if (gone) return null;
  return (
    <div ref={root} className="splash" aria-hidden onClick={() => skip.current()}>
      <div className="splash-bg" />
      <canvas ref={cvRef} className="splash-cv" />
      <div className="splash-text">
        <div className="splash-name">σθένος</div>
        <div className="splash-pron"><i>sthénos</i></div>
        <p className="splash-def">Force, vigueur : la puissance du corps et la fermeté de l&apos;âme.</p>
      </div>
      <div className="splash-skip">toucher pour passer</div>
    </div>
  );
}
