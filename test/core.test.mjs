import test from 'node:test'; import assert from 'node:assert/strict';
import { distKm, nearest, parseCoords, safeUrl, age, fmtKm, fmtDM } from '../public/core.js';
const lyon = { lat: 45.7576, lon: 4.8317 };
test('distance Lyon-Paris', () => assert.ok(Math.abs(distKm(lyon, { lat: 48.8566, lon: 2.3522 }) - 392) < 3));
test('10 max, triées, rayon respecté', () => {
  const c = Array.from({ length: 15 }, (_, i) => ({ id: i, lat: lyon.lat + (15 - i) * .005, lon: lyon.lon }));
  const r = nearest(c, lyon, 10); assert.equal(r.shown.length, 10); assert.equal(r.shown[0].id, 14); assert.equal(r.total, 15);
  assert.equal(nearest(c, lyon, 1).total, 1);
  assert.equal(nearest(c, { lat: 43, lon: 0 }, 10).next.id, 14);
});
test('coordonnées', () => { assert.deepEqual(parseCoords('45.76, 4.83'), { lat: 45.76, lon: 4.83 }); assert.equal(parseCoords('Lyon 3'), null); assert.equal(parseCoords('95, 4'), null); });
test('coordonnées aéro, comme Prep Poser', () => {
  assert.equal(fmtDM(45.7576, 4.8317), "N45°45.456' E004°49.902'"); assert.equal(fmtDM(47.9999999, -1.5), "N48°00.000' W001°30.000'");
  for (const t of ["N45°45.456' E004°49.902'", 'N 45 45.456 E 4 49.902', `45°45'27.36"N 4°49'54.12"E`, '45,7576 4,8317']) assert.ok(distKm(parseCoords(t), lyon) < .01, t);
  assert.equal(parseCoords("N48°00.000' O001°30.000'").lon, -1.5);
  for (const t of ['12 rue Nationale', 'Nantes', 'N 95 E 4', '8 rue Est']) assert.equal(parseCoords(t), null, t);
});
test('url et âge', () => { assert.equal(safeUrl('javascript:alert(1)'), null); assert.equal(age('x'), null); assert.equal(age(new Date(0).toISOString(), 5 * 60000), 'il y a 5 min'); assert.equal(fmtKm(.25), '250 m'); });
import { lambert93 } from '../scripts/collect.mjs';
test('Lambert 93', () => { const p = lambert93(652381.02, 6862047.02); assert.ok(distKm(p, { lat: 48.8583, lon: 2.3509 }) < 1.5, JSON.stringify(p)); assert.ok(distKm(lambert93(700000, 6600000), { lat: 46.5, lon: 3 }) < .001); });
test('âge et doublons des pages Skaping', async () => {
  const { pathAge, pageKey } = await import('../scripts/collect.mjs');
  assert.equal(pathAge('https://x.net/a/2026/12/29/large/13-10.jpg', Date.UTC(2026, 11, 29, 13, 40)), 30);
  assert.equal(pathAge('https://x.net/a.jpg'), null);
  assert.equal(pageKey('https://www.skaping.com/orleans/quais-de-loire/video'), pageKey('https://www.skaping.com/Orleans/quais-de-loire/'));
});
test('date lue dans la page du lecteur', async () => {
  const { pageAge } = await import('../scripts/collect.mjs'), now = Date.UTC(2026, 11, 29, 18, 50);
  assert.equal(pageAge('<div data-source="x/media_1798568700_tn.jpg">', 1798569000e3), 5);
  assert.equal(pageAge('/webcam/a/20261229/images/P26122919461910.jpg', now), 4); // 19 h 46 à Paris
  assert.equal(pageAge('rien'), null);
});
test('la date est celle de la webcam, pas de ses voisines', async () => {
  const { pageAge, pathAge } = await import('../scripts/collect.mjs'), now = 1798576800e3; // 29/12/2026 à 21 h 40 à Paris
  const near = '<figure style="background-image: url(https://x/media_1798576200_tn.jpg)">';
  assert.equal(pageAge(`poster: "https://x/media_1698220563.jpg" ${near}`, now) > 1e6, true); // arrêtée depuis 2023, voisine en service
  assert.equal(pageAge(near, now), null);
  assert.equal(pageAge('<meta property="og:image" content="https://x/a/media_1798576500.jpg" /> "https://x/b/media_1798576740.jpg"', now), 5);
  assert.equal(pageAge('<iframe src="https://p/embeded.html?uuid=1&type=vod&tz=Europe/Paris&tsp=1798576200&titletext=">', now), 10);
  assert.equal(pageAge('<iframe src="https://p/embeded.html?uuid=1&type=live&tz=Europe/Paris&tsp=1798576200&titletext=">', now), null);
  assert.equal(pageAge('https://x/les-rousses_omnibus-20261229T203000Z.jpg', now), 10);
  assert.equal(pageAge('WebCamS/snap/RLC-510A_00_20261229213500.jpg', now), 5);
  assert.equal(pathAge('https://x.net/abc/2026-12-29/21-20-00/2026-12-29-21-20-00_thumbnail.jpg', Date.UTC(2026, 11, 29, 21, 40)), 20);
});
test('noms et distances des webcams Skaping', async () => {
  const { plain, away } = await import('../scripts/collect.mjs');
  assert.equal(plain('Webcam - Le Portel - Plage Centre'), 'Le Portel - Plage Centre');
  assert.equal(plain('Webcam 360° du col du Galibier  '), 'Col du Galibier');
  assert.equal(plain('Webcam des Chalets d&#039;Iraty'), "Chalets d'Iraty");
  assert.equal(plain('Evian - Centre Nautique'), 'Evian - Centre Nautique');
  assert.ok(Math.abs(away({ lat: 45, lon: 5 }, { lat: 45.001, lon: 5 }) - .1112) < .001);
});
