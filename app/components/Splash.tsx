"use client";

import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { glyphCells, mixRgb, themeColors, voxelBus, type RGB } from "@/lib/voxels";
import { color, cubes, dispose, lights, renderer, THREE } from "@/lib/cubes3d";

/**
 * Écran d'ouverture (comme la V1.11) : des petits cubes 3D arrivent de loin en tournant et forment lentement le σ,
 * puis le nom, sa prononciation et sa définition apparaissent. Ensuite les cubes s'envolent et se posent exactement
 * sur ceux du compte à rebours de l'accueil (J-xx), qui prend le relais sans transition visible.
 * Hors de l'accueil, l'ouverture s'efface simplement. Une fois par lancement de l'app ; un tap passe directement.
 */
/** L'ouverture est-elle à jouer pour ce chargement de l'app ? */
let shown: boolean | null = null;

// Durées (s) : le σ se forme en 3,6 s, le texte reste ~3 s, puis 2,2 s de vol jusqu'au J-xx
const FORM = 3.6, TEXT_IN = 3.0, TEXT_OUT = 6.6, FLY = 2.2;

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
    if (!shown) { setGone(true); return; }
    const el = root.current, cv = cvRef.current;
    if (!el || !cv) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    voxelBus.setSplash(true);
    voxelBus.hero()?.hold();
    let done = false, raf = 0, tl: ReturnType<typeof gsap.timeline> | null = null, alive = true;
    let cleanup3d = () => {};
    const end = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      tl?.kill();
      voxelBus.setSplash(false);
      // l'accueil reprend la main tout de suite ; l'ouverture (identique à cet instant) disparaît deux images plus tard
      voxelBus.hero()?.reveal();
      requestAnimationFrame(() => requestAnimationFrame(() => { cleanup3d(); setGone(true); }));
    };
    // toucher l'écran : les cubes explosent vers l'extérieur, et l'accueil apparaît en fondu dessous
    let burst: (() => void) | null = null;
    skip.current = () => { if (done) return; if (burst) burst(); else end(); };

    const begin = () => {
      if (!alive || done) return;
      let r: THREE.WebGLRenderer;
      try { r = renderer(cv); } catch { end(); return; }
      const col = themeColors();
      const vw = window.innerWidth, vh = window.innerHeight;
      r.setSize(vw, vh, false);
      const scene = new THREE.Scene();
      lights(scene);
      const cam = new THREE.PerspectiveCamera(50, vw / vh, 0.1, 100);
      cam.position.z = 10;
      const top = 10 * Math.tan((25 * Math.PI) / 180), hw = top * cam.aspect;
      const wx = (x: number) => (x / vw * 2 - 1) * hw, wy = (y: number) => -(y / vh * 2 - 1) * top, k = (2 * top) / vh;
      cleanup3d = () => dispose(scene, r);

      // σ en cubes : centré avec le texte en un seul bloc, cases de ~1,7 % de l'écran
      const step = Math.max(5, Math.round(Math.min(vw, vh) * 0.018));
      const sigma = glyphCells("σ", (px) => `600 ${px}px "Noto Serif Display Variable", Georgia, serif`, Math.min(vh * 0.5, vw * 1.1), step, Math.min(vw * 0.66, 340));
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      sigma.forEach((p) => { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
      const textEl = el.querySelector<HTMLElement>(".splash-text");
      const textH = textEl?.getBoundingClientRect().height ?? 160;
      const gap = Math.max(28, step * 4);
      const topPx = Math.max(24, (vh - (maxY - minY + step + gap + textH)) / 2);
      const cx = vw / 2 - (minX + maxX) / 2, cy = topPx - minY + step / 2;
      if (textEl) textEl.style.top = `${topPx + (maxY - minY) + step + gap}px`;

      // autant de cubes que le J-xx de l'accueil en compte, pour qu'aucun ne manque à l'arrivée
      const N = Math.max(1800, sigma.length);
      const A = new Float32Array(N * 3), S = new Float32Array(N * 3), T = new Float32Array(N * 3), SP = new Float32Array(N * 3);
      const R = new Float32Array(N), TSZ = new Float32Array(N), Cb = new Float32Array(N * 3), TC = new Float32Array(N * 3);
      const PS = step * 0.9 * k;
      TSZ.fill(PS);
      for (let i = 0; i < N; i++) {
        // départ : tout autour, loin, dans une sphère
        const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, rr = 6 + Math.random() * 4, q = Math.sqrt(1 - u * u);
        A.set([rr * q * Math.cos(th), rr * q * Math.sin(th), rr * u], i * 3);
        R[i] = Math.random();
        SP.set([Math.random() * 6, Math.random() * 6, Math.random() * 6], i * 3);
        const p = sigma[i < sigma.length ? i : (Math.random() * sigma.length) | 0] ?? { x: 0, y: 0 };
        S.set([wx(cx + p.x), wy(cy + p.y), 0], i * 3);
        // couleur : dégradé de la couleur principale vers la deuxième, quelques touches de la troisième
        const uu = 0.55 * (p.x - minX) / (maxX - minX || 1) + 0.45 * (maxY - p.y) / (maxY - minY || 1);
        const h = Math.abs(Math.sin(p.x * 12.9898 + p.y * 78.233) * 43758.5453) % 1;
        const c: RGB = h > 0.965 ? col.c3 : mixRgb(col.c1, col.c2, Math.pow(Math.min(1, Math.max(0, (uu - 0.1) / 0.8)), 1.6) * 0.8);
        Cb.set([c[0] / 255, c[1] / 255, c[2] / 255], i * 3);
      }
      TC.set(Cb);
      const im = cubes(N);
      scene.add(im);
      for (let i = 0; i < N; i++) im.setColorAt(i, color([Cb[i * 3] * 255, Cb[i * 3 + 1] * 255, Cb[i * 3 + 2] * 255]));

      const st = { a: 0, b: 0, x: 0 };
      let rot = { x: 0, y: 0 };
      const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), e3 = new THREE.Euler(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
      const frame = () => {
        const a = st.a, b = st.b, X = st.x, cc = im.instanceColor!.array as Float32Array;
        for (let i = 0; i < N; i++) {
          const j = i * 3;
          let x = A[j] + (S[j] - A[j]) * a, y = A[j + 1] + (S[j + 1] - A[j + 1]) * a, z = A[j + 2] + (S[j + 2] - A[j + 2]) * a, e = 0;
          if (b > 0) {
            e = Math.min(1, Math.max(0, b * 1.12 - R[i] * 0.12));
            x += (T[j] - x) * e; y += (T[j + 1] - y) * e; z += (T[j + 2] - z) * e;
            for (let c = 0; c < 3; c++) cc[j + c] = Cb[j + c] + (TC[j + c] - Cb[j + c]) * e;
          }
          // explosion : chaque cube repart loin, vers son point de départ, et se remet à tourner
          if (X > 0) { x += (A[j] * 1.6 - x) * X; y += (A[j + 1] * 1.6 - y) * X; z += (A[j + 2] * 1.6 - z) * X; }
          // en vol libre les cubes tournent ; posés dans le σ ils font face ; à l'arrivée ils prennent l'angle du J-xx
          const spin = Math.max((1 - a) * (1 - e), X);
          e3.set(SP[j] * spin + rot.x * e, SP[j + 1] * spin + rot.y * e, SP[j + 2] * spin);
          qt.setFromEuler(e3);
          const sz = PS + (TSZ[i] - PS) * e;
          pv.set(x, y, z); sv.set(sz, sz, sz);
          im.setMatrixAt(i, m4.compose(pv, qt, sv));
        }
        im.instanceMatrix.needsUpdate = true;
        if (b > 0) im.instanceColor!.needsUpdate = true;
        r.render(scene, cam);
        raf = requestAnimationFrame(frame);
      };
      // les cubes visent ceux du compte à rebours de l'accueil ; sans accueil à l'écran, ils s'effacent
      const aim = () => {
        const tg = voxelBus.hero()?.targets(N);
        if (!tg) { gsap.to(cv, { opacity: 0, scale: 0.96, duration: 0.8, ease: "power2.in" }); return; }
        rot = tg.rot;
        tg.pts.forEach((p, i) => {
          T.set([wx(p.x), wy(p.y), 0], i * 3);
          TSZ[i] = p.s * k;
          TC.set([p.c[0] / 255, p.c[1] / 255, p.c[2] / 255], i * 3);
        });
      };

      burst = () => {
        burst = null;
        tl?.kill();
        el.style.pointerEvents = "none"; // l'accueil est utilisable pendant l'explosion
        voxelBus.setSplash(false);
        voxelBus.hero()?.reveal();
        const mat = im.material as THREE.MeshStandardMaterial;
        mat.transparent = true;
        gsap.to(".splash-text, .splash-skip", { opacity: 0, duration: 0.3, ease: "power2.out" });
        gsap.to(".splash-bg", { opacity: 0, duration: 1.1, ease: "power2.inOut" });
        gsap.to(st, { x: 1, duration: 1.5, ease: "power2.out" });
        gsap.to(mat, {
          opacity: 0, duration: 1.5, ease: "power2.in",
          onComplete: () => { done = true; cancelAnimationFrame(raf); cleanup3d(); setGone(true); },
        });
      };
      tl = gsap.timeline({ onComplete: end });
      if (reduce) {
        st.a = 1;
        tl.to(".splash-text > *", { opacity: 1, duration: 0.01 }, 0).to(el, { opacity: 0, duration: 0.4 }, 4.5);
      } else {
        tl.to(".splash-skip", { opacity: 1, duration: 0.4 }, 0.3)
          .to(st, { a: 1, duration: FORM, ease: "power3.inOut" }, 0)
          .fromTo(".splash-text > *", { opacity: 0, y: 10 }, { opacity: 1, y: 0, stagger: 0.28, duration: 0.9, ease: "power3.out" }, TEXT_IN)
          .to(".splash-text > *", { opacity: 0, y: -8, stagger: 0.05, duration: 0.4, ease: "power2.in" }, TEXT_OUT)
          .to(".splash-skip", { opacity: 0, duration: 0.3 }, TEXT_OUT)
          .call(aim, [], TEXT_OUT + 0.02)
          .to(".splash-bg", { opacity: 0, duration: 1.1, ease: "power2.inOut" }, TEXT_OUT + 0.05)
          .to(st, { b: 1, duration: FLY, ease: "power2.inOut" }, TEXT_OUT + 0.05)
          .set({}, {}, TEXT_OUT + 0.05 + FLY);
      }
      frame();
    };
    // le σ est dessiné avec la police du nom : on l'attend un court instant
    const SERIF = `600 64px "Noto Serif Display Variable"`;
    Promise.race([document.fonts?.load(SERIF) ?? Promise.resolve(), new Promise((res) => setTimeout(res, 450))]).then(begin, begin);
    return () => {
      alive = false; cancelAnimationFrame(raf); tl?.kill();
      if (!done) { voxelBus.setSplash(false); voxelBus.hero()?.reveal(); }
      cleanup3d();
    };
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
