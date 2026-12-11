import { readFileSync, writeFileSync } from 'node:fs';

const projectFile = path => new URL('../' + path, import.meta.url);
const read = path => readFileSync(projectFile(path), 'utf8');
const replace = (text, search, replacement) => {
  if (!(search instanceof RegExp ? search.test(text) : text.includes(search))) throw new Error('Offline source changed: ' + search);
  return text.replace(search, () => replacement);
};

const data = JSON.stringify(JSON.parse(read('boss-data.json'))).replaceAll('<', '\\u003c');
const engine = read('engine.mjs').replace(/^export function /gm, 'function ');
const presentation = read('presentation.mjs').replace(/^export /gm, '');
let app = replace(read('app.js'), "import { dayTwoAvailability, findNightlords } from './engine.mjs';", '');
app = replace(app, "  const response = await fetch(new URL('./boss-data.json', import.meta.url));\n  if (!response.ok) throw new Error('Boss data unavailable');\n  data = await response.json();", '  data = embeddedData;');
app = replace(app, "import { nightlordDisplay, reasonDisplay, weaknessLabels, weaknessMarkup } from './presentation.mjs';", '');

const script = `'use strict';\nconst embeddedData = ${data};\n${engine}\n${presentation}\n${app}`;
if (/<\/script/i.test(script)) throw new Error('Unexpected inline script end tag');
const standalone = replace(read('index.html'), /^  <!-- PWA head -->\n[\s\S]*?^  <!-- End PWA head -->\n/m, '');
let html = replace(standalone, '<link rel="stylesheet" href="./style.css">', `<style>\n${read('style.css')}</style>`);
const nameless = readFileSync(projectFile('assets/nameless.png')).toString('base64');
html = replace(html, 'src="./assets/nameless.png"', `src="data:image/png;base64,${nameless}"`);
for (const mode of ['normal', 'reverse']) {
  const path = `assets/daphne-${mode}.webp`;
  const image = readFileSync(projectFile(path)).toString('base64');
  html = replace(html, `src="./${path}"`, `src="data:image/webp;base64,${image}"`);
}
html = replace(html, '  <script type="module" src="./app.js"></script>\n', '');
html = replace(html, '</body>', `<script>\n${script}</script>\n</body>`);
writeFileSync(projectFile('offline.html'), html);
