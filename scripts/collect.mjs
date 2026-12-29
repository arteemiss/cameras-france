// Construit public/data/cameras.json. Une source en panne garde ses caméras de la fois précédente.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = new URL('../public/data/cameras.json', import.meta.url), LINKS = new URL('../data-src/liens.json', import.meta.url);
const BF = 'https://www.bison-fute.gouv.fr/', LY = 'https://data.grandlyon.com/geoserver/metropole-de-lyon/ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&typename=metropole-de-lyon:pvo_patrimoine_voirie.pvocameracriter&outputFormat=application/json&SRSNAME=EPSG:4326';
const OR = 'https://data.orleans-metropole.fr/api/explore/v2.1/catalog/datasets/om-webcam-dispositif/exports/json';
const j = async (u, retry = 2) => { const r = await fetch(u, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'cam-map-builder/1.0' } }); if (r.status >= 500 && retry) { await new Promise(k => setTimeout(k, 1500)); return j(u, retry - 1); } if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };

export function lambert93(x, y) { // vers WGS84
  const n = 0.725607765053267, C = 11754255.426096, xs = 700000, ys = 12655612.049876, e = 0.0818191910428158;
  const R = Math.hypot(x - xs, y - ys), g = Math.atan((x - xs) / (ys - y)), iso = -Math.log(R / C) / n;
  let p = 2 * Math.atan(Math.exp(iso)) - Math.PI / 2;
  for (let i = 0; i < 12; i++) p = 2 * Math.atan(((1 + e * Math.sin(p)) / (1 - e * Math.sin(p))) ** (e / 2) * Math.exp(iso)) - Math.PI / 2;
  return { lat: +(p * 180 / Math.PI).toFixed(6), lon: +((g / n) * 180 / Math.PI + 3).toFixed(6) };
}
async function geocode(q, dep) {
  const f = (await j('https://data.geopf.fr/geocodage/search?limit=10&index=poi,address&q=' + encodeURIComponent(q))).features;
  const ok = f.find(x => { const c = [].concat(x.properties.citycode ?? x.properties.postcode ?? []); return c.some(v => String(v).startsWith(dep)); });
  if (!ok) throw new Error('lieu introuvable : ' + q);
  const [lon, lat] = ok.geometry.coordinates; return { lat, lon, approx: true };
}
// Un lien mort (404, 410) est retiré ; un site qui ne répond pas est gardé, la panne peut être passagère.
async function alive(url) {
  let r; try { r = await fetch(url, { signal: AbortSignal.timeout(12000) }); r.body?.cancel(); } catch { return url; }
  if (r.url.includes('archives=')) throw new Error(`webcam arrêtée, page d'archives : ${url}`); // Skaping renvoie vers une vieille image
  if ([404, 410].includes(r.status)) throw new Error(`lien mort : ${url}`);
  return url;
}
// Les pages Skaping publient la position exacte de la webcam ; sinon on garde la position approximative du lieu.
async function pagePos(url) {
  try {
    const h = await (await fetch(url, { signal: AbortSignal.timeout(12000) })).text(), g = k => parseFloat(h.match(new RegExp(`place:location:${k}"\\s+content="([-\\d.]+)"`))?.[1]);
    const lat = g('latitude'), lon = g('longitude'); return lat && lon ? { lat, lon } : null;
  } catch { return null; }
}
async function each(list, fn) { const out = []; for (const x of list) try { out.push(await fn(x)); } catch (e) { console.warn('  ignorée :', e.message); } return out; }

const sources = {
  bisonfute: { name: 'Bison Futé', url: BF + 'maintenant.html', licence: 'lien vers la vidéo, reproduction non autorisée', async get() {
    const [ms] = await j(BF + 'data/iteration/date.json');
    const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(ms).map(x => [x.type, x.value]));
    const d = await j(`${BF}data/data-${p.year}${p.month}${p.day}-${p.hour}${p.minute}${p.second}/trafic/maintenant/camerasOL6/camerasOL6.json`);
    return d.features.map(f => ({ id: f.id, name: f.properties.libelleCamera.replace(/&nbsp;/g, ' '), ...lambert93(...f.geometry.coordinates), kind: 'link', direct: true, url: new URL(f.properties.sourceFlux, BF).href, by: f.properties.gestionnaire }));
  } },
  lyon: { name: 'Métropole de Lyon (Criter)', url: 'https://www.data.gouv.fr/datasets/cameras-web-criter-de-la-metropole-de-lyon', licence: 'Licence Ouverte 2.0', async get() {
    return (await j(LY)).features.map(({ geometry: g, properties: p }) => ({ id: p.numeromaintenance, name: `${p.libellelong}, direction ${p.nom}`, lat: g.coordinates[1], lon: g.coordinates[0], kind: 'image', url: p.url }));
  } },
  loire: { name: 'Département de Loire-Atlantique', url: 'https://www.data.gouv.fr/datasets/webcams-du-pont-de-saint-nazaire-et-des-bacs-de-loire-temps-reel', licence: 'Licence Ouverte 2.0', async get() {
    const at = [['psn', 'Pont de Saint-Nazaire', 'Pont de Saint-Nazaire'], ['indre1', 'Bac Basse-Indre / Indret, vue 1', 'Basse-Indre Indre'], ['indre2', 'Bac Basse-Indre / Indret, vue 2', 'Basse-Indre Indre'], ['coueron1', 'Bac Couëron / Le Pellerin, vue 1', 'Quai Couëron'], ['coueron2', 'Bac Couëron / Le Pellerin, vue 2', 'Quai Couëron']];
    return each(at, async ([id, name, q]) => ({ id, name, ...await geocode(q, '44'), kind: 'image', url: null, file: id + '.jpg' }));
  } },
  orleans: { name: 'Orléans Métropole', url: 'https://www.data.gouv.fr/datasets/webcam-orleans-metropole', licence: 'liste en Licence Ouverte 2.0, lien vers la caméra', async get() {
    return each(await j(OR), async w => {
      await alive(w.url_webcam);
      const town = w.nom_webcam.split(' - ').pop(), adr = w.adresse_complete_equipement;
      const pos = w.geo_point_webcam ?? await pagePos(w.url_webcam) ?? await geocode(adr?.includes(town) ? adr : town, '45');
      return { id: w.id_webcam, name: w.nom_webcam.replace(/^Webcam /, '') + (w.geo_point_webcam ? ', Orléans' : ''), ...pos, kind: 'link', url: w.url_webcam };
    });
  } },
};
const links = JSON.parse(fs.readFileSync(LINKS));
const manual = (name, url, key, mk, kind) => ({ name, url, licence: 'lien vers la caméra', get: () => each(links[key], async ([n, q, dep, ref]) => ({ id: ref, name: n, url: await alive(mk(ref)), ...(await pagePos(mk(ref)) ?? await geocode(q, dep)), kind: 'link', ...kind })) });
// Les adresses sont prises sans le jeton du site : certaines caméras répondent alors par une petite image « NON AUTORISE », on les écarte.
sources.inforoute05 = { name: 'Inforoute Hautes-Alpes', url: 'https://www.inforoute05.fr/', licence: 'lien vers la caméra', async get() {
  const f = (await j('https://www.inforoute05.fr/ws/geojson/camera')).features, names = { TRVC2: 'Tunnel des Roches Violettes, vue 2', TRVC3: 'Tunnel des Roches Violettes, vue 3', LAU1: 'Col du Lautaret, vue 1', LAU2: 'Col du Lautaret, vue 2' };
  return (await Promise.all(f.map(async c => {
    const u = new URL(c.imageUrl); u.search = '?size=LARGE';
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(20000) }), size = (await r.arrayBuffer()).byteLength;
      if (!r.ok || !r.headers.get('content-type')?.startsWith('image/') || size < 15000) return null;
    } catch { return null; }
    const id = u.pathname.split('/').pop().replace('.jpg', ''), [lon, lat] = c.geometry.coordinates;
    return { id, name: names[id] ?? c.libelle.replace(/\s+/g, ' ').trim(), lat, lon, kind: 'link', direct: true, url: u.href };
  }))).filter(Boolean);
} };
sources.skaping = manual('Skaping', 'https://www.skaping.com/', 'skaping', r => 'https://www.skaping.com/' + r);

// SpotAiR : positions et liens sous ODbL. La liste est un relevé fixe tant que nous n'avons pas de clé d'API ; chaque image est testée à chaque collecte.
export const paris = (d = new Date()) => Date.parse(d.toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T') + 'Z');
export function pathAge(url, now = paris()) { // minutes, d'après .../2026/12/29/large/13-10.jpg (heure de Paris)
  const m = url?.match(/\/(\d{4})\/(\d\d)\/(\d\d)\/(?:.*\/)?(\d\d)-(\d\d)\.\w+$/); return m ? (now - Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5])) / 60000 : null;
}
async function fresh(c, maxH = 48, min = 5000, retry = 1) { // une image de nuit, presque noire, peut peser moins de 2 Ko
  const h = { 'user-agent': 'cam-map-builder/1.0' }, signal = AbortSignal.timeout(15000);
  try {
    if (c.test?.includes('//api.skaping.com/')) {
      const r = await fetch(c.test, { headers: h, signal, redirect: 'manual' }), a = pathAge(r.headers.get('location')); r.body?.cancel();
      return a === null ? 'sans date' : a < 1440 ? 'ok' : 'image ancienne';
    }
    const r = await fetch(c.test ?? c.url, { headers: h, signal });
    if (!r.ok) { r.body?.cancel(); return 'erreur ' + r.status; }
    if (!r.headers.get('content-type')?.startsWith('image/')) { r.body?.cancel(); return "pas une image"; }
    const at = Date.parse(r.headers.get('last-modified') ?? ''); if (Date.now() - at > maxH * 3600e3) { r.body?.cancel(); return 'image ancienne'; }
    return (await r.arrayBuffer()).byteLength < min ? 'image vide' : 'ok';
  } catch { return retry ? fresh(c, maxH, min, 0) : 'pas de réponse'; }
}
sources.spotair = { name: 'SpotAiR Webcams Database', url: 'https://webcams.spotair.mobi/legal.php', licence: 'positions et liens sous licence ODbL, images à leurs exploitants', async get() {
  const list = JSON.parse(fs.readFileSync(new URL('../data-src/spotair.json', import.meta.url))).webcams, todo = [...list], keep = [], stats = {};
  await Promise.all(Array.from({ length: 12 }, async () => { for (let c; (c = todo.shift());) {
    const s = await fresh(c); (stats[c.by] ??= {})[s] = (stats[c.by][s] ?? 0) + 1;
    if (s === 'ok') { const { test, ...x } = c; keep.push({ ...x, kind: 'link', direct: !test }); }
  } }));
  console.log('spotair, tests :', JSON.stringify(stats)); return keep.sort((a, b) => a.id - b.id);
} };
// Vision-Environnement, Viewsurf, Météo Centre et quelques diffuseurs isolés : liens relevés à la main, chacun testé à chaque collecte.
export function pageAge(html, now = Date.now()) { // minutes, d'après la date la plus récente citée par le lecteur de la page
  const utc = [...html.matchAll(/(?:media_|tsp=)(\d{10})(?!\d)/g)].map(m => m[1] * 1000);
  const loc = [...html.matchAll(/\bP(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\d+\.jpg/g)].map(m => Date.UTC(2000 + +m[1], m[2] - 1, m[3], m[4], m[5]) - (paris(new Date(now)) - now));
  const at = Math.max(...utc, ...loc); return Number.isFinite(at) ? (now - at) / 60000 : null;
}
async function freshPage(c, retry = 1) {
  try {
    const r = await fetch(c.url, { headers: { 'user-agent': 'cam-map-builder/1.0' }, signal: AbortSignal.timeout(45000) }); if (!r.ok) { r.body?.cancel(); return 'erreur ' + r.status; }
    const a = pageAge(await r.text()); return a === null ? 'sans date' : a < -60 ? 'date incohérente' : a < 1440 ? 'ok' : 'image ancienne';
  } catch (e) { if (retry) return freshPage(c, 0); console.log('  sans réponse :', c.name, e.cause?.code ?? e.name); return 'pas de réponse'; }
}
const network = (key, name, url, licence) => ({ name, url, licence, async get() {
  const todo = JSON.parse(fs.readFileSync(new URL('../data-src/reseaux.json', import.meta.url))).webcams.filter(w => w.net === key), keep = [], stats = {};
  await Promise.all(Array.from({ length: key === 'meteocentre' ? 1 : 6 }, async () => { for (let c; (c = todo.shift());) {
    if (key === 'meteocentre') await new Promise(k => setTimeout(k, 6000)); // petit site associatif : une page toutes les 6 s
    const s = await (c.page ? freshPage(c) : fresh(c, 24, 1000)); stats[s] = (stats[s] ?? 0) + 1;
    if (s !== 'ok') console.log(`  écartée (${s}) :`, c.name);
    if (s === 'ok') { const { net, test, page, ...x } = c; keep.push({ direct: false, ...x, kind: 'link' }); }
  } }));
  console.log(key + ', tests :', JSON.stringify(stats)); return keep.sort((a, b) => String(a.id).localeCompare(String(b.id)));
} });
sources.visionenv = network('visionenv', 'Vision-Environnement', 'https://www.vision-environnement.com/', 'lien vers le lecteur, reproduction sur accord écrit');
sources.viewsurf = network('viewsurf', 'Viewsurf', 'https://viewsurf.com/', 'lien vers la page, reproduction sur accord');
sources.meteocentre = network('meteocentre', 'Météo Centre - Val de Loire', 'https://www.meteo-centre.fr/', 'lien vers la page de la webcam');
sources.divers = network('divers', 'Villes et clubs', 'https://github.com/arteemiss/cameras-france/blob/main/SOURCES.md', "lien vers l'image de l'exploitant");
export const pageKey = u => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/(video|live)?\/?$/, '').replace(/\/(video|live)$/, '').toLowerCase();

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT)) : { cameras: [], sources: {} }, res = { generated: new Date().toISOString(), sources: {}, cameras: [] };
  const got = await Promise.all(Object.entries(sources).map(async ([k, s]) => {
    try { const c = (await s.get()).filter(x => x.lat > 41 && x.lat < 51.5 && x.lon > -5.5 && x.lon < 10); if (!c.length) throw new Error('vide'); return [k, s, c.map(x => ({ ...x, id: `${k}-${x.id}`, source: k }))]; }
    catch (e) { console.warn(`${k} : ${e.message}, liste précédente conservée`); return [k, s, old.cameras.filter(x => x.source === k)]; }
  }));
  const seen = new Set(got.filter(([k]) => k !== 'spotair').flatMap(([, , c]) => c.map(x => pageKey(x.url ?? ''))));
  for (const g of got) if (g[0] === 'spotair') g[2] = g[2].filter(x => !seen.has(pageKey(x.url)));
  for (const [k, { name, url, licence }, c] of got) { res.sources[k] = { name, url, licence, count: c.length }; res.cameras.push(...c); console.log(k, c.length); }
  if (!res.cameras.length) process.exit(1);
  fs.writeFileSync(OUT, JSON.stringify(res)); console.log('total', res.cameras.length);
}
