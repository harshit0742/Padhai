/* ---------- make-icons: draws Padhai's app icons from design/themes.json ---------- */
// Run once after changing the logo or Dusk Copper's colours:   node tools/make-icons.mjs
// Writes icons/icon.svg (the tab icon) and the PNGs a phone needs to install the app. The PNGs
// are drawn by Playwright's Chromium, which is already installed for the tests, so the app
// itself still needs no packages.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const themes = JSON.parse(await readFile(path.join(ROOT, 'design/themes.json'), 'utf8')).themes;
const dusk = themes.dusk;
// The gold gradient's three stops, read from the theme so the icon matches the page titles
const gold = dusk.extras.gold.match(/#[0-9A-Fa-f]{6}/g);
const CAP = 'M2 9l10-5 10 5-10 5zM6 11.5V16c3 2.6 9 2.6 12 0v-4.5M22 9v6';

/**
 * The logo on a square. `full` fills the whole square (for "maskable" icons, which phones cut
 * into a circle or squircle, so the cap stays inside the middle 60%); otherwise rounded corners.
 */
const svg = ({ full = false } = {}) => {
  const scale = full ? 0.5 : 0.62;
  const size = 24 * scale * (512 / 24);
  const offset = (512 - size) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dusk.colors.bg}"/><stop offset="1" stop-color="${dusk.extras.side}"/></linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${gold[0]}"/><stop offset=".48" stop-color="${gold[1]}"/><stop offset="1" stop-color="${gold[2]}"/></linearGradient>
  </defs>
  <rect width="512" height="512" rx="${full ? 0 : 112}" fill="url(#bg)"/>
  <g transform="translate(${offset} ${offset + size * 0.04}) scale(${size / 24})" fill="none" stroke="url(#gold)" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${CAP}"/></g>
</svg>
`;
};

await mkdir(path.join(ROOT, 'icons'), { recursive: true });
await writeFile(path.join(ROOT, 'icons/icon.svg'), svg());

const browser = await chromium.launch();
const page = await browser.newPage();
const draw = async (file, size, full) => {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg({ full })}`);
  await page.screenshot({ path: path.join(ROOT, 'icons', file), omitBackground: true });
};
await draw('icon-192.png', 192, false);
await draw('icon-512.png', 512, false);
await draw('maskable-512.png', 512, true);
// iPhones round the corners themselves and show transparency as black, so fill the square
await draw('apple-touch-icon.png', 180, true);
await browser.close();
console.log('Wrote icons/icon.svg, icon-192.png, icon-512.png, maskable-512.png and apple-touch-icon.png');
