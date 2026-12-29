# Caméras publiques de France

Carte des caméras publiques autour d'un lieu, pour préparer un poser. Prototype : voir [SPEC.md](SPEC.md).

- `public/` : le site, sans étape de construction.
- `node scripts/collect.mjs` : met à jour la liste des caméras (aussi fait chaque jour par GitHub Actions).
- `node --test` : tests.
