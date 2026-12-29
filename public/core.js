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
export function parseCoords(s) {
  const m = s.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = +m[1], lon = +m[2];
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}
export const fmtKm = d => d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1).replace('.', ',')} km`;
export const safeUrl = u => { try { const x = new URL(u); return ['https:', 'http:'].includes(x.protocol) ? x.href : null; } catch { return null; } };
// Un lien est « direct » s'il mène à l'image ou à la vidéo même, pas à une page où il faut la chercher.
export const isMedia = u => { try { return /\.(jpe?g|png|webp|gif|mp4|webm)$/i.test(new URL(u).pathname); } catch { return false; } };
export function age(iso, now = Date.now()) {
  const m = Math.round((now - Date.parse(iso)) / 60000);
  if (!Number.isFinite(m)) return null;
  if (m < 1) return "à l'instant"; if (m < 60) return `il y a ${m} min`;
  return m < 2880 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} jours`;
}
