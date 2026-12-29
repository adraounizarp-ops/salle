# Crédits

## Illustrations d'exercices

Les 906 illustrations de `public/ex/` proviennent de
[**workout-guide**](https://github.com/bryllim/workout-guide) de Bryl Lim,
lui-même dérivé du fonds ouvert [**Everkinetic**](https://github.com/everkinetic/data)
créé par Greg Priday.

**Licence : [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)**

Modifications apportées par `scripts/build-catalog.mjs` :

- optimisation SVGO à précision de chemin réduite ;
- remplacement de `fill="#fff"` par `fill="currentColor"`, pour que
  l'illustration prenne la couleur du texte et fonctionne en thème clair comme
  en thème sombre.

La clause *ShareAlike* s'applique : ces images, y compris modifiées, restent
sous CC BY-SA 4.0 et doivent être redistribuées sous la même licence, avec la
présente attribution.

## Aliments

La table `public/aliments.json` est tirée de :

> Anses. 2025. Table de composition nutritionnelle des aliments Ciqual.
> <https://doi.org/10.57745/RDMHWY>, fichier publié sur <https://ciqual.anses.fr>

**Licence : [Licence Ouverte / Etalab](https://www.etalab.gouv.fr/licence-ouverte-open-licence/)**

Modifications apportées par `scripts/build-aliments.mjs` : seuls le nom, l'énergie,
les protéines, les glucides et les lipides pour 100 g sont gardés.

Les produits scannés viennent d'[**Open Food Facts**](https://fr.openfoodfacts.org/),
base de données sous [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
L'application interroge leur service au moment du scan, avec le seul numéro du
code-barres, et n'en redistribue rien.

## Lecture des codes-barres

[**zxing-wasm**](https://github.com/Sec-ant/zxing-wasm) de Ze-Zheng Wu, licence MIT,
qui embarque [**ZXing-C++**](https://github.com/zxing-cpp/zxing-cpp), licence Apache 2.0.

## Polices

- [**Geist**](https://fonts.google.com/specimen/Geist) — Vercel / Basement Studio —
  [SIL Open Font License 1.1](https://openfontlicense.org/)
- [**Geist Mono**](https://fonts.google.com/specimen/Geist+Mono) — Vercel / Basement Studio —
  [SIL Open Font License 1.1](https://openfontlicense.org/)

Les deux sont auto-hébergées dans `src/ui/fonts/` pour que l'application
fonctionne hors-ligne.

## Icônes

Les tracés du jeu d'icônes (`src/ui/Icone.tsx`) sont repris de
[**Lucide**](https://lucide.dev/), sous licence ISC.
