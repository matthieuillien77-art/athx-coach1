/**
 * Petits cubes (« voxels ») dessinés en 2D : utilisés par l'ouverture et par le compte à rebours de l'accueil.
 * Un seul et même dessin pour les deux, pour que les cubes de l'ouverture se posent sur ceux de l'accueil
 * sans que l'on voie le passage de l'un à l'autre.
 */
import { PALETTES, readTheme } from "./theme";

export type RGB = [number, number, number];
/** Un cube à l'écran : centre (x, y), côté s, couleur, et vecteur de profondeur (dx, dy) en fraction de s. */
export interface Cube { x: number; y: number; s: number; c: RGB; dx: number; dy: number }

export const hexRgb = (h: string): RGB => {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const mixRgb = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const WHITE: RGB = [255, 255, 255], BLACK: RGB = [0, 0, 0];

/** Les couleurs de la palette choisie dans Réglages, et le mode effectif (clair / sombre). */
export function themeColors() {
  const { palette } = readTheme();
  const p = PALETTES.find((x) => x.id === palette) ?? PALETTES[0];
  const dark = typeof document !== "undefined" && document.documentElement.getAttribute("data-mode") === "dark";
  const bg = hexRgb(dark ? p.bg.dark : p.bg.light);
  const text: RGB = dark ? [238, 244, 255] : [12, 20, 40];
  return { c1: hexRgb(p.swatch[0]), c2: hexRgb(p.swatch[1]), c3: hexRgb(p.swatch[2]), bg, text, dark, track: mixRgb(bg, text, dark ? 0.2 : 0.14) };
}

/**
 * Les cases pleines d'un texte, sur une grille de pas `step` (en px), centrées sur (0, 0).
 * La taille du texte est réduite si besoin pour tenir dans `maxW` px de large.
 */
export function glyphCells(text: string, font: (px: number) => string, px: number, step: number, maxW: number): { x: number; y: number }[] {
  const m = document.createElement("canvas").getContext("2d")!;
  m.font = font(px);
  const w0 = m.measureText(text).width;
  const size = w0 > maxW ? px * (maxW / w0) : px;
  const W = Math.ceil(maxW + step * 4), H = Math.ceil(size * 1.3);
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d", { willReadFrequently: true })!;
  g.font = font(size); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#000";
  g.fillText(text, W / 2, H / 2 + size * 0.05);
  const d = g.getImageData(0, 0, W, H).data, out: { x: number; y: number }[] = [];
  // une case est pleine si son centre l'est : la grille reste alignée, comme du pixel art
  for (let y = Math.floor(step / 2); y < H; y += step)
    for (let x = Math.floor(step / 2); x < W; x += step)
      if (d[(y * W + x) * 4 + 3] > 128) out.push({ x: x - W / 2, y: y - H / 2 });
  return out;
}

/** Part du pas de la grille occupée par un cube : le reste fait le joint entre deux cubes. */
export const FACE = 0.8;

/**
 * Dessine des cubes séparés par un joint : face avant, dessus éclairé, côté dans l'ombre, et un liseré clair en haut
 * de la face pour bien détacher chaque cube. L'ordre de dessin (du fond vers l'avant) cache les faces intérieures.
 */
export function drawCubes(g: CanvasRenderingContext2D, cubes: Cube[]) {
  const list = cubes.slice().sort((a, b) => (b.y - a.y) || (a.dx >= 0 ? a.x - b.x : b.x - a.x));
  for (const q of list) {
    const f = q.s * FACE, h = f / 2, x0 = q.x - h, y0 = q.y - h, x1 = q.x + h, y1 = q.y + h;
    const ox = q.dx * f, oy = q.dy * f;
    if (Math.abs(ox) > 0.15 || Math.abs(oy) > 0.15) {
      // dessus (ou dessous si le vecteur pointe vers le bas)
      g.fillStyle = css(oy <= 0 ? mixRgb(q.c, WHITE, 0.32) : mixRgb(q.c, BLACK, 0.34));
      const ty = oy <= 0 ? y0 : y1;
      g.beginPath(); g.moveTo(x0, ty); g.lineTo(x0 + ox, ty + oy); g.lineTo(x1 + ox, ty + oy); g.lineTo(x1, ty); g.closePath(); g.fill();
      // côté
      g.fillStyle = css(mixRgb(q.c, BLACK, ox >= 0 ? 0.3 : 0.18));
      const sx = ox >= 0 ? x1 : x0;
      g.beginPath(); g.moveTo(sx, y0); g.lineTo(sx + ox, y0 + oy); g.lineTo(sx + ox, y1 + oy); g.lineTo(sx, y1); g.closePath(); g.fill();
    }
    g.fillStyle = css(q.c);
    g.fillRect(x0, y0, f, f);
    if (f > 4) {
      // liseré de lumière : le cube se lit comme un objet, pas comme un aplat
      g.fillStyle = css(mixRgb(q.c, WHITE, 0.22));
      g.fillRect(x0, y0, f, Math.max(1, f * 0.12));
    }
  }
}

/** Prépare un canvas à la bonne densité de pixels et renvoie son contexte en px CSS. */
export function fitCanvas(cv: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const r = cv.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext("2d");
  if (g) g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

/* ---------- liaison ouverture ↔ accueil ---------- */

export interface HeroLink {
  /** Les cubes du compte à rebours, en coordonnées de l'écran (pour que l'ouverture s'y pose). */
  targets(): Cube[];
  /** Fige le compte à rebours (pendant que les cubes de l'ouverture arrivent) et le cache. */
  hold(): void;
  /** Montre les cubes et lance la descente du chiffre. */
  reveal(): void;
}

let hero: HeroLink | null = null;
let splashRunning = false;
const subs = new Set<() => void>();
export const voxelBus = {
  setHero(h: HeroLink | null) { hero = h; subs.forEach((f) => f()); },
  hero: () => hero,
  setSplash(on: boolean) { splashRunning = on; subs.forEach((f) => f()); },
  splash: () => splashRunning,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};
