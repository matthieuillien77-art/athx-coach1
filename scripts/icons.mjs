// Génère les icônes PNG de la PWA σθένος (npm run icons).
// La lettre σ est dessinée en tracé (pas de police nécessaire).
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const sigma = `
  <g transform="translate(256 268)">
    <circle cx="-14" cy="34" r="104" fill="none" stroke="#fff" stroke-width="40"/>
    <path d="M-14 -70 H150" stroke="#fff" stroke-width="40" stroke-linecap="round"/>
  </g>`;

const svg = (pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#efe8dd"/>
  <g transform="translate(${pad} ${pad}) scale(${(512 - pad * 2) / 512})">
    <circle cx="256" cy="256" r="216" fill="#2747c9"/>
    <circle cx="256" cy="256" r="196" fill="none" stroke="#efe8dd" stroke-width="4" opacity=".55"/>
    ${sigma}
  </g>
</svg>`;

mkdirSync("public/icons", { recursive: true });
const jobs = [
  ["icon-192.png", 192, 0],
  ["icon-512.png", 512, 0],
  ["apple-touch-icon.png", 180, 0],
  ["icon-maskable-512.png", 512, 70],
];
for (const [name, size, pad] of jobs) {
  await sharp(Buffer.from(svg(pad))).resize(size, size).png().toFile(`public/icons/${name}`);
}
await sharp(Buffer.from(svg(0))).resize(48, 48).png().toFile("public/favicon.png");
console.log("Icônes σθένος générées dans public/icons");
