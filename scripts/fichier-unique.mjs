// Version en un seul fichier HTML, pour essayer sans hébergement.
import fs from 'node:fs';
const r = f => fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8'), safe = s => s.replaceAll('</script', '<\\/script');
let h = r('index.html');
const sub = (a, b) => { if (!h.includes(a)) throw new Error('absent : ' + a); h = h.replace(a, () => b); };
sub('<link rel="stylesheet" href="vendor/leaflet.css"><link rel="stylesheet" href="style.css?v=dev">', `<style>${r('vendor/leaflet.css').replace(/url\([^)]*\)/g, 'none')}\n${r('style.css')}</style>`);
sub('<script src="vendor/leaflet.js"></script>', `<script>${safe(r('vendor/leaflet.js'))}</script>`);
sub('<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon.svg" type="image/svg+xml">', `<link rel="icon" href="data:image/svg+xml,${encodeURIComponent(r('icon.svg'))}">`);
const app = r('app.js').replace(/^import .*\n/gm, '').replace("const r = await fetch('data/cameras.json', { cache: 'no-cache' }); if (!r.ok) throw 0;\n  const d = await r.json();", () => `const d = ${r('data/cameras.json').replaceAll('<', '\\u003c')};`);
if (app.includes('data/cameras.json')) throw new Error('données non intégrées');
sub('<script type="module" src="app.js?v=dev"></script>', `<script type="module">${safe((r('core.js') + r('icons.js')).replace(/^export /gm, '') + app)}</script>`);
fs.writeFileSync(process.argv[2], h);
