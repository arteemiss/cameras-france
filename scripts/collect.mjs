// Construit public/data/cameras.json. Une source en panne garde ses caméras de la fois précédente.
import fs from 'node:fs';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
net.setDefaultAutoSelectFamilyAttemptTimeout(5000); // par défaut 250 ms : trop court pour les petits serveurs d'aéroclubs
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
const SK = 'https://www.skaping.com/', skaping = manual('Skaping', SK, 'skaping', r => SK + r);

// SpotAiR : positions et liens sous ODbL. La liste est un relevé fixe tant que nous n'avons pas de clé d'API ; chaque image est testée à chaque collecte.
export const paris = (d = new Date()) => Date.parse(d.toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(' ', 'T') + 'Z');
export function pathAge(url, now = paris()) { // minutes, d'après .../2026/12/29/large/13-10.jpg ou .../2026-12-29/21-40-00/... (heure de Paris)
  const m = url?.match(/\/(\d{4})\/(\d\d)\/(\d\d)\/(?:.*\/)?(\d\d)-(\d\d)\.\w+$/) ?? url?.match(/\/(\d{4})-(\d\d)-(\d\d)\/(\d\d)-(\d\d)-\d\d\//); return m ? (now - Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5])) / 60000 : null;
}
const DATED = /\/\/(api\.skaping|backend\.roundshot)\.com\//, STREAM = /^(application\/(vnd\.apple\.mpegurl|x-mpegurl)|multipart\/x-mixed-replace)/i;
async function fresh(c, maxH = 48, min = 5000, retry = 1) { // une image de nuit, presque noire, peut peser moins de 2 Ko
  const h = { 'user-agent': 'cam-map-builder/1.0' }, signal = AbortSignal.timeout(15000);
  try {
    if (DATED.test(c.test)) { // la redirection porte la date de l'image
      const r = await fetch(c.test, { headers: h, signal, redirect: 'manual' }), a = pathAge(r.headers.get('location')); r.body?.cancel();
      return a === null ? 'sans date' : a < 1440 ? 'ok' : 'image ancienne';
    }
    if (c.test?.includes('//ipcamlive.com/')) { const r = await fetch(c.test, { headers: h, signal, redirect: 'manual' }); r.body?.cancel(); return r.status === 302 ? 'ok' : 'direct arrêté'; }
    const r = await fetch(c.test ?? c.url, { headers: h, signal }), type = r.headers.get('content-type') ?? '';
    if (!r.ok) { r.body?.cancel(); return 'erreur ' + r.status; }
    if (STREAM.test(type)) { r.body?.cancel(); return 'ok'; } // vidéo en direct
    if (!/^(image|video)\//.test(type)) { r.body?.cancel(); return "pas une image"; }
    const at = Date.parse(r.headers.get('last-modified') ?? ''); if (Date.now() - at > maxH * 3600e3) { r.body?.cancel(); return 'image ancienne'; }
    if (type.startsWith('video/')) { r.body?.cancel(); return 'ok'; }
    return (await r.arrayBuffer()).byteLength < min ? 'image vide' : 'ok';
  } catch (e) { if (retry) return fresh(c, maxH, min, 0); if (c.net) console.log('  sans réponse :', c.name, e.cause?.code ?? e.cause?.message ?? e.name); return 'pas de réponse'; }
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
export function pageAge(html, now = Date.now()) { // minutes, d'après l'image de la webcam elle-même
  // Les pages Viewsurf montrent aussi les webcams voisines (<figure>, ou la liste du lecteur) : leurs dates ne comptent pas.
  const own = html.match(/property="og:image" content="[^"]*media_\d{10}[^"]*"/)?.[0] ?? html.replace(/<figure[^>]*>/g, '');
  const all = re => [...own.matchAll(re)], local = (...d) => Date.UTC(d[0], d[1] - 1, ...d.slice(2)) - (paris(new Date(now)) - now);
  const at = Math.max(
    ...all(/(?:media_|type=vod[^"]*?tsp=)(\d{10})(?!\d)/g).map(m => m[1] * 1000),
    ...all(/(20\d\d)(\d\d)(\d\d)T(\d\d)(\d\d)\d\dZ\.jpg/g).map(m => Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5])),
    ...all(/\bP(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\d+\.jpg/g).map(m => local(2000 + +m[1], m[2], m[3], m[4], m[5])),
    ...all(/_(20\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\d\d\.jpg/g).map(m => local(m[1], m[2], m[3], m[4], m[5])));
  return Number.isFinite(at) ? (now - at) / 60000 : null;
}
async function freshPage(c, retry = 1) {
  try {
    const r = await fetch(c.url, { headers: { 'user-agent': 'cam-map-builder/1.0' }, signal: AbortSignal.timeout(45000) }); if (!r.ok) { r.body?.cancel(); return 'erreur ' + r.status; }
    const html = await r.text(), live = html.match(/https:\/\/(platforms\d+\.joada\.net)\/embeded\/embeded\.html\?uuid=([\w-]+)&(?:amp;)?type=live/);
    if (live) { const s = await fresh({ test: `https://${live[1]}/contents/encodings/live/${live[2]}/poster.jpg` }, 24, 1000); return s === 'ok' || s === 'image ancienne' ? s : `direct, ${s}`; } // la page ne date pas le direct, son aperçu si
    const a = pageAge(html); return a === null ? 'sans date' : a < -60 ? 'date incohérente' : a < 1440 ? 'ok' : 'image ancienne';
  } catch (e) { if (retry) return freshPage(c, 0); console.log('  sans réponse :', c.name, e.cause?.code ?? e.name); return 'pas de réponse'; }
}
const network = (key, name, url, licence) => ({ name, url, licence, async get() {
  const todo = JSON.parse(fs.readFileSync(new URL('../data-src/reseaux.json', import.meta.url))).webcams.filter(w => w.net === key), keep = [], stats = {};
  await Promise.all(Array.from({ length: key === 'meteocentre' ? 1 : 6 }, async () => { for (let c; (c = todo.shift());) {
    if (key === 'meteocentre') await new Promise(k => setTimeout(k, 6000)); // petit site associatif : une page toutes les 6 s
    const s = await (c.page ? freshPage(c) : fresh(c, 24, c.min ?? 1000)); stats[s] = (stats[s] ?? 0) + 1;
    if (s !== 'ok') console.log(`  ${c.stamped && s === 'pas de réponse' ? 'gardée, non contrôlée' : 'écartée'} (${s}) :`, c.name);
    const { net: _, test, page, min, stamped, ...x } = c;
    if (s === 'ok') keep.push({ direct: false, ...x, kind: 'link' });
    else if (stamped && s === 'pas de réponse') keep.push({ direct: false, ...x, kind: 'link', note: "Non contrôlée aujourd'hui : regarde l'heure inscrite sur l'image" }); // le site ne répond pas à notre robot, mais l'image porte sa date
  } }));
  console.log(key + ', tests :', JSON.stringify(stats)); return keep.sort((a, b) => String(a.id).localeCompare(String(b.id)));
} });
sources.visionenv = network('visionenv', 'Vision-Environnement', 'https://www.vision-environnement.com/', 'lien vers le lecteur, reproduction sur accord écrit');
sources.viewsurf = network('viewsurf', 'Viewsurf', 'https://viewsurf.com/', 'lien vers la page, reproduction sur accord');
sources.meteocentre = network('meteocentre', 'Météo Centre - Val de Loire', 'https://www.meteo-centre.fr/', 'lien vers la page de la webcam');
sources.webcamhd = network('webcamhd', 'Webcam-HD', 'https://www.webcam-hd.com/', 'lien vers le lecteur, images à leurs exploitants');
sources.roundshot = network('roundshot', 'Roundshot', 'https://www.roundshot.com/', 'lien vers le panorama, images à leurs exploitants');
sources.drome = network('drome', 'Département de la Drôme', 'https://inforoutes.ladrome.fr/', "lien vers l'image");
sources.alpesmaritimes = network('alpesmaritimes', 'Département des Alpes-Maritimes', 'https://www.inforoutes06.fr/', "lien vers l'image, positions © contributeurs OpenStreetMap (ODbL)");
sources.cita = network('cita', 'Ponts et chaussées du Luxembourg (CITA)', 'https://data.public.lu/en/datasets/cita-cameras-autoroute', "positions CC0, lien vers l'image");
sources.divers = network('divers', 'Villes et clubs', 'https://github.com/arteemiss/cameras-france/blob/main/SOURCES.md', "lien vers l'image de l'exploitant");
// Skaping publie l'index de ses lecteurs avec la date de leur dernière image : on y prend les webcams que SpotAiR n'a pas encore.
export const plain = t => { const s = t.replace(/&#0*(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim().replace(/^webcam(\s+360°)?\s*([-–:]\s*|(?:de la|du|des|de)\s+)?/i, ''); return s.charAt(0).toUpperCase() + s.slice(1); };
export const away = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) * 111.2; // km, courtes distances
sources.skaping = { ...skaping, async get() {
  const base = await skaping.get(), known = [...base, ...JSON.parse(fs.readFileSync(new URL('../data-src/spotair.json', import.meta.url))).webcams.filter(w => w.url.startsWith(SK))], seen = new Set(known.map(w => pageKey(w.url))), more = [];
  try {
    const ua = { 'user-agent': 'cam-map-builder/1.0' }, xml = await (await fetch(SK + 'sitemap.players.xml', { headers: ua, signal: AbortSignal.timeout(30000) })).text();
    const todo = [...xml.matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)/g)].map(m => ({ url: m[1], at: Date.parse(m[2]) })).filter(p => Date.now() - p.at < 864e5 && !/[/-](internal|interne|test|demo|light|tv|archives|evenement|en|nl)(\/|$)/i.test(p.url) && !seen.has(pageKey(p.url)) && seen.add(pageKey(p.url)));
    await Promise.all(Array.from({ length: 4 }, async () => { for (let p; (p = todo.shift());) try {
      const h = await (await fetch(p.url, { headers: ua, signal: AbortSignal.timeout(20000) })).text(), g = k => parseFloat(h.match(new RegExp(`place:location:${k}"\\s+content="([-\\d.]+)"`))?.[1]), w = { lat: g('latitude'), lon: g('longitude') };
      if (!(w.lat > 41 && w.lat < 51.5 && w.lon > -5.5 && w.lon < 10)) continue;
      if (!(await j(`https://data.geopf.fr/geocodage/reverse?lat=${w.lat}&lon=${w.lon}&index=parcel&limit=1`)).features.length) continue; // hors de France
      if ([...known, ...more].some(k => away(k, w) < .06)) continue; // autre vue d'une webcam déjà listée
      more.push({ id: pageKey(p.url).replace('skaping.com/', ''), name: plain(h.match(/<title>([^<]*)/)?.[1] ?? ''), ...w, kind: 'link', url: p.url });
    } catch (e) { console.warn('  skaping, ignorée :', p.url, e.message); } }));
  } catch (e) { console.warn('skaping, index illisible :', e.message); }
  console.log('skaping, trouvées dans son index :', more.length, more.map(w => w.name).sort().join(' | ')); return [...base, ...more];
} };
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
