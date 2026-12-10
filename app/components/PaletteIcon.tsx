"use client";

import { useEffect } from "react";
import { PALETTES, readTheme } from "@/lib/theme";

/**
 * L'icône de l'app aux couleurs de la palette choisie : σ blanc et point de la 3e couleur
 * sur un dégradé de la couleur principale. Remplace l'icône de l'onglet et celle proposée
 * à l'ajout sur l'écran d'accueil (iPhone). Une app déjà installée garde l'icône de son installation.
 */
function drawIcon(size: number, c1: string, c2: string, c3: string): string {
  const cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const g = cv.getContext("2d");
  if (!g) return "";
  const mix = (a: string, b: string, t: number) => {
    const p = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
    const x = p(a), y = p(b);
    return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`;
  };
  const gr = g.createLinearGradient(0, size, size, 0);
  gr.addColorStop(0, mix(c1, "#000000", 0.35));
  gr.addColorStop(0.55, c1);
  gr.addColorStop(1, mix(c1, c2, 0.55));
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  g.fillStyle = "#ffffff";
  g.font = `600 ${size * 0.62}px "Noto Serif Display Variable", Georgia, serif`;
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.fillText("σ", size * 0.44, size * 0.7);
  g.fillStyle = c3;
  g.beginPath();
  g.arc(size * 0.73, size * 0.665, size * 0.058, 0, Math.PI * 2);
  g.fill();
  return cv.toDataURL("image/png");
}

export default function PaletteIcon() {
  useEffect(() => {
    const apply = () => {
      const { palette } = readTheme();
      const p = PALETTES.find((x) => x.id === palette) ?? PALETTES[0];
      const [c1, c2, c3] = p.swatch;
      const small = drawIcon(64, c1, c2, c3), big = drawIcon(180, c1, c2, c3);
      if (!small) return;
      document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]').forEach((l) => { l.href = small; l.removeAttribute("sizes"); l.type = "image/png"; });
      let apple = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
      if (!apple) { apple = document.createElement("link"); apple.rel = "apple-touch-icon"; document.head.appendChild(apple); }
      apple.href = big;
      apple.removeAttribute("sizes");
    };
    apply();
    document.fonts?.ready.then(apply).catch(() => {});
    const mo = new MutationObserver(apply);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-palette"] });
    return () => mo.disconnect();
  }, []);
  return null;
}
