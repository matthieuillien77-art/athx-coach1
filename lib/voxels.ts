/**
 * Outils communs aux petits cubes (« voxels ») de l'ouverture et du compte à rebours de l'accueil :
 * couleurs de la palette, texte découpé en cases, et le lien entre les deux écrans.
 */
import { PALETTES, readTheme } from "./theme";

export type RGB = [number, number, number];

export const hexRgb = (h: string): RGB => {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const mixRgb = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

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

/* ---------- liaison ouverture ↔ accueil ---------- */

/** Un cube du compte à rebours vu à l'écran : centre en px, côté en px, couleur. */
export interface ScreenCube { x: number; y: number; s: number; c: RGB }

export interface HeroLink {
  /** Les cubes du compte à rebours à l'écran et l'angle du chiffre (pour que l'ouverture s'y pose), ou null s'il n'est pas visible. */
  targets(n: number): { pts: ScreenCube[]; rot: { x: number; y: number } } | null;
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
