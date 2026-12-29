"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { diffDays } from "@/lib/dates";
import { BLOCKS, daysUntil, testComp } from "@/lib/program";
import type { AppData } from "@/lib/types";
import { themeColors, voxelBus, type HeroLink, type ScreenCube } from "@/lib/voxels";
import { color, cubes, dispose, lights, renderer, THREE } from "@/lib/cubes3d";

const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const fmtDay = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return `${JOURS[d.getDay()]} ${d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`;
};
const FONT = (px: number) => `700 ${px}px "Archivo Variable", "Inter Variable", system-ui, sans-serif`;

// Réglages du prototype V1.11 (texte de 124 px découpé tous les 5 px, cubes espacés de ~0,038), mais des cubes plus fins
// (0,026 au lieu de 0,036) : un joint bien visible entre chaque cube, même quand ils gonflent avec la vague
const GW = 420, GH = 140, GPX = 124, STEP = 5, K0 = 0.0076, CS = 0.026, BREATH = 0.18, TOP = 0.36, BAR = -0.34, LAB = -0.47, SUB = -0.72;
const MAX = 2000;
// cadrage serré : même caméra que le prototype, mais on ne montre que la hauteur utile (chiffre, frise, sous-titre)
const FOV = 24, MIN_ASPECT = 1.25;

/** Les cases pleines du texte, en px du canvas du prototype, centrées. */
function glyph(text: string) {
  const c = document.createElement("canvas");
  c.width = GW; c.height = GH;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.font = FONT(GPX); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#000";
  g.fillText(text, GW / 2, GH / 2 + GPX * 0.05);
  const d = g.getImageData(0, 0, GW, GH).data, out: [number, number][] = [];
  for (let y = 0; y < GH; y += STEP) for (let x = 0; x < GW; x += STEP) if (d[(y * GW + x) * 4 + 3] > 128) out.push([x - GW / 2, GH / 2 - y]);
  return out;
}

/**
 * Haut de l'accueil : « J-70 » en petits cubes 3D qui respirent et se balancent doucement, et dessous la saison
 * en semaines (faites en couleur, la semaine en cours, Paris et Madrid). Le chiffre suit l'inclinaison du téléphone,
 * et on peut pousser les cubes du doigt. Les cubes de l'ouverture viennent s'y poser.
 */
export default function SeasonHero({ data, today }: { data: AppData; today: string }) {
  const cvRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLElement>(null);
  const labRef = useRef<HTMLDivElement>(null);
  const [no3d, setNo3d] = useState(false);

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

  useEffect(() => {
    const cv = cvRef.current, wrap = wrapRef.current, labs = labRef.current;
    if (!cv || !wrap) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let r: THREE.WebGLRenderer;
    try { r = renderer(cv); } catch { setNo3d(true); return; }

    const scene = new THREE.Scene();
    lights(scene);
    const cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
    const root = new THREE.Group();
    scene.add(root);
    const im = cubes(MAX);
    root.add(im);
    const NW = weeks, wx = (i: number) => -0.95 + 1.9 * (NW > 1 ? i / (NW - 1) : 0.5);
    const wb = cubes(NW);
    root.add(wb);

    let n = days, P: { x: number; y: number }[] = [], cols: THREE.Color[] = [];
    let time = 0, held = false, rev = 1, pulse = 0, raf = 0, onScreen = true, W = 0, H = 0;
    // inclinaison (gyroscope, ou souris sur ordinateur) : x avant-arrière, y gauche-droite, en radians
    const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
    // chaque cube a un petit ressort : on le pousse du doigt, il revient à sa place
    const ox = new Float32Array(MAX), oy = new Float32Array(MAX), vx = new Float32Array(MAX), vy = new Float32Array(MAX);
    const finger = { on: false, x: 0, y: 0, px: 0, py: 0 };
    const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3();
    let col = themeColors();

    const paint = () => {
      const c1 = color(col.c1), c2 = color(col.c2);
      cols = P.map((v) => c1.clone().lerp(c2, Math.min(1, Math.max(0, (v.x + 1) / 2)) * 0.75));
      cols.forEach((c, i) => im.setColorAt(i, c));
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      for (let i = 0; i < NW; i++) {
        const c = i === testWeek ? col.c2 : i === madridWeek ? col.c3 : i === cur ? col.text : i < cur ? col.c1 : col.track;
        wb.setColorAt(i, color(c));
      }
      if (wb.instanceColor) wb.instanceColor.needsUpdate = true;
    };
    const build = () => {
      const g = glyph(`J-${n}`);
      const mx = Math.max(1, ...g.map((q) => Math.abs(q[0])));
      const k = Math.min(K0, 1.02 / mx);
      P = g.slice(0, MAX).map(([x, y]) => ({ x: x * k, y: y * k + TOP }));
      im.count = P.length;
      paint();
    };
    // cadrage : tout le chiffre, la frise et ses étiquettes, quelle que soit la largeur de la carte
    const size = () => {
      const b = cv.getBoundingClientRect();
      W = b.width; H = b.height;
      if (!W || !H) return;
      r.setSize(W, H, false);
      cam.aspect = W / H;
      // caméra du prototype ; si la carte est plus étroite que la sienne, on recule pour garder les marges
      const z = 4.3 * Math.max(1, MIN_ASPECT / cam.aspect);
      cam.position.set(0, 0.04, z);
      cam.lookAt(0, -0.05, 0);
      cam.updateProjectionMatrix();
    };
    // étiquettes HTML (toi, Paris, Madrid) posées sous leur cube, même quand le chiffre se balance
    const placeLabels = () => {
      if (!labs) return;
      labs.querySelectorAll<HTMLElement>("[data-w]").forEach((el) => {
        const w = el.dataset.w!;
        v3.set(w === "sub" ? 0 : wx(Number(w)), w === "sub" ? SUB : LAB, 0).applyMatrix4(root.matrixWorld).project(cam);
        const hw = el.offsetWidth / 2, x = Math.min(W - hw - 6, Math.max(hw + 6, ((v3.x + 1) / 2) * W));
        el.style.transform = `translate(${x - hw}px, ${((1 - v3.y) / 2) * H - 8}px)`;
      });
    };
    const update = () => {
      root.rotation.y = (reduce ? 0 : Math.sin(time * 0.4) * 0.2) + tilt.y;
      root.rotation.x = tilt.x;
      for (let i = 0; i < im.count; i++) {
        const v = P[i], w = Math.sin(time * 1.8 - v.x * 2.6 + v.y * 1.4);
        const s = CS * (1 + BREATH * Math.max(0, w)) * rev * (1 + pulse * 0.35);
        m4.makeScale(s, s, s).setPosition(v.x + ox[i], v.y + oy[i], w * 0.07);
        im.setMatrixAt(i, m4);
      }
      im.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NW; i++) {
        const lift = i === cur && !reduce ? 0.03 + Math.abs(Math.sin(time * 2.4)) * 0.05 + pulse * 0.12 : 0;
        m4.makeScale(0.05, 0.05, 0.05).setPosition(wx(i), BAR + lift, 0);
        wb.setMatrixAt(i, m4);
      }
      wb.instanceMatrix.needsUpdate = true;
      root.updateMatrixWorld();
    };
    // le doigt, ramené dans le plan du chiffre
    const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), inv = new THREE.Matrix4();
    const toLocal = (px: number, py: number) => {
      ray.setFromCamera(new THREE.Vector2((px / W) * 2 - 1, 1 - (py / H) * 2), cam);
      const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
      return hit ? hit.applyMatrix4(inv.copy(root.matrixWorld).invert()) : null;
    };
    const physics = () => {
      const R = 0.24, mvx = finger.x - finger.px, mvy = finger.y - finger.py;
      finger.px = finger.x; finger.py = finger.y;
      for (let i = 0; i < im.count; i++) {
        if (finger.on) {
          const dx = P[i].x + ox[i] - finger.x, dy = P[i].y + oy[i] - finger.y, d = Math.hypot(dx, dy);
          if (d < R) {
            const f = 1 - d / R;
            // le doigt entraîne les cubes proches et les écarte un peu
            vx[i] += mvx * f * 0.35 + (dx / (d || 1)) * f * 0.012;
            vy[i] += mvy * f * 0.35 + (dy / (d || 1)) * f * 0.012;
          }
        }
        vx[i] = (vx[i] - ox[i] * 0.07) * 0.84; vy[i] = (vy[i] - oy[i] * 0.07) * 0.84;
        ox[i] = Math.max(-0.3, Math.min(0.3, ox[i] + vx[i]));
        oy[i] = Math.max(-0.3, Math.min(0.3, oy[i] + vy[i]));
      }
    };
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!onScreen) return;
      if (!held && !reduce) time += 1 / 60;
      tilt.x += (tilt.tx - tilt.x) * 0.07;
      tilt.y += (tilt.ty - tilt.y) * 0.07;
      pulse *= 0.94;
      if (!reduce) physics();
      update();
      r.render(scene, cam);
      placeLabels();
    };
    const setCount = (v: number) => { if (v !== n) { n = v; build(); } };

    const link: HeroLink = {
      targets: (count) => {
        const b = cv.getBoundingClientRect();
        if (!P.length || b.bottom < 0 || b.top > window.innerHeight) return null;
        const keep = rev; rev = 1; update(); rev = keep;
        const fovK = H / (2 * Math.tan((cam.fov * Math.PI) / 360));
        const view = new THREE.Vector3();
        const pts: ScreenCube[] = Array.from({ length: count }, (_, i) => {
          const j = i % P.length, v = P[j], w = Math.sin(time * 1.8 - v.x * 2.6 + v.y * 1.4);
          const p = new THREE.Vector3(v.x, v.y, w * 0.07).applyMatrix4(root.matrixWorld);
          view.copy(p).applyMatrix4(cam.matrixWorldInverse);
          const q = p.project(cam), c = cols[j] ?? color(col.c1);
          return {
            x: b.left + ((q.x + 1) / 2) * b.width, y: b.top + ((1 - q.y) / 2) * b.height,
            s: (CS * (1 + BREATH * Math.max(0, w)) * fovK) / -view.z, c: [c.r * 255, c.g * 255, c.b * 255],
          };
        });
        return { pts, rot: { x: root.rotation.x, y: root.rotation.y } };
      },
      hold: () => { held = true; rev = 0; tilt.x = tilt.tx = tilt.y = tilt.ty = 0; setCount(days + 50); },
      reveal: () => {
        rev = 1; held = false;
        if (reduce) { setCount(days); return; }
        const o = { v: days + 50 };
        gsap.to(o, { v: days, duration: 2.7, ease: "power2.inOut", onUpdate: () => setCount(Math.round(o.v)), onComplete: () => { pulse = 1; } });
      },
    };

    size();
    build();
    if (voxelBus.splash()) link.hold();
    voxelBus.setHero(link);
    update();
    frame();
    // le texte est en Archivo : on recalcule les cubes une fois la police chargée
    document.fonts?.load(FONT(64)).then(() => build()).catch(() => {});
    const ro = new ResizeObserver(() => size());
    ro.observe(cv);
    // hors de l'écran, on ne redessine pas (batterie)
    const io = new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; });
    io.observe(cv);
    // couleurs : suivent la palette et le mode choisis dans Réglages
    const mo = new MutationObserver(() => { col = themeColors(); paint(); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-palette", "data-mode"] });

    // téléphone qu'on penche : le chiffre tourne avec lui
    let gyro = false, beta0: number | null = null;
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    const orient = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null || held) return;
      gyro = true;
      if (beta0 == null) beta0 = e.beta;
      beta0 += (e.beta - beta0) * 0.004; // la position de repos suit lentement la façon dont on tient le téléphone
      tilt.ty = clamp(e.gamma / 30) * 0.45;
      tilt.tx = clamp((e.beta - beta0) / 30) * 0.3;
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
    const local = (e: PointerEvent) => { const b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    const down = (e: PointerEvent) => {
      ask();
      const p = local(e), q = toLocal(p.x, p.y);
      if (!q) return;
      finger.on = true; finger.x = finger.px = q.x; finger.y = finger.py = q.y;
    };
    const move = (e: PointerEvent) => {
      const p = local(e);
      if (finger.on) { const q = toLocal(p.x, p.y); if (q) { finger.x = q.x; finger.y = q.y; } }
      // sans gyroscope (ordinateur), la souris incline le chiffre
      if (!gyro && !held && p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H) { tilt.ty = (p.x / W - 0.5) * 0.5; tilt.tx = (p.y / H - 0.5) * 0.25; }
    };
    const up = () => { finger.on = false; };
    const leave = () => { finger.on = false; if (!gyro) { tilt.tx = 0; tilt.ty = 0; } };
    const tap = () => { pulse = Math.max(pulse, 0.6); };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("click", tap);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    wrap.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect();
      window.removeEventListener("deviceorientation", orient);
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("click", tap);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      wrap.removeEventListener("pointerleave", leave);
      if (voxelBus.hero() === link) voxelBus.setHero(null);
      dispose(scene, r);
    };
  }, [days, weeks, cur, testWeek, madridWeek]);

  return (
    <section ref={wrapRef} className="vhero" aria-label={`J-${days} avant ${next.name}, le ${fmtDay(next.date)}`}>
      <div className="vhero-stage">
        {no3d ? <div className="vhero-flat" aria-hidden>J-{days}</div> : <canvas ref={cvRef} aria-hidden />}
        <div ref={labRef} className="vhero-labels" aria-hidden>
          {testWeek >= 0 && <span data-w={testWeek}>{t!.name.split(" ")[0]}</span>}
          <span data-w={madridWeek}>Madrid</span>
          <span className="me" data-w={cur}>toi</span>
          <p className="vhero-sub" data-w="sub">avant <b>{next.name}</b> · {fmtDay(next.date)}</p>
        </div>
      </div>
    </section>
  );
}
