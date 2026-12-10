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
    // inclinaison : téléphone (gyroscope) ou souris ; x gauche-droite, y avant-arrière
    const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
    // chaque cube du chiffre a un petit ressort : on peut le pousser du doigt, il revient à sa place
    let ox = new Float32Array(0), oy = new Float32Array(0), vx = new Float32Array(0), vy = new Float32Array(0);
    const finger = { on: false, x: 0, y: 0, px: 0, py: 0 };

    const layout = () => {
      const r = cv.getBoundingClientRect();
      W = r.width; H = r.height;
      step = Math.max(6, Math.round(W / 34));
      cells = glyphCells(`J-${n}`, FONT, H * 0.62, step, W * 0.88);
      if (ox.length !== cells.length) { ox = new Float32Array(cells.length); oy = new Float32Array(cells.length); vx = new Float32Array(cells.length); vy = new Float32Array(cells.length); }
    };
    // les cubes tels qu'ils sont dessinés à l'instant `time`
    const cubes = (): Cube[] => {
      const out: Cube[] = [];
      const dx = 0.22 * Math.sin(time * 0.4) + tilt.x * 0.7, dy = -0.22 + tilt.y * 0.5;
      const shx = tilt.x * step * 1.6, shy = tilt.y * step * 1.2;
      if (!hidden) cells.forEach((c, k) => {
        const nx = c.x / (W / 2), ny = c.y / (H / 2);
        const w = Math.sin(time * 1.8 - nx * 2.6 + ny * 1.4);
        const s = step * (1 + 0.1 * Math.max(0, w)) * (1 + pulse * 0.25);
        out.push({ x: W / 2 + c.x + shx + ox[k], y: H * 0.4 + c.y - w * step * 0.15 + shy + oy[k], s, c: mixRgb(col.c1, col.c2, Math.min(1, Math.max(0, (nx + 1) / 2)) * 0.75), dx, dy });
      });
      const bs = Math.min(step, (W * 0.9 / Math.max(1, weeks - 1)) * 0.95);
      for (let i = 0; i < weeks; i++) {
        const c = i === testWeek ? col.c2 : i === madridWeek ? col.c3 : i === cur ? col.text : i < cur ? col.c1 : col.track;
        const lift = i === cur && !reduce ? Math.abs(Math.sin(time * 2.4)) * bs * 0.5 : 0;
        out.push({ x: W * barX(i) + shx * 0.4, y: H * 0.86 - lift, s: bs, c, dx, dy });
      }
      return out;
    };
    const draw = () => {
      const g = fitCanvas(cv);
      if (!g) return;
      g.clearRect(0, 0, W, H);
      drawCubes(g, cubes());
    };
    const physics = () => {
      const R = step * 6, mvx = finger.x - finger.px, mvy = finger.y - finger.py;
      finger.px = finger.x; finger.py = finger.y;
      for (let k = 0; k < cells.length; k++) {
        if (finger.on) {
          const cx = W / 2 + cells[k].x + ox[k], cy = H * 0.4 + cells[k].y + oy[k];
          const ddx = cx - finger.x, ddy = cy - finger.y, d = Math.hypot(ddx, ddy);
          if (d < R) {
            const f = 1 - d / R;
            // le doigt entraîne les cubes proches et les écarte un peu
            vx[k] += mvx * f * 0.35 + (ddx / (d || 1)) * f * 1.2;
            vy[k] += mvy * f * 0.35 + (ddy / (d || 1)) * f * 1.2;
          }
        }
        vx[k] = (vx[k] - ox[k] * 0.07) * 0.84; vy[k] = (vy[k] - oy[k] * 0.07) * 0.84;
        ox[k] += vx[k]; oy[k] += vy[k];
        const lim = step * 4;
        ox[k] = Math.max(-lim, Math.min(lim, ox[k])); oy[k] = Math.max(-lim, Math.min(lim, oy[k]));
      }
    };
    const loop = () => {
      if (!held && !reduce) time += 1 / 60;
      tilt.x += (tilt.tx - tilt.x) * 0.08;
      tilt.y += (tilt.ty - tilt.y) * 0.08;
      pulse *= 0.93;
      if (!reduce) physics();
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
      hold: () => { held = true; hidden = true; tilt.x = tilt.tx = tilt.y = tilt.ty = 0; setCount(days + 50); },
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

    // téléphone qu'on penche : le chiffre suit (gyroscope)
    let gyro = false, beta0: number | null = null;
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const orient = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return;
      gyro = true;
      if (beta0 == null) beta0 = e.beta;
      beta0 += (e.beta - beta0) * 0.004; // la position de repos suit lentement la façon dont on tient le téléphone
      tilt.tx = clamp(e.gamma / 28) * 0.55;
      tilt.ty = clamp((e.beta - beta0) / 28) * 0.45;
    };
    window.addEventListener("deviceorientation", orient);
    // iPhone : l'accès au gyroscope se demande au premier toucher
    type DOE = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
    let asked = false;
    const ask = () => {
      if (asked) return;
      asked = true;
      const D = (window as unknown as { DeviceOrientationEvent?: DOE }).DeviceOrientationEvent;
      if (D?.requestPermission) D.requestPermission().catch(() => {});
    };
    const local = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const down = (e: PointerEvent) => {
      ask();
      const p = local(e);
      finger.on = true; finger.x = finger.px = p.x; finger.y = finger.py = p.y;
    };
    const move = (e: PointerEvent) => {
      const p = local(e);
      if (finger.on) { finger.x = p.x; finger.y = p.y; }
      // sans gyroscope (ordinateur), la souris incline le chiffre
      if (!gyro && p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H) { tilt.tx = (p.x / W - 0.5) * 0.7; tilt.ty = (p.y / H - 0.45) * 0.5; }
    };
    const up = () => { finger.on = false; };
    const leave = () => { finger.on = false; if (!gyro) { tilt.tx = 0; tilt.ty = 0; } };
    cv.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    wrap.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect();
      window.removeEventListener("deviceorientation", orient);
      cv.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      wrap.removeEventListener("pointerleave", leave);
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
