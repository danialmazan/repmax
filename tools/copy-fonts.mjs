// Copies the self-hosted font files (and licences) from the pinned
// @fontsource packages into public/. Run after updating those packages:
//   node tools/copy-fonts.mjs
import { copyFileSync, mkdirSync } from 'node:fs';

const files = [
  ['@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-600.woff2'],
  ['@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2', 'fonts/barlow-condensed-700.woff2'],
  ['@fontsource-variable/geist/files/geist-latin-wght-normal.woff2', 'fonts/geist-variable.woff2'],
  ['@fontsource/barlow-condensed/LICENSE', 'licenses/barlow-condensed-OFL.txt'],
  ['@fontsource-variable/geist/LICENSE', 'licenses/geist-OFL.txt'],
];

mkdirSync('public/fonts', { recursive: true });
mkdirSync('public/licenses', { recursive: true });
for (const [from, to] of files) copyFileSync(`node_modules/${from}`, `public/${to}`);
console.log(`Copied ${files.length} files into public/.`);
