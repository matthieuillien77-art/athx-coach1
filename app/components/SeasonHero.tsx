"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { diffDays } from "@/lib/dates";
import { BLOCKS, daysUntil, testComp } from "@/lib/program";
import type { AppData } from "@/lib/types";
import { drawCubes, fitCanvas, glyphCells, mixRgb, themeColors, voxelBus, type Cube } from "@/lib/voxels";

const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const fmtDay = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return `${JOURS[d.getDay()]} ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`;
};
const FONT = (px: number) => `700 ${px}px "Archivo Variable", "Inter Variable", system-ui, sans-serif`;

/**
 * Haut de l'accueil : « J-70 » en petits cubes qui ondulent, et dessous la saison en semaines
 * (faites en couleur, la semaine en cours, Paris et Madrid). Les cubes de l'ouverture viennent s'y poser.
 */
export default function SeasonHero({ data, today }: { data: AppData; today: string }) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLElement>(null);

  const start = BLOCKS[0].start;
  const total = diffDays(start, BLOCKS[BLOCKS.length - 1].end) + 1;
  const weeks = Math.ceil(total / 7);
  const elapsed = Math.max(0, Math.min(total - 1, diffDays(start, today)));
  const cur = Math.floor(elapsed / 7);
  const t = testComp(data);
  const madridDate = data.settings.madridDate;
  const next = t && today <= t.date ? { name: t.name, date: t.date } : { name: "Madrid", date: madridDate };
  const days = daysUntil(today, next.date);
  const testWeek = t ? Math.min(weeks - 1, Math.max(0, Math.floor(diffDays(start, t.date) / 7))) : -1;
  const madridWeek = Math.min(weeks - 1, Math.max(0, Math.floor(diffDays(start, madridDate) / 7)));
  const barX = (i: number) => 0.05 + 0.9 * (weeks > 1 ? i / (weeks - 1) : 0.5);
  // étiquettes sous la frise : centrées sur leur semaine, calées sur le bord près des extrémités
  const pos = (i: number) => {
    const x = barX(i);
    return { left: `${x * 100}%`, transform: `translateX(${x > 0.88 ? -100 + (1 - x) * 100 * 0.6 : x < 0.12 ? -x * 100 * 0.6 : -50}%)` };
  };

  useEffect(() => {
    const cv = cvRef.current, wrap = wrapRef.current;
    if (!cv || !wrap) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let col = themeColors();
    let n = days, cells: { x: number; y: number }[] = [], step = 6, W = 0, H = 0;
    let time = 0, held = false, hidden = false, raf = 0, pulse = 0, onScreen = true;
    const tilt = { x: 0, tx: 0 };

    const layout = () => {
      const r = cv.getBoundingClientRect();
      W = r.width; H = r.height;
      step = Math.max(5, Math.round(W / 58));
      cells = glyphCells(`J-${n}`, FONT, H * 0.56, step, W * 0.86);
    };
    // les cubes tels qu'ils sont dessinés à l'instant `time`
    const cubes = (): Cube[] => {
      const out: Cube[] = [];
      const dx = 0.3 * Math.sin(time * 0.4) + tilt.x, dy = -0.24;
      if (!hidden) for (const c of cells) {
        const nx = c.x / (W / 2), ny = c.y / (H / 2);
        const w = Math.sin(time * 1.8 - nx * 2.6 + ny * 1.4);
        const s = step * 0.94 * (1 + 0.18 * Math.max(0, w)) * (1 + pulse * 0.25);
        out.push({ x: W / 2 + c.x, y: H * 0.4 + c.y - w * step * 0.15, s, c: mixRgb(col.c1, col.c2, Math.min(1, Math.max(0, (nx + 1) / 2)) * 0.75), dx, dy });
      }
      const bs = Math.min(step * 0.95, (W * 0.9 / Math.max(1, weeks - 1)) * 0.78);
      for (let i = 0; i < weeks; i++) {
        const c = i === testWeek ? col.c2 : i === madridWeek ? col.c3 : i === cur ? col.text : i < cur ? col.c1 : col.track;
        const lift = i === cur && !reduce ? Math.abs(Math.sin(time * 2.4)) * bs * 0.5 : 0;
        out.push({ x: W * barX(i), y: H * 0.86 - lift, s: bs, c, dx, dy });
      }
      return out;
    };
    const draw = () => {
      const g = fitCanvas(cv);
      if (!g) return;
      g.clearRect(0, 0, W, H);
      drawCubes(g, cubes());
    };
    const loop = () => {
      if (!held && !reduce) time += 1 / 60;
      tilt.x += (tilt.tx - tilt.x) * 0.07;
      pulse *= 0.93;
      if (onScreen) draw();
      raf = requestAnimationFrame(loop);
    };
    const setCount = (v: number) => { if (v !== n) { n = v; layout(); } };

    const link = {
      targets: () => {
        const r = cv.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) return [];
        const was = hidden; hidden = false;
        const out = cubes().slice(0, cells.length).map((q) => ({ ...q, x: q.x + r.left, y: q.y + r.top }));
        hidden = was;
        return out;
      },
      hold: () => { held = true; hidden = true; tilt.x = tilt.tx = 0; setCount(days + 50); },
      reveal: () => {
        hidden = false; held = false;
        if (reduce) { setCount(days); return; }
        const o = { v: days + 50 };
        gsap.to(o, { v: days, duration: 2.7, ease: "power2.inOut", onUpdate: () => setCount(Math.round(o.v)), onComplete: () => { pulse = 1; } });
      },
    };

    layout();
    if (voxelBus.splash()) link.hold();
    voxelBus.setHero(link);
    loop();
    // le texte est en Archivo : on recalcule les cubes une fois la police chargée
    document.fonts?.load(FONT(64)).then(() => layout()).catch(() => {});
    const ro = new ResizeObserver(() => layout());
    ro.observe(cv);
    // hors de l'écran, on ne redessine pas (batterie)
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; });
    io.observe(cv);
    // couleurs : suivent la palette et le mode choisis dans Réglages
    const mo = new MutationObserver(() => { col = themeColors(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-palette", "data-mode"] });
    const move = (e: PointerEvent) => { const r = wrap.getBoundingClientRect(); tilt.tx = ((e.clientX - r.left) / r.width - 0.5) * 0.5; };
    const leave = () => { tilt.tx = 0; };
    wrap.addEventListener("pointermove", move);
    wrap.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect();
      wrap.removeEventListener("pointermove", move); wrap.removeEventListener("pointerleave", leave);
      if (voxelBus.hero() === link) voxelBus.setHero(null);
    };
  }, [days, weeks, cur, testWeek, madridWeek]);

  return (
    <section ref={wrapRef} className="vhero" aria-label={`J-${days} avant ${next.name}, le ${fmtDay(next.date)}`}>
      <div className="vhero-stage">
        <canvas ref={cvRef} aria-hidden />
        <div className="vhero-labels" aria-hidden>
          {testWeek >= 0 && <span style={pos(testWeek)}>{t!.name.split(" ")[0]}</span>}
          <span style={pos(madridWeek)}>Madrid</span>
          <span className="me" style={pos(cur)}>toi</span>
        </div>
      </div>
      <p className="vhero-sub" aria-hidden>avant <b>{next.name}</b> · {fmtDay(next.date)}</p>
    </section>
  );
}
