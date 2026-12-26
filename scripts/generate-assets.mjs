// Draws the TabGarden icon and illustrations and renders the PNGs.
// Run with: node scripts/generate-assets.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const C = {
  ink: '#30352D',
  sage: '#748B65',
  sageDark: '#5F7652',
  olive: '#A1A477',
  oliveDark: '#85885D',
  terra: '#C47B60',
  terraDark: '#A8644B',
  ivory: '#FBFAF4',
  paper: '#F6F5EF',
  line: '#E3E2D8',
  soft: '#EFEEE5',
};

const write = (path, text) => writeFileSync(path, text);

// ---------- app icon ----------
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <rect width="128" height="128" rx="28" fill="${C.ink}"/>
  <rect x="20" y="22" width="46" height="24" rx="7" fill="${C.sage}"/>
  <rect x="20" y="34" width="88" height="70" rx="9" fill="${C.paper}"/>
  <path d="M64 94V64" stroke="${C.ink}" stroke-width="5" stroke-linecap="round" fill="none"/>
  <path d="M64 78C52 78 46 70 46 61C57 61 64 67 64 78Z" fill="${C.olive}"/>
  <path d="M64 69C64 57 72 49 87 49C87 61 79 69 64 69Z" fill="${C.sage}"/>
</svg>`;

// ---------- shared drawing helpers ----------
function tabCard(x, y, w, h, color) {
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#FFFFFF" stroke="${C.line}" stroke-width="2"/>
    <rect x="${x}" y="${y}" width="${w}" height="${Math.max(12, h * 0.16)}" rx="8" fill="${color}"/>
    <rect x="${x}" y="${y + 8}" width="${w}" height="${Math.max(6, h * 0.1)}" fill="${color}"/>
    <rect x="${x + 10}" y="${y + h * 0.38}" width="${w * 0.6}" height="5" rx="2.5" fill="${C.line}"/>
    <rect x="${x + 10}" y="${y + h * 0.38 + 14}" width="${w * 0.42}" height="5" rx="2.5" fill="${C.line}"/>
  </g>`;
}
function leaf(x, y, rot, color, s = 1) {
  return `<ellipse cx="${x}" cy="${y}" rx="${14 * s}" ry="${6 * s}" fill="${color}" transform="rotate(${rot} ${x} ${y})"/>`;
}
function sprout(x, y, color) {
  return `<path d="M${x} ${y}v-22" stroke="${C.ink}" stroke-width="3" stroke-linecap="round"/>${leaf(x - 9, y - 20, -30, color)}${leaf(x + 9, y - 25, 30, color)}`;
}

// ---------- empty workspace illustration ----------
const empty = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="320" height="200">
  <ellipse cx="90" cy="176" rx="120" ry="30" fill="${C.soft}"/>
  <ellipse cx="240" cy="180" rx="110" ry="26" fill="${C.olive}"/>
  <ellipse cx="160" cy="184" rx="140" ry="24" fill="${C.sage}"/>
  ${tabCard(78, 100, 62, 80, C.sage)}
  ${tabCard(150, 70, 62, 110, C.olive)}
  ${tabCard(222, 112, 62, 68, C.terra)}
  ${sprout(109, 100, C.sageDark)}
  ${sprout(181, 70, C.oliveDark)}
  ${sprout(253, 112, C.terraDark)}
  ${leaf(48, 168, -20, C.sageDark, 0.9)}
  ${leaf(300, 166, 25, C.oliveDark, 0.9)}
</svg>`;

// ---------- demo preview (16:9) ----------
function island(cx, cy, top, base, cards, accent) {
  const rx = 250;
  const ry = 62;
  const stack = cards
    .map((h, i) => tabCard(cx - 150 + i * 78, cy - h - 4, 66, h, accent))
    .join('');
  return `<g>
    <ellipse cx="${cx}" cy="${cy + 26}" rx="${rx}" ry="${ry}" fill="${base}"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${top}"/>
    ${stack}
    ${sprout(cx + 190, cy - 6, base)}
    ${leaf(cx - 200, cy + 10, -15, base, 1.2)}
  </g>`;
}
const preview = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900">
  <rect width="1600" height="900" fill="${C.ivory}"/>
  <path d="M420 470C560 560 640 600 780 560" stroke="${C.line}" stroke-width="14" stroke-linecap="round" fill="none"/>
  <path d="M900 540C1000 470 1100 420 1190 360" stroke="${C.line}" stroke-width="14" stroke-linecap="round" fill="none"/>
  <path d="M820 600C860 700 960 740 1060 740" stroke="${C.line}" stroke-width="14" stroke-linecap="round" fill="none"/>
  ${island(380, 380, C.sage, C.sageDark, [150, 190, 130, 170], C.sage)}
  ${island(1180, 330, C.terra, C.terraDark, [170, 120, 200], C.terra)}
  ${island(900, 700, C.olive, C.oliveDark, [130, 160, 110, 150], C.olive)}
  ${leaf(120, 760, -20, C.olive, 1.6)}${leaf(1480, 160, 25, C.sage, 1.6)}${leaf(1450, 780, -35, C.terra, 1.4)}
  ${leaf(160, 130, 20, C.sage, 1.3)}${leaf(700, 120, -25, C.olive, 1.2)}
</svg>`;

// ---------- write everything ----------
for (const dir of ['public/icon', 'src/assets', 'demo/public', 'docs/assets']) mkdirSync(dir, { recursive: true });

write('public/icon.svg', icon);
write('demo/public/icon.svg', icon);
write('docs/assets/icon.svg', icon);
write('src/assets/empty-workspace.svg', empty);
write('docs/assets/empty-workspace.svg', empty);
write('docs/assets/demo-preview.svg', preview);

for (const size of [16, 32, 48, 96, 128]) {
  await sharp(Buffer.from(icon), { density: 384 }).resize(size, size).png().toFile(`public/icon/${size}.png`);
}
await sharp(Buffer.from(icon), { density: 600 }).resize(512, 512).png().toFile('docs/assets/icon-512.png');
await sharp(Buffer.from(preview), { density: 144 }).resize(1600, 900).png().toFile('docs/assets/demo-preview.png');
await sharp(Buffer.from(preview), { density: 144 }).resize(1600, 900).png().toFile('demo/public/demo-preview.png');
await sharp(Buffer.from(empty), { density: 288 }).resize(640, 400).png().toFile('docs/assets/empty-workspace.png');
console.log('assets written');
