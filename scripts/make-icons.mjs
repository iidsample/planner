// Generates app icons from one SVG: macOS .icns, web PNGs and (if present) Android launcher icons.
//   node scripts/make-icons.mjs
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;

const gradient = `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#FFB347"/><stop offset="0.5" stop-color="#FF6B6B"/><stop offset="1" stop-color="#7C5CFA"/></linearGradient>`;

// Timeline motif drawn on a 1024 canvas, centred.
const motif = `<g transform="translate(-33 0)">
  <line x1="390" y1="330" x2="390" y2="700" stroke="#fff" stroke-opacity=".6" stroke-width="16" stroke-linecap="round" stroke-dasharray="1 36"/>
  <rect x="340" y="250" width="100" height="100" rx="50" fill="#fff"/>
  <rect x="340" y="415" width="100" height="195" rx="50" fill="#fff"/>
  <rect x="340" y="680" width="100" height="100" rx="50" fill="#fff" fill-opacity=".85"/>
  <rect x="488" y="275" width="230" height="50" rx="25" fill="#fff" fill-opacity=".92"/>
  <rect x="488" y="485" width="270" height="50" rx="25" fill="#fff" fill-opacity=".92"/>
  <rect x="488" y="705" width="180" height="50" rx="25" fill="#fff" fill-opacity=".72"/>
</g>`;

const svg = (body, defs = gradient) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><defs>${defs}</defs>${body}</svg>`);

// macOS: squircle inside the 1024 grid with transparent margin.
const macSvg = svg(`<rect x="100" y="100" width="824" height="824" rx="185" fill="url(#g)"/>${motif}`);
// Full-bleed square (web/maskable, Android legacy).
const fullSvg = svg(`<rect width="1024" height="1024" fill="url(#g)"/><g transform="translate(102 102) scale(.8)">${motif}</g>`);
const roundSvg = svg(`<circle cx="512" cy="512" r="512" fill="url(#g)"/><g transform="translate(112 112) scale(.78)">${motif}</g>`);
// Android adaptive layers: 108dp canvas, keep the motif inside the 66dp safe zone.
const fgSvg = svg(`<g transform="translate(205 205) scale(.6)">${motif}</g>`);
const bgSvg = svg(`<rect width="1024" height="1024" fill="url(#g)"/>`);

const png = (buf, size) => sharp(buf).resize(size, size).png().toBuffer();

async function mac() {
  const dir = join(root, 'build', 'icon.iconset');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const s of [16, 32, 128, 256, 512]) {
    writeFileSync(join(dir, `icon_${s}x${s}.png`), await png(macSvg, s));
    writeFileSync(join(dir, `icon_${s}x${s}@2x.png`), await png(macSvg, s * 2));
  }
  execFileSync('iconutil', ['-c', 'icns', dir, '-o', join(root, 'build', 'icon.icns')]);
  writeFileSync(join(root, 'build', 'icon.png'), await png(macSvg, 1024));
  rmSync(dir, { recursive: true, force: true });
  console.log('build/icon.icns');
}

async function web() {
  mkdirSync(join(root, 'public'), { recursive: true });
  writeFileSync(join(root, 'public', 'icon-192.png'), await png(fullSvg, 192));
  writeFileSync(join(root, 'public', 'icon-512.png'), await png(fullSvg, 512));
  console.log('public/icon-192.png, icon-512.png');
}

async function android() {
  const res = join(root, 'android', 'app', 'src', 'main', 'res');
  if (!existsSync(res)) return console.log('android/ not found, skipping Android icons');
  const sizes = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [d, s] of Object.entries(sizes)) {
    const dir = join(res, `mipmap-${d}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'ic_launcher.png'), await png(fullSvg, s));
    writeFileSync(join(dir, 'ic_launcher_round.png'), await png(roundSvg, s));
    writeFileSync(join(dir, 'ic_launcher_foreground.png'), await png(fgSvg, Math.round(s * 2.25)));
    writeFileSync(join(dir, 'ic_launcher_background.png'), await png(bgSvg, Math.round(s * 2.25)));
  }
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`;
  const any = join(res, 'mipmap-anydpi-v26');
  mkdirSync(any, { recursive: true });
  writeFileSync(join(any, 'ic_launcher.xml'), xml);
  writeFileSync(join(any, 'ic_launcher_round.xml'), xml);
  console.log('android launcher icons');
}

await mac();
await web();
await android();
