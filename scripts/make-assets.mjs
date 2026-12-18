// Generates the Open Graph image (public/og.png).
// Run with: node scripts/make-assets.mjs
// Uses sharp, which is installed alongside Next.js. The artwork is drawn here as SVG.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
await mkdir(path.join(root, "public"), { recursive: true });

const sans = "Segoe UI, Helvetica Neue, Arial, sans-serif";
const serif = "Georgia, Cambria, Times New Roman, serif";
const mono = "Consolas, Menlo, monospace";
const ink = "#1f1c14";
const yellow = "#f4c81f";

let rules = "";
for (let y = 46; y < 630; y += 36) rules += `<path d="M0 ${y}h1200" stroke="${ink}" stroke-opacity=".06"/>`;

const source = [
  ["# Release notes", ink, 700],
  ["", ink, 400],
  ["Version **2.4** ships *today*.", "#5d5646", 400],
  ["", ink, 400],
  ["- [x] Faster search", "#5d5646", 400],
  ["- [x] Dark mode", "#5d5646", 400],
  ["- [ ] Offline sync", "#5d5646", 400],
]
  .map(([text, fill, weight], i) => `<text x="700" y="${196 + i * 30}" font-family="${mono}" font-size="19" font-weight="${weight}" fill="${fill}">${text}</text>`)
  .join("\n");

const checks = [
  ["Faster search", true],
  ["Dark mode", true],
  ["Offline sync", false],
]
  .map(([label, done], i) => {
    const y = 508 + i * 30;
    const box = done
      ? `<rect x="700" y="${y - 15}" width="18" height="18" rx="4" fill="${yellow}"/><path d="m704 ${y - 6} 4 4 7-8" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<rect x="701" y="${y - 14}" width="16" height="16" rx="4" fill="none" stroke="#a39c8a" stroke-width="2"/>`;
    return `${box}<text x="730" y="${y}" font-family="${sans}" font-size="19" fill="${ink}">${label}</text>`;
  })
  .join("\n");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <filter id="shadow" x="-10%" y="-10%" width="120%" height="130%"><feGaussianBlur in="SourceAlpha" stdDeviation="20"/><feOffset dy="16"/><feComponentTransfer><feFuncA type="linear" slope=".18"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <clipPath id="card"><rect x="664" y="96" width="472" height="510" rx="18"/></clipPath>
  </defs>
  <rect width="1200" height="630" fill="#fdfbf3"/>
  ${rules}
  <g transform="translate(72 70) scale(2.1)">
    <rect width="32" height="32" rx="8" fill="${yellow}"/>
    <path d="M13 8.5 10.6 23.5M21.4 8.5 19 23.5M8 13.2h17M7 19h17" fill="none" stroke="${ink}" stroke-width="2.7" stroke-linecap="round"/>
  </g>
  <text x="156" y="117" font-family="${sans}" font-size="36" font-weight="700" fill="${ink}">MarkdownPad</text>
  <rect x="66" y="322" width="444" height="34" fill="${yellow}" opacity=".85"/>
  <text font-family="${serif}" font-size="74" fill="${ink}" letter-spacing="-1.5">
    <tspan x="72" y="262">Write Markdown.</tspan>
    <tspan x="72" y="346" font-style="italic">See it finished</tspan>
    <tspan x="72" y="430">as you type.</tspan>
  </text>
  <text x="72" y="500" font-family="${sans}" font-size="24" fill="#5d5646">Free editor with live preview, tables and maths.</text>
  <text x="72" y="536" font-family="${sans}" font-size="24" fill="#5d5646">Export to HTML or PDF. Nothing is uploaded.</text>
  <g filter="url(#shadow)"><rect x="664" y="96" width="472" height="510" rx="18" fill="#fff"/></g>
  <g clip-path="url(#card)">
    <rect x="664" y="96" width="472" height="46" fill="#f3f0e6"/>
    <circle cx="690" cy="119" r="6" fill="#d9d3c2"/><circle cx="710" cy="119" r="6" fill="#d9d3c2"/><circle cx="730" cy="119" r="6" fill="#d9d3c2"/>
    <rect x="1050" y="107" width="68" height="24" rx="6" fill="${yellow}"/>
    <text x="1084" y="124" text-anchor="middle" font-family="${sans}" font-size="13" font-weight="600" fill="${ink}">Export</text>
    <rect x="664" y="142" width="472" height="254" fill="#fbf7e8"/>
    <path d="M664 396h472" stroke="#e6e0cf"/>
  </g>
  ${source}
  <text x="700" y="446" font-family="${sans}" font-size="28" font-weight="700" fill="${ink}">Release notes</text>
  <path d="M700 460h400" stroke="#e6e0cf" stroke-width="1.5"/>
  ${checks}
  <rect x="664" y="96" width="472" height="510" rx="18" fill="none" stroke="#e2dccb"/>
</svg>`;

const out = path.join(root, "public", "og.png");
await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: true, quality: 92 }).toFile(out);
console.log("wrote", path.relative(root, out));
