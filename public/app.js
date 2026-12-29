import { nearest, parseCoords, fmtKm, safeUrl, isMedia, age } from './core.js?v=dev';
const $ = id => document.getElementById(id), L = window.L;
const el = (t, props = {}, ...kids) => { const e = Object.assign(document.createElement(t), props); e.append(...kids.filter(Boolean)); return e; };
let cams = [], srcs = {}, place = null, shown = [], run = 0;
const ign = (layer, fmt) => L.tileLayer(`https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&FORMAT=image/${fmt}&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`, { maxZoom: 19, attribution: '© IGN Géoplateforme' });
const map = L.map('map', { preferCanvas: true }).setView([46.6, 2.5], 5);
const plan = ign('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'png').addTo(map), ortho = ign('ORTHOIMAGERY.ORTHOPHOTOS', 'jpeg');
const dots = L.layerGroup().addTo(map), pins = L.layerGroup().addTo(map);
let circle, centre;
const windyKey = () => { try { return localStorage.getItem('windyKey') || ''; } catch { return ''; } };

async function windy(p, radius, key = windyKey()) {
  if (!key) return [];
  const u = `https://api.windy.com/webcams/api/v3/webcams?nearby=${p.lat},${p.lon},${radius}&limit=50&include=images,location,player,urls&lang=fr`;
  const r = await fetch(u, { headers: { 'x-windy-api-key': key }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error([401, 403].includes(r.status) ? 'clé refusée' : `erreur ${r.status}`);
  return (await r.json()).webcams.filter(w => w.status === 'active' && w.location).map(w => ({ id: 'windy-' + w.webcamId, name: w.title, lat: w.location.latitude, lon: w.location.longitude, kind: 'image', url: w.images?.current?.preview, player: w.player?.live || w.player?.day, direct: true, page: w.urls?.detail, at: w.lastUpdatedOn, source: 'windy' }));
}
// Webcams signalées dans OpenStreetMap, lues en direct autour du lieu (lien seulement).
async function osm(p, radius) {
  const q = `[out:json][timeout:15];nwr(around:${Math.min(radius, 50) * 1000},${p.lat},${p.lon})[~"^(contact:webcam|webcam)$"~"^https?://"];out center tags 60;`;
  const r = await fetch('https://overpass-api.de/api/interpreter?data=' + encodeURIComponent(q), { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(r.status);
  return (await r.json()).elements.map(e => ({ id: `osm-${e.type}-${e.id}`, name: e.tags.name || 'Webcam', lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, kind: 'link', url: e.tags['contact:webcam'] || e.tags.webcam, direct: isMedia(e.tags['contact:webcam'] || e.tags.webcam), source: 'osm' })).filter(c => c.lat && safeUrl(c.url));
}
const LYON = 'https://data.grandlyon.com/geoserver/metropole-de-lyon/ows?SERVICE=WFS&VERSION=2.0.0&request=GetFeature&typename=metropole-de-lyon:pvo_patrimoine_voirie.pvocameracriter&outputFormat=application/json&SRSNAME=EPSG:4326';
const LOIRE = 'https://data.loire-atlantique.fr/api/explore/v2.1/catalog/datasets/224400028_webcams-du-pont-de-saint-nazaire-et-des-bacs-de-loire-rt/exports/json';
// Complète les caméras affichées avec ce que la source dit en direct (heure, adresse de l'image).
async function live(list) {
  const has = s => list.some(c => c.source === s), get = async u => { const r = await fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); if (!r.ok) throw 0; return r.json(); };
  const jobs = list.filter(c => c.source === 'bisonfute').map(async c => {
    const r = await fetch(c.url, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(8000) }); const m = r.ok && r.headers.get('last-modified'); if (m) c.at = new Date(m).toISOString();
  });
  if (has('lyon')) jobs.push(get(LYON).then(d => d.features.forEach(f => { const c = list.find(x => x.id === 'lyon-' + f.properties.numeromaintenance); if (c) c.at = f.properties.last_update; })));
  if (has('loire')) jobs.push(get(LOIRE).then(d => d.forEach(r => { const c = list.find(x => x.file === r.file?.filename && x.source === 'loire'); if (c) c.url = r.file.url; })));
  await Promise.allSettled(jobs);
}
const none = (msg, btn) => el('div', { className: 'v none' }, el('span', { textContent: msg }), btn);
function view(c) {
  const url = safeUrl(c.url), page = safeUrl(c.page);
  if (c.source === 'loire' && !url) return none('Aucune info : image indisponible');
  if (!url || (c.kind === 'image' && url.startsWith('http:') && location.protocol === 'https:')) return none("Image visible uniquement sur le site de l'exploitant");
  if (c.kind === 'link') return el('a', { className: 'v none', href: url, target: '_blank', rel: 'noopener noreferrer' }, el('span', { textContent: c.direct ? (/\.(mp4|webm)$/i.test(new URL(url).pathname) ? 'Voir la vidéo ↗' : "Voir l'image ↗") : c.viewer ? 'Ouvrir le lecteur de la webcam ↗' : 'Ouvrir la page de la webcam ↗' }), el('small', { textContent: c.direct ? "S'ouvre directement" : c.viewer ? "L'image est en grand sur la page" : "Il faudra peut-être chercher l'image sur la page" }));
  const player = safeUrl(c.player);
  const src = c.source === 'windy' ? url : url + (url.includes('?') ? '&' : '?') + '_=' + Math.floor(Date.now() / 60000);
  const i = el('img', { className: 'v', alt: `Vue de la caméra ${c.name}`, loading: 'lazy', onerror() { this.replaceWith(none('Aucune info : image indisponible')); } });
  i.src = src;
  if (player) {
    const box = el('div', { className: 'zoom' }, i), b = el('button', { type: 'button', textContent: '⤢ Agrandir' });
    b.onclick = i.onclick = () => box.replaceWith(el('iframe', { className: 'v', src: player, title: c.name, allow: 'autoplay; fullscreen', allowFullscreen: true }));
    box.append(b); return box;
  }
  return el('a', { href: page || src, target: '_blank', rel: 'noopener noreferrer' }, i);
}
function card(c, n) {
  const s = srcs[c.source] || { name: c.source }, a = c.at && age(c.at), page = safeUrl(c.page);
  const e = el('article', { id: 'c' + n }, view(c), el('div', { className: 'b' },
    el('h2', { textContent: `${n}. ${c.name}` }),
    el('p', { textContent: `${fmtKm(c.d)}${c.approx ? ', position approximative' : ''}` }),
    el('p', { textContent: a ? `Mise à jour ${a}` : "Heure de l'image non donnée par la source" }),
    el('p', {}, 'Source : ' + s.name + (c.by ? ` (${c.by})` : ''), page && ' · ', page && el('a', { href: page, target: '_blank', rel: 'noopener noreferrer', textContent: 'Ouvrir le site' }))));
  return e;
}
async function show(p, zoom = true) {
  place = p; const mine = ++run, radius = +$('radius').value;
  history.replaceState(null, '', `#${p.lat.toFixed(5)},${p.lon.toFixed(5)},${radius}`);
  circle?.remove(); centre?.remove();
  circle = L.circle(p, { radius: radius * 1000, color: '#0b5f7a', fillOpacity: .06, interactive: false }).addTo(map);
  centre = L.circleMarker(p, { radius: 6, color: '#fff', weight: 2, fillColor: '#c62828', fillOpacity: 1, interactive: false }).addTo(map);
  if (zoom) map.fitBounds(circle.getBounds());
  $('status').textContent = 'Recherche des caméras…'; $('note').hidden = true; $('list').replaceChildren(); pins.clearLayers();
  const [w, o] = await Promise.allSettled([windy(p, radius), osm(p, radius)]);
  if (mine !== run) return;
  const warn = (w.status === 'rejected' ? ` Windy n'a pas répondu (${w.reason instanceof TypeError ? 'clé à vérifier dans les réglages' : w.reason.message}).` : '') + (o.status === 'rejected' ? " OpenStreetMap n'a pas répondu, il peut manquer des webcams." : '');
  const extra = [...(w.value ?? []), ...(o.value ?? [])];
  const only = $('only').checked, r = nearest(cams.concat(extra).filter(c => !only || c.direct || c.viewer || c.kind === 'image'), p, radius); shown = r.shown;
  await live(shown); if (mine !== run) return;
  $('status').textContent = r.total ? `${r.total} caméra${r.total > 1 ? 's' : ''} dans un rayon de ${radius} km${r.total > 10 ? ', voici les 10 plus proches' : ''}` : `Aucune info : pas de caméra connue à moins de ${radius} km`;
  $('note').hidden = false;
  $('note').textContent = (r.total ? "Une image ne montre qu'une partie de la zone, à un instant donné." : `Cela ne dit rien de l'activité sur place.${r.next ? ` La plus proche est à ${fmtKm(r.next.d)} : ${r.next.name}.` : ''}`) + warn;
  $('list').replaceChildren(...shown.map((c, i) => card(c, i + 1)));
  pins.clearLayers();
  shown.forEach((c, i) => L.marker(c, { icon: L.divIcon({ className: 'pin', html: String(i + 1), iconSize: [28, 28] }), alt: `Caméra ${i + 1}` }).on('click', () => {
    document.querySelectorAll('article.sel').forEach(x => x.classList.remove('sel'));
    const a = $('c' + (i + 1)); a.classList.add('sel'); a.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }).addTo(pins));
}
map.on('click', e => show({ lat: e.latlng.lat, lon: e.latlng.wrap().lng }, false));
$('radius').oninput = () => { $('rv').textContent = $('radius').value + ' km'; };
$('radius').onchange = () => place && show(place);
$('only').checked = (() => { try { return localStorage.getItem('only') === '1'; } catch { return false; } })();
$('only').onchange = () => { try { localStorage.setItem('only', $('only').checked ? '1' : '0'); } catch {} if (place) show(place, false); };
$('layer').onclick = () => { const o = map.hasLayer(ortho); (o ? ortho : plan).remove(); (o ? plan : ortho).addTo(map); $('layer').textContent = o ? 'Vue aérienne' : 'Vue plan'; };
$('gps').onclick = () => navigator.geolocation.getCurrentPosition(g => show({ lat: g.coords.latitude, lon: g.coords.longitude }), () => { $('status').textContent = "Position indisponible : autorise la localisation ou cherche un lieu."; });
$('search').onsubmit = async e => {
  e.preventDefault(); const q = $('q').value.trim(), c = parseCoords(q); $('hits').hidden = true; $('q').blur();
  if (c) return show(c); if (q.length < 3) return;
  try {
    const r = await fetch('https://data.geopf.fr/geocodage/search?limit=5&index=address,poi&q=' + encodeURIComponent(q));
    if (!r.ok) throw 0;
    const f = (await r.json()).features;
    if (!f.length) { $('status').textContent = `Aucun lieu trouvé pour « ${q} »`; return; }
    $('hits').replaceChildren(...f.map(x => { const [lon, lat] = x.geometry.coordinates, p = x.properties, one = v => Array.isArray(v) ? v[0] : v;
      const b = el('button', { type: 'button', textContent: p.label || [one(p.toponym) || one(p.name), one(p.city), one(p.postcode)].filter(Boolean).join(', ') });
      b.onclick = () => { $('hits').hidden = true; $('q').value = b.textContent; show({ lat, lon }); }; return el('li', {}, b); }));
    $('hits').hidden = false;
  } catch { $('status').textContent = 'La recherche de lieu ne répond pas. Tu peux toucher la carte.'; }
};
$('wk').value = windyKey();
$('windy').onsubmit = async e => {
  e.preventDefault();
  const key = $('wk').value.trim(), say = t => { $('wmsg').textContent = t; $('wmsg').scrollIntoView({ block: 'center' }); }, b = $('windy').querySelector('button');
  if (/[^\x21-\x7e]/.test(key)) return say('✗ Clé non enregistrée : elle contient un espace ou un caractère inattendu. Recopie-la depuis Windy.');
  $('wk').blur();
  try { key ? localStorage.setItem('windyKey', key) : localStorage.removeItem('windyKey'); } catch { return say("Ce navigateur refuse d'enregistrer la clé (navigation privée ?)."); }
  if (!key) { say('Clé effacée.'); if (place) show(place, false); return; }
  b.disabled = true; say('Clé enregistrée, vérification auprès de Windy…');
  try {
    const n = (await windy(place ?? { lat: 45.7576, lon: 4.8317 }, 50, key)).length;
    $('wk').value = key; say(`✓ La clé marche : ${n === 50 ? 'au moins 50' : n} webcam${n > 1 ? 's' : ''} Windy à moins de 50 km ${place ? 'de ton lieu' : 'de Lyon (essai)'}. ${place ? 'La liste est à jour.' : 'Choisis maintenant un lieu.'}`);
    if (place) show(place, false);
  } catch (err) {
    // Windy répond aux clés refusées sans en-tête CORS : le navigateur n'y voit qu'un échec réseau (TypeError).
    say(err.message === 'clé refusée' || (err instanceof TypeError && navigator.onLine) ? "✗ Clé enregistrée, mais Windy n'a pas accepté la demande. Le plus probable : la clé. Vérifie que c'est bien une clé « Webcams » (pas « Map » ni « Point Forecast »). Une clé neuve peut mettre quelques minutes à marcher." : `✗ Clé enregistrée, mais Windy ne répond pas (${err.name === 'TimeoutError' ? 'pas de réponse après 12 s' : err.message}). Réessaie dans un moment.`);
  } finally { b.disabled = false; }
};
try {
  const r = await fetch('data/cameras.json', { cache: 'no-cache' }); if (!r.ok) throw 0;
  const d = await r.json(); cams = d.cameras; srcs = d.sources;
  srcs.windy = { name: 'Webcams fournies par windy.com' }; srcs.osm = { name: '© les contributeurs d’OpenStreetMap' };
  $('meta').textContent = `${cams.length} caméras. Liste mise à jour le ${new Date(d.generated).toLocaleDateString('fr-FR')}.`;
  $('sources').append(...Object.entries(srcs).filter(([k]) => !['windy', 'osm'].includes(k)).map(([, s]) => el('li', {}, safeUrl(s.url) ? el('a', { href: safeUrl(s.url), target: '_blank', rel: 'noopener noreferrer', textContent: s.name }) : s.name, ` : ${s.count} (${s.licence})`)));
  cams.forEach(c => L.circleMarker(c, { radius: 4, weight: 1, color: '#fff', fillColor: '#0b5f7a', fillOpacity: .9, interactive: false }).addTo(dots));
} catch { $('status').textContent = 'La liste des caméras ne se charge pas. Recharge la page.'; }
const h = location.hash.slice(1).split(',').map(Number);
if (h.length === 3 && h.every(Number.isFinite)) { $('radius').value = h[2]; $('radius').oninput(); show({ lat: h[0], lon: h[1] }); }
