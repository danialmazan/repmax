/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** Public files that the app does not need offline. */
const NOT_PRECACHED = [/^share\.png$/, /^licenses\//];

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

/**
 * Emits dist/sw.js from src/sw/sw.js with the list of files to precache and
 * a version derived from the content of every one of them.
 */
function serviceWorker(): Plugin {
  return {
    name: 'repmax-sw',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = new Map<string, string | Uint8Array>();
      for (const [name, item] of Object.entries(bundle)) {
        files.set(name, item.type === 'chunk' ? item.code : item.source);
      }
      for (const path of listFiles('public')) {
        const name = relative('public', path).split('\\').join('/');
        if (!name.startsWith('.')) files.set(name, readFileSync(path));
      }
      const names = [...files.keys()].filter((n) => !NOT_PRECACHED.some((re) => re.test(n))).sort();
      const hash = createHash('sha256');
      for (const name of names) hash.update(name).update(files.get(name)!);
      // Pages are cached under their directory URL (how GitHub Pages serves them).
      const urls = names.map((n) => (n === 'index.html' ? './' : n.replace(/(^|\/)index\.html$/, '$1')));
      const source = readFileSync('src/sw/sw.js', 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__PRECACHE__', JSON.stringify(urls));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// Served from GitHub Pages at danielalmazan.com/repmax/. Two HTML entries so
// shared links carry their own language's metadata without JavaScript:
// / is Spanish (default), /en/ is English.
export default defineConfig({
  base: '/repmax/',
  plugins: [serviceWorker()],
  build: {
    target: 'es2019',
    sourcemap: false,
    rolldownOptions: { input: { es: 'index.html', en: 'en/index.html' } },
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    coverage: { include: ['src/math/**'], reporter: ['text'] },
  },
});
