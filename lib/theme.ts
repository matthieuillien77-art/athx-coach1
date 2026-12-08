// Couleurs de l'appli : un thème (trois couleurs principales) et une apparence (suit le téléphone, clair ou sombre).
// Le choix reste sur l'appareil (localStorage) et s'applique avant l'affichage, sans flash (THEME_SCRIPT dans le layout).

export const PALETTES = [
  { id: "saphir", name: "Saphir", swatch: ["#0042AC", "#00D3FB", "#83FD80"], bg: { light: "#F2F6FD", dark: "#050D1F" } },
  { id: "foret", name: "Forêt", swatch: ["#2BB673","#FF9F1C","#FFE45E"], bg: { light: "#F3F8F4", dark: "#0E1B16" } },
  { id: "lagon", name: "Lagon", swatch: ["#0A6CFF","#FF6B4A","#2BD9A0"], bg: { light: "#F5F7FB", dark: "#0A1222" } },
  { id: "terre", name: "Terre battue", swatch: ["#C2491F","#1F5C4A","#F2B33D"], bg: { light: "#F6EDE0", dark: "#1C130D" } },
  { id: "soleil", name: "Coucher de soleil", swatch: ["#FF5E3A","#FFB627","#C4A1FF"], bg: { light: "#FFF5F0", dark: "#1A1014" } },
  { id: "bonbon", name: "Bonbon", swatch: ["#7B2FF7","#FF4F8B","#00C2A8"], bg: { light: "#FFF6FA", dark: "#150C1E" } },
  { id: "arcade", name: "Rétro arcade", swatch: ["#00D4FF","#FF3CAC","#FFE600"], bg: { light: "#F4F3FF", dark: "#15123A" } },
  { id: "matin", name: "Matin", swatch: ["#1B2A6B","#FFC83D","#7CC4FF"], bg: { light: "#FFFBF2", dark: "#0C1230" } },
] as const;

export type PaletteId = (typeof PALETTES)[number]["id"];
export type Mode = "auto" | "light" | "dark";

const KP = "sthenos-palette";
const KM = "sthenos-mode";

/** Posé tel quel dans <head> : lit le choix, met data-palette / data-mode sur <html>, recolore la barre du téléphone. */
export const THEME_SCRIPT = `(function(){var B=${JSON.stringify(Object.fromEntries(PALETTES.map((p) => [p.id, p.bg])))};var r=document.documentElement,q=matchMedia("(prefers-color-scheme: dark)");
function a(){var p,m;try{p=localStorage.getItem("${KP}");m=localStorage.getItem("${KM}")}catch(e){}if(!B[p])p="saphir";if(m!=="light"&&m!=="dark")m="auto";
var d=m==="dark"||(m==="auto"&&q.matches)?"dark":"light";r.setAttribute("data-palette",p);r.setAttribute("data-mode",d);
document.querySelectorAll('meta[name="theme-color"]').forEach(function(x){x.setAttribute("content",B[p][d])})}
window.__sthenosTheme=a;a();q.addEventListener("change",a);document.addEventListener("DOMContentLoaded",a)})()`;

export function readTheme(): { palette: PaletteId; mode: Mode } {
  try {
    const p = localStorage.getItem(KP);
    const m = localStorage.getItem(KM);
    return {
      palette: (PALETTES.some((x) => x.id === p) ? p : "saphir") as PaletteId,
      mode: m === "light" || m === "dark" ? m : "auto",
    };
  } catch {
    return { palette: "saphir", mode: "auto" };
  }
}

export function saveTheme(palette: PaletteId, mode: Mode) {
  try {
    localStorage.setItem(KP, palette);
    localStorage.setItem(KM, mode);
  } catch { /* navigation privée : le choix vaut pour cette visite */ }
  const w = window as Window & { __sthenosTheme?: () => void };
  if (w.__sthenosTheme) w.__sthenosTheme();
  else document.documentElement.setAttribute("data-palette", palette);
}
