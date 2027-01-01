export function distKm(a, b) {
  const r = Math.PI / 180, dy = (b.lat - a.lat) * r, dx = (b.lon - a.lon) * r;
  const h = Math.sin(dy / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dx / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export function nearest(cams, p, radius, n = 10) {
  const all = cams.map(c => ({ ...c, d: distKm(p, c) })).sort((a, b) => a.d - b.d);
  const inside = all.filter(c => c.d <= radius);
  return { shown: inside.slice(0, n), total: inside.length, next: inside.length ? null : all[0] ?? null };
}
/** Lit « 45.76, 4.83 », « 45,76 4,83 », « N45°45.456' E004°49.902' » ou « 45°45'27"N 4°49'54"E » (mêmes formats que Prep Poser, sauf MGRS). */
export function parseCoords(s) {
  s = s.trim().toUpperCase();
  const ok = (lat, lon) => Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
  let m = s.match(/^([+-]?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*([+-]?\d{1,3}(?:\.\d+)?)$/);
  if (m) return ok(+m[1], +m[2]);
  m = s.match(/^([+-]?\d{1,2},\d+)\s*[; ]\s*([+-]?\d{1,3},\d+)$/);
  if (m) return ok(+m[1].replace(',', '.'), +m[2].replace(',', '.'));
  s = s.replace(/(\d),(\d)/g, '$1.$2').replace(/[°º'’′"”″,;]/g, ' ').replace(/\s+/g, ' ').trim();
  const n = '(\\d+(?:\\.\\d+)?(?: \\d+(?:\\.\\d+)?){0,2})';
  const a = s.match(new RegExp(`^([NS]) ?${n} ?([EWO]) ?${n}$`)), b = s.match(new RegExp(`^${n} ?([NS]) ?${n} ?([EWO])$`));
  const g = a ? a.slice(1) : b && [b[2], b[1], b[4], b[3]];
  if (!g) return null;
  const val = (h, t) => { const [d, mi = 0, sec = 0] = t.split(' ').map(Number); return (d + mi / 60 + sec / 3600) * ('SWO'.includes(h) ? -1 : 1); };
  return ok(val(g[0], g[1]), val(g[2], g[3]));
}
/** Même écriture que Prep Poser : N45°45.456' E004°49.902' */
export function fmtDM(lat, lon) {
  const f = (v, pos, neg, w) => { const t = Math.round(Math.abs(v) * 60000), d = Math.floor(t / 60000); return `${v < 0 ? neg : pos}${String(d).padStart(w, '0')}°${((t - d * 60000) / 1000).toFixed(3).padStart(6, '0')}'`; };
  return `${f(lat, 'N', 'S', 2)} ${f(lon, 'E', 'W', 3)}`;
}
export const fmtKm = d => d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1).replace('.', ',')} km`;
export const safeUrl = u => { try { const x = new URL(u); return ['https:', 'http:'].includes(x.protocol) ? x.href : null; } catch { return null; } };
export function age(iso, now = Date.now()) {
  const m = Math.round((now - Date.parse(iso)) / 60000);
  if (!Number.isFinite(m)) return null;
  if (m < 1) return "à l'instant"; if (m < 60) return `il y a ${m} min`;
  return m < 2880 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} jours`;
}
