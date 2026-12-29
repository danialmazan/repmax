// Renders the app icons and the sharing image into public/ with the
// project's own self-hosted font, using Playwright's Chromium:
//   node tools/build-icons.mjs
import { chromium } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';

const font = (file) => `data:font/woff2;base64,${readFileSync(`public/fonts/${file}`).toString('base64')}`;

const BG = '#0b0b0b';
const LIME = '#c6ff1a';

const css = `
  @font-face { font-family: B; src: url(${font('barlow-condensed-700.woff2')}); font-weight: 700; }
  @font-face { font-family: B; src: url(${font('barlow-condensed-600.woff2')}); font-weight: 600; }
  * { margin: 0; box-sizing: border-box; }
  body { background: transparent; }
`;

/** The loaded-barbell mark (same drawing as the in-app logo). */
const mark = (px, bar = '#707070') => `
  <svg width="${px}" height="${px}" viewBox="0 0 24 24" style="display:block">
    <rect x="1" y="11" width="22" height="2" rx="1" fill="${bar}"/>
    <g fill="${LIME}">
      <rect x="4" y="5" width="3" height="14" rx="1"/><rect x="7.6" y="7.5" width="2" height="9" rx="0.8"/>
      <rect x="17" y="5" width="3" height="14" rx="1"/><rect x="14.4" y="7.5" width="2" height="9" rx="0.8"/>
    </g>
  </svg>`;

/** Icon: the mark on charcoal. `safe` shrinks it for maskable icons. Corners are
 *  rounded unless the phone crops the icon itself (maskable and Apple touch). */
const icon = (size, { safe = 1, bar, rounded = true } = {}) => `
  <div id="art" style="width:${size}px;height:${size}px;background:${BG};border-radius:${rounded ? size * 7 / 32 : 0}px;display:flex;align-items:center;justify-content:center;">
    ${mark(size * 0.86 * safe, bar)}
  </div>`;

const share = `
  <div id="art" style="width:1200px;height:630px;background:${BG};display:flex;flex-direction:column;justify-content:center;padding:0 110px;">
    <div style="display:flex;align-items:center;gap:34px">
      <div style="font:700 210px/0.9 B;color:#f8f8f8;letter-spacing:2px">REP<span style="color:${LIME}">MAX</span></div>
      ${mark(190)}
    </div>
    <div style="display:flex;align-items:center;gap:22px;margin-top:36px">
      <i style="display:block;width:10px;height:58px;border-radius:5px;background:${LIME}"></i>
      <span style="font:600 64px/1 B;color:#a3a3a3;letter-spacing:1px">1RM · EPLEY · BRZYCKI · LOMBARDI</span>
    </div>
  </div>`;

const outputs = [
  ['icons/icon-192.png', icon(192)],
  ['icons/icon-512.png', icon(512)],
  ['icons/icon-maskable-512.png', icon(512, { safe: 0.78, rounded: false })],
  ['icons/apple-touch-icon.png', icon(180, { safe: 0.9, rounded: false })],
  ['icons/favicon-32.png', icon(32, { safe: 1.12, bar: '#9a9a9a' })],
  ['share.png', share],
];

mkdirSync('public/icons', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [path, body] of outputs) {
  await page.setContent(`<style>${css}</style>${body}`);
  await page.evaluate(() => document.fonts.ready);
  await page.locator('#art').screenshot({ path: `public/${path}`, omitBackground: true });
  console.log(`public/${path}`);
}
await browser.close();
