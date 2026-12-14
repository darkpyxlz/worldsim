// Bundle the game into one self-contained HTML file: dist/index.html
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const root = new URL('..', import.meta.url).pathname;
const out = await build({
  entryPoints: [root + 'src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  write: false,
  legalComments: 'none',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const css = readFileSync(root + 'src/ui/style.css', 'utf8');
let html = readFileSync(root + 'index.html', 'utf8');
const swap = (from, to) => {
  if (!html.includes(from)) throw new Error('index.html is missing ' + from);
  html = html.replace(from, () => to);
};
swap('<link rel="stylesheet" href="src/ui/style.css">', `<style>\n${css}</style>`);
swap('<script type="module" src="src/main.js"></script>', `<script>\n${js}</script>`);
mkdirSync(root + 'dist', { recursive: true });
writeFileSync(root + 'dist/index.html', html);
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
