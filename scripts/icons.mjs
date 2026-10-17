// Génère les icônes PNG de la PWA à partir d'un SVG (npm run icons).
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const svg = (pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0b0b0c"/>
  <g transform="translate(${pad} ${pad}) scale(${(512 - pad * 2) / 512})">
    <rect x="56" y="56" width="400" height="400" rx="88" fill="#d7ff3a"/>
    <path d="M166 150 L256 256 L346 150 M166 362 L256 256 L346 362" stroke="#0b0b0c" stroke-width="58" stroke-linecap="square" fill="none"/>
  </g>
</svg>`;

mkdirSync("public/icons", { recursive: true });
const jobs = [
  ["icon-192.png", 192, 0],
  ["icon-512.png", 512, 0],
  ["apple-touch-icon.png", 180, 0],
  ["icon-maskable-512.png", 512, 60],
];
for (const [name, size, pad] of jobs) {
  await sharp(Buffer.from(svg(pad))).resize(size, size).png().toFile(`public/icons/${name}`);
}
await sharp(Buffer.from(svg(0))).resize(48, 48).png().toFile("public/favicon.png");
console.log("Icônes générées dans public/icons");
