/** Pictogrammes de Prep Poser (traits 24 × 24, couleur du texte), plus ceux propres aux caméras. */
const P = {
  loupe: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
  gps: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  couches: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12.5 9 5 9-5"/><path d="m3 16.5 9 5 9-5"/>',
  cercle: '<circle cx="12" cy="12" r="9" stroke-dasharray="4 2.5"/><path d="M12 12h9"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>',
  reglages: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.8"/><circle cx="8" cy="17" r="2.8"/>',
  externe: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
  bas: '<path d="m5 9 7 7 7-7"/>',
  alerte: '<path d="M12 3 1.8 20.5h20.4z"/><path d="M12 10v5M12 17.6v.2"/>',
  camera: '<path d="M3 7h11.5v10H3z"/><path d="m14.5 11 6.5-3.500v9L14.500 13"/>',
  liste: '<path d="M9 6h11M9 12h11M9 18h11M4.500 6v.01M4.500 12v.01M4.500 18v.01"/>',
  agrandir: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  moins: '<path d="M5 12h14"/>',
};
export const icon = name => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[name]}</svg>`;
/** Remplace les <i data-i="nom"> du HTML par leur pictogramme. */
export function hydrateIcons() { for (const e of document.querySelectorAll('i[data-i]')) e.outerHTML = icon(e.dataset.i); }
