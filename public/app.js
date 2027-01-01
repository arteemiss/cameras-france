import { nearest, parseCoords, fmtKm, fmtDM, safeUrl, age } from './core.js?v=dev';
import { icon, hydrateIcons } from './icons.js?v=dev';
const $ = id => document.getElementById(id), L = window.L;
const el = (t, props = {}, ...kids) => { const e = Object.assign(document.createElement(t), props); e.append(...kids.filter(Boolean)); return e; };
const mem = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* navigation privée */ } } };
let cams = [], srcs = {}, place = null, shown = [], run = 0, radius = 10;
hydrateIcons();

/* ---------- Carte ---------- */
const ign = (layer, fmt) => L.tileLayer(`https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&FORMAT=image/${fmt}&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`, { maxZoom: 19, attribution: '© IGN Géoplateforme' });
const map = L.map('map', { preferCanvas: true, zoomControl: false }).setView([46.6, 2.5], 5);
const bases = { plan: ign('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'png'), sat: ign('ORTHOIMAGERY.ORTHOPHOTOS', 'jpeg') };
let base = mem.get('fond') === 'sat' ? 'sat' : 'plan';
bases[base].addTo(map);
const layerLabel = () => { $('layer').innerHTML = `${icon('couches')}<span>${base === 'plan' ? 'Satellite' : 'Plan'}</span>`; $('layer').setAttribute('aria-label', base === 'plan' ? 'Passer en vue satellite' : 'Passer en vue plan'); };
layerLabel();
$('layer').onclick = () => { bases[base].remove(); base = base === 'plan' ? 'sat' : 'plan'; bases[base].addTo(map); mem.set('fond', base); layerLabel(); circle?.setStyle({ color: ring() }); };
$('zin').onclick = () => map.zoomIn(); $('zout').onclick = () => map.zoomOut();
const ring = () => base === 'sat' ? '#efecd9' : '#27607a'; // lisible sur la photo comme sur le plan
const dots = L.layerGroup().addTo(map), pins = L.layerGroup().addTo(map);
let circle, centre, moved = false; // moved : la carte a bougé depuis le dernier lieu choisi, le viseur revient

/* ---------- Place libre de la carte (hors en-tête, fiche et barre) ---------- */
const wide = matchMedia('(min-width: 760px)'), calm = matchMedia('(prefers-reduced-motion: reduce)');
function free() {
  const t = $('top').getBoundingClientRect(), box = [$('sheet'), $('hint')].find(x => !x.hidden) ?? $('dock');
  return wide.matches ? { l: t.right + 10, t: 10, r: innerWidth - 76, b: innerHeight - 24 } : { l: 10, t: t.bottom + 10, r: innerWidth - 10, b: box.getBoundingClientRect().top - 24 };
}
const pad = () => { const f = free(); return { paddingTopLeft: [f.l, f.t], paddingBottomRight: [innerWidth - f.r, innerHeight - f.b], animate: false }; };
const mid = () => { const f = free(); return L.point((f.l + f.r) / 2, (f.t + f.b) / 2); };
const target = () => map.containerPointToLatLng(mid());
function aim() { // viseur au milieu de la place libre : c'est le point que « Caméras ici » utilise
  const c = mid(), css = document.documentElement.style, t = target();
  css.setProperty('--cx', c.x + 'px'); css.setProperty('--cy', c.y + 'px');
  const on = place && !moved, p = on ? place : { lat: t.lat, lon: t.wrap().lng };
  $('crosshair').hidden = !!on;
  $('coordBar').innerHTML = `<b>${on ? 'Lieu' : 'Viseur'}</b><span>${fmtDM(p.lat, p.lon)}</span>`;
}
function layout() {
  const css = document.documentElement.style;
  css.setProperty('--toph', $('top').offsetHeight + 'px'); css.setProperty('--railtop', $('top').offsetHeight + 20 + 'px');
  css.setProperty('--cover', $('dock').offsetHeight + ($('sheet').hidden ? 0 : $('sheet').offsetHeight) + 'px');
  aim();
}
const obs = new ResizeObserver(layout); for (const i of ['top', 'sheet', 'hint', 'map']) obs.observe($(i));
map.on('move', aim); map.on('dragstart zoomstart', () => { moved = true; aim(); });

/* ---------- Messages et fenêtres ---------- */
let toastTimer;
function toast(t) { $('toast').textContent = t; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 5000); }
function head(v, title, sub = '') {
  $('sheet').dataset.v = v; $('sheet').hidden = false; $('hint').hidden = true;
  $('stIcon').innerHTML = v === 'busy' ? '<span class="spinner"></span>' : icon(v === 'ok' ? 'camera' : 'alerte');
  $('status').textContent = title; $('sub').textContent = sub;
}
function fold(c) { $('sheet').classList.toggle('collapsed', c); $('fold').setAttribute('aria-expanded', !c); }
$('sheetHead').onclick = () => fold(!$('sheet').classList.contains('collapsed'));
const openDlg = d => { d.returnValue = ''; d.showModal(); };
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', e => { if (e.target === d) d.close('cancel'); }); // appui à côté : on ferme
$('openSources').onclick = () => openDlg($('sourcesDlg'));
$('openSettings').onclick = () => openDlg($('settingsDlg'));
$('coordBar').onclick = async () => { try { await navigator.clipboard.writeText($('coordBar').querySelector('span').textContent); toast('Coordonnées copiées'); } catch { toast('Copie refusée par le navigateur.'); } };

const night = matchMedia('(prefers-color-scheme: dark)');
function theme() {
  const t = mem.get('theme') || 'jour'; $('themeSel').value = t;
  document.documentElement.dataset.theme = t === 'nuit' || (t === 'appareil' && night.matches) ? 'nuit' : 'jour';
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
}
theme(); night.addEventListener('change', theme);
$('themeSel').onchange = () => { mem.set('theme', $('themeSel').value); theme(); };

/* ---------- Rayon ---------- */
function setRadius(r) { radius = Math.min(50, Math.max(1, Math.round(r) || 10)); $('radiusTag').textContent = `Rayon ${radius} km`; }
function preview(v) { $('radius').value = v; $('rv').textContent = v + ' km'; for (const b of $('quick').children) b.setAttribute('aria-pressed', parseInt(b.textContent) === +v); }
setRadius(radius);
$('openRadius').onclick = $('radiusTag').onclick = () => { preview(radius); openDlg($('radiusDlg')); };
$('radius').oninput = () => preview($('radius').value);
for (const b of $('quick').children) b.onclick = () => preview(parseInt(b.textContent));
$('radiusDlg').addEventListener('close', () => { if ($('radiusDlg').returnValue !== 'ok') return; setRadius(+$('radius').value); if (place) show(place); });

/* ---------- Sources interrogées en direct ---------- */
const windyKey = () => mem.get('windyKey');
async function windy(p, radius, key = windyKey()) {
  if (!key) return [];
  const u = `https://api.windy.com/webcams/api/v3/webcams?nearby=${p.lat},${p.lon},${radius}&limit=50&include=images,location,player,urls&lang=fr`;
  const r = await fetch(u, { headers: { 'x-windy-api-key': key }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error([401, 403].includes(r.status) ? 'clé refusée' : `erreur ${r.status}`);
  return (await r.json()).webcams.filter(w => w.status === 'active' && w.location).map(w => ({ id: 'windy-' + w.webcamId, name: w.title, lat: w.location.latitude, lon: w.location.longitude, kind: 'image', url: w.images?.current?.preview, player: w.player?.live || w.player?.day, direct: true, page: w.urls?.detail, at: w.lastUpdatedOn, source: 'windy' }));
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
/* ---------- Liste ---------- */
/** Ce qu'on peut voir d'une caméra : une image dans l'appli, un lien, ou la raison de son absence. */
function view(c) {
  const url = safeUrl(c.url), page = safeUrl(c.page);
  if (c.source === 'loire' && !url) return { why: 'Aucune info : image indisponible' };
  if (!url || (c.kind === 'image' && url.startsWith('http:') && location.protocol === 'https:')) return { why: "Image visible uniquement sur le site de l'exploitant" };
  if (c.kind === 'link') {
    const what = !c.direct ? 'Lecteur' : /\.(mp4|webm)$/i.test(new URL(url).pathname) ? 'Vidéo' : 'Image';
    const go = el('a', { className: 'go', href: url, target: '_blank', rel: 'noopener noreferrer', innerHTML: `<span>${what}</span>${icon('externe')}` });
    go.setAttribute('aria-label', `${what} de ${c.name}, nouvel onglet`);
    return { go, tip: c.source === 'meteocentre' ? "L'image est un peu plus bas dans la page" : '' };
  }
  const player = safeUrl(c.player);
  const src = c.source === 'windy' ? url : url + (url.includes('?') ? '&' : '?') + '_=' + Math.floor(Date.now() / 60000);
  const box = el('div', { className: 'shot' });
  const i = el('img', { className: 'v', alt: `Vue de la caméra ${c.name}`, loading: 'lazy', onerror() { box.replaceWith(el('p', { className: 'small', textContent: 'Aucune info : image indisponible' })); } });
  i.src = src;
  if (player) {
    const b = el('button', { type: 'button', innerHTML: `${icon('agrandir')}<span>Agrandir</span>` });
    b.onclick = i.onclick = () => box.replaceChildren(el('iframe', { className: 'v', src: player, title: c.name, allow: 'autoplay; fullscreen', allowFullscreen: true }));
    box.append(i, b);
  } else box.append(el('a', { href: page || src, target: '_blank', rel: 'noopener noreferrer' }, i));
  return { box };
}
function row(c, n) {
  const s = srcs[c.source] || { name: c.source }, a = c.at && age(c.at), page = safeUrl(c.page), v = view(c);
  const num = el('button', { type: 'button', className: 'num' }, el('span', { textContent: n })); num.setAttribute('aria-label', `Montrer la caméra ${n} sur la carte`);
  const li = el('li', {}, el('div', { className: 'line' }, num, el('div', { className: 'nm' },
    el('h2', { textContent: c.name }),
    el('p', {}, el('span', { className: 'km', textContent: fmtKm(c.d) }), `${c.approx ? ' (position approximative)' : ''} · ${a ? `mise à jour ${a}` : c.note ?? 'heure non donnée'}`),
    v.why && el('p', { textContent: v.why }), v.tip && el('p', { textContent: v.tip }),
    el('p', {}, s.name + (c.by ? ` (${c.by})` : ''), page && ' · ', page && el('a', { href: page, target: '_blank', rel: 'noopener noreferrer', textContent: 'Ouvrir le site' }))), v.go), v.box);
  li.onclick = e => { if (!e.target.closest('a, .shot')) select(n - 1, true); };
  return li;
}
/** Met en avant une caméra dans la liste et sur la carte. */
function select(k, fromList) {
  [...$('list').children].forEach((x, i) => x.classList.toggle('sel', i === k));
  pins.getLayers().forEach((m, i) => { m.getElement()?.classList.toggle('sel', i === k); m.setZIndexOffset(i === k ? 1000 : 0); });
  if (!fromList) { fold(false); $('list').children[k].scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' }); return; }
  const f = free(), p = map.latLngToContainerPoint(shown[k]);
  if (p.x < f.l + 20 || p.x > f.r - 20 || p.y < f.t + 20 || p.y > f.b - 20) map.panBy(p.subtract(mid()), { animate: !calm.matches });
}
async function show(p, zoom = true) {
  place = p; moved = false; const mine = ++run;
  history.replaceState(null, '', `#${p.lat.toFixed(5)},${p.lon.toFixed(5)},${radius}`);
  circle?.remove(); centre?.remove();
  circle = L.circle(p, { radius: radius * 1000, color: ring(), weight: 2, dashArray: '8 6', fillOpacity: .05, interactive: false }).addTo(map);
  centre = L.circleMarker(p, { radius: 7, color: '#fff', weight: 2, fillColor: '#913324', fillOpacity: 1, interactive: false }).addTo(map);
  head('busy', 'Recherche des caméras…'); $('list').replaceChildren(); pins.clearLayers(); aim();
  const [w] = await Promise.allSettled([windy(p, radius)]);
  if (mine !== run) return;
  const r = nearest(cams.concat(w.value ?? []), p, radius); shown = r.shown;
  await live(shown); if (mine !== run) return;
  const s = r.total > 1 ? 's' : '';
  if (r.total) head('ok', `${r.total} caméra${s}`, `à moins de ${radius} km${r.total > 10 ? ', les 10 plus proches' : ''}`);
  else head('none', 'Aucune info', `Pas de caméra connue à moins de ${radius} km`);
  $('note').textContent = r.total ? "Une image ne montre qu'une partie de la zone, à un instant donné. La reconnaissance visuelle reste obligatoire." : `Cela ne dit rien de l'activité sur place.${r.next ? ` La caméra la plus proche est à ${fmtKm(r.next.d)} : ${r.next.name}.` : ''}`;
  $('warn').hidden = w.status !== 'rejected';
  if (w.status === 'rejected') $('warn').textContent = `Windy n'a pas répondu (${w.reason instanceof TypeError ? 'clé à vérifier dans les réglages' : w.reason.message}) : ses webcams manquent dans la liste.`;
  $('list').replaceChildren(...shown.map((c, i) => row(c, i + 1)));
  fold(false); $('details').scrollTop = 0;
  shown.forEach((c, i) => L.marker(c, { icon: L.divIcon({ className: 'pin', html: String(i + 1), iconSize: [30, 30] }), alt: `Caméra ${i + 1} : ${c.name}` }).on('click', () => select(i)).addTo(pins));
  layout();
  if (zoom) { map.fitBounds(circle.getBounds(), pad()); moved = false; aim(); }
}
const at = ll => ({ lat: ll.lat, lon: ll.wrap().lng });
map.on('click', e => show(at(e.latlng), map.getZoom() < 9)); // de loin, on se rapproche ; sinon la vue ne bouge pas
$('here').onclick = () => show(at(target()), map.getZoom() < 9);
$('gps').onclick = () => { toast('Recherche de votre position…'); navigator.geolocation.getCurrentPosition(g => { $('toast').hidden = true; show({ lat: g.coords.latitude, lon: g.coords.longitude }); }, () => toast('Position indisponible : autorisez la localisation ou cherchez un lieu.'), { timeout: 15000 }); };

/* ---------- Recherche de lieu : propositions pendant la saisie ---------- */
let typing, asked = 0;
async function suggest(q) {
  const mine = ++asked;
  const r = await fetch('https://data.geopf.fr/geocodage/search?limit=5&index=address,poi&q=' + encodeURIComponent(q));
  if (!r.ok) throw 0;
  const f = (await r.json()).features; if (mine !== asked) return null;
  $('hits').replaceChildren(...f.map(x => { const [lon, lat] = x.geometry.coordinates, p = x.properties, one = v => Array.isArray(v) ? v[0] : v;
    const b = el('button', { type: 'button', textContent: p.label || [one(p.toponym) || one(p.name), one(p.city), one(p.postcode)].filter(Boolean).join(', ') });
    b.onclick = () => { asked++; $('hits').hidden = true; $('q').value = b.textContent; show({ lat, lon }); }; return el('li', {}, b); }));
  $('hits').hidden = !f.length; return f.length;
}
$('q').oninput = () => { clearTimeout(typing); asked++; const q = $('q').value.trim(); $('hits').hidden = true; if (q.length >= 4 && !parseCoords(q)) typing = setTimeout(() => suggest(q).catch(() => {}), 350); };
$('search').onsubmit = async e => {
  e.preventDefault(); clearTimeout(typing); const q = $('q').value.trim(), c = parseCoords(q); $('q').blur();
  if (c) { asked++; $('hits').hidden = true; return show(c); } if (q.length < 3) return;
  try { if (await suggest(q) === 0) toast(`Aucun lieu trouvé pour « ${q} »`); } catch { toast('La recherche de lieu ne répond pas. Vous pouvez toucher la carte.'); }
};
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('hits').hidden = true; });

/* ---------- Clé Windy ---------- */
$('wk').value = windyKey();
$('windy').onsubmit = async e => {
  e.preventDefault();
  const key = $('wk').value.trim(), say = t => { $('wmsg').textContent = t; $('wmsg').scrollIntoView({ block: 'nearest' }); }, b = $('windy').querySelector('button');
  if (/[^\x21-\x7e]/.test(key)) return say('✗ Clé non enregistrée : elle contient un espace ou un caractère inattendu. Recopiez-la depuis Windy.');
  $('wk').blur();
  try { key ? localStorage.setItem('windyKey', key) : localStorage.removeItem('windyKey'); } catch { return say("Ce navigateur refuse d'enregistrer la clé (navigation privée ?)."); }
  if (!key) { say('Clé effacée.'); if (place) show(place, false); return; }
  b.disabled = true; say('Clé enregistrée, vérification auprès de Windy…');
  try {
    const n = (await windy(place ?? { lat: 45.7576, lon: 4.8317 }, 50, key)).length;
    $('wk').value = key; say(`✓ La clé marche : ${n === 50 ? 'au moins 50' : n} webcam${n > 1 ? 's' : ''} Windy à moins de 50 km ${place ? 'de votre lieu' : 'de Lyon (essai)'}. ${place ? 'La liste est à jour.' : 'Choisissez maintenant un lieu.'}`);
    if (place) show(place, false);
  } catch (err) {
    // Windy répond aux clés refusées sans en-tête CORS : le navigateur n'y voit qu'un échec réseau (TypeError).
    say(err.message === 'clé refusée' || (err instanceof TypeError && navigator.onLine) ? "✗ Clé enregistrée, mais Windy n'a pas accepté la demande. Le plus probable : la clé. Vérifiez que c'est bien une clé « Webcams » (pas « Map » ni « Point Forecast »). Une clé neuve peut mettre quelques minutes à marcher." : `✗ Clé enregistrée, mais Windy ne répond pas (${err.name === 'TimeoutError' ? 'pas de réponse après 12 s' : err.message}). Réessayez dans un moment.`);
  } finally { b.disabled = false; }
};
try {
  const r = await fetch('data/cameras.json', { cache: 'no-cache' }); if (!r.ok) throw 0;
  const d = await r.json(); cams = d.cameras; srcs = d.sources;
  srcs.windy = { name: 'Webcams fournies par windy.com' };
  $('hintCount').textContent = `${cams.length} caméras publiques en France`;
  $('meta').textContent = `${cams.length} caméras. Liste mise à jour le ${new Date(d.generated).toLocaleDateString('fr-FR')}.`;
  $('sources').append(...Object.entries(srcs).filter(([k]) => k !== 'windy').map(([, s]) => el('li', {}, safeUrl(s.url) ? el('a', { href: safeUrl(s.url), target: '_blank', rel: 'noopener noreferrer', textContent: s.name }) : el('span', { textContent: s.name }), el('b', { textContent: s.count }), el('small', { textContent: s.licence }))));
  cams.forEach(c => L.circleMarker(c, { radius: 4, weight: 1, color: '#fff', fillColor: '#27607a', fillOpacity: .9, interactive: false }).addTo(dots));
} catch { $('panne').textContent = 'La liste des caméras ne se charge pas. Rechargez la page.'; $('panne').hidden = false; }
map.fitBounds([[41.4, -5], [51.1, 9.5]], pad()); // la France entière dans la place libre
const h = location.hash.slice(1).split(',').map(Number);
if (h.length === 3 && h.every(Number.isFinite)) { setRadius(h[2]); show({ lat: h[0], lon: h[1] }); }
