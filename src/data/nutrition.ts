import { borner, minuteDuJour, type Portion, type Profil, type Repas } from './suivi';

/**
 * Calories et macros.
 *
 * Dépense au repos : Mifflin-St Jeor, juste à 10 % près pour environ quatre
 * adultes sur cinq. Le reste vient de la montre quand elle l'a mesuré, sinon
 * d'un coefficient d'activité ordinaire. Protéines : 1,6 g/kg, le point où les
 * essais ne voient plus de gain de muscle (Morton 2018) ; 2 g/kg en perte.
 */

export interface Besoins {
  kcal: number;
  p: number;
  g: number;
  l: number;
  repos: number;
  depense: number;
  /** D'où vient la dépense, en une phrase affichable. */
  origine: string;
  ajustement: number;
}

const AJUSTEMENT = { muscle: 0.08, perte: -0.15, forme: 0 } as const;

export function depenseRepos(profil: Profil, poids: number, annee: number): number | null {
  if (!profil.taille || !profil.anneeNaissance || !profil.sexe) return null;
  return Math.round(10 * poids + 6.25 * profil.taille - 5 * (annee - profil.anneeNaissance) + (profil.sexe === 'h' ? 5 : -161));
}

/** Jours complets de montre avant de quitter la formule : trop peu, et une journée calme ferait chuter la cible. */
export const JOURS_MONTRE = 5;

/** `mesuree` : dépense totale moyenne vue par la montre sur les jours complets récents. */
export function besoins(profil: Profil, poids: number | undefined, annee: number, mesuree?: { kcal: number; jours: number }): Besoins | null {
  if (!poids) return null;
  const repos = depenseRepos(profil, poids, annee);
  if (repos === null) return null;

  const parMontre = mesuree && mesuree.jours >= JOURS_MONTRE && mesuree.kcal > repos ? mesuree : null;
  const facteur = 1.4 + 0.05 * borner(profil.joursParSemaine, 0, 6);
  const depense = Math.round(parMontre ? parMontre.kcal : repos * facteur);
  const ajustement = AJUSTEMENT[profil.objectif];
  const kcal = Math.max(repos, Math.round((depense * (1 + ajustement)) / 10) * 10);

  const p = Math.round(poids * (profil.objectif === 'perte' ? 2 : 1.6));
  const l = Math.round(Math.max(0.8 * poids, (kcal * 0.25) / 9));
  const g = Math.max(0, Math.round((kcal - p * 4 - l * 9) / 4));
  return {
    kcal, p, g, l, repos, depense, ajustement,
    origine: parMontre
      ? `Moyenne mesurée par ta montre sur ${parMontre.jours} jours`
      : `Repos ${repos} kcal × ${facteur.toFixed(2).replace('.', ',')} pour ${profil.joursParSemaine} séance${profil.joursParSemaine > 1 ? 's' : ''} par semaine`,
  };
}

export interface Totaux { kcal: number; p: number; g: number; l: number; marge: number; incomplet: boolean }

export function totaux(portions: readonly Portion[]): Totaux {
  const t = { kcal: 0, p: 0, g: 0, l: 0, incomplet: false };
  for (const x of portions) {
    t.kcal += x.kcal;
    t.p += x.p ?? 0;
    t.g += x.g ?? 0;
    t.l += x.l ?? 0;
    if (x.p === undefined || x.g === undefined || x.l === undefined) t.incomplet = true;
  }
  return { ...t, kcal: Math.round(t.kcal), marge: Math.round(margeDe(portions)) };
}

/** Une portion pesée est juste à 10 % près, un chiffre tapé de tête à 20 %. */
const margeDe = (portions: readonly Portion[]) =>
  Math.sqrt(portions.reduce((s, x) => s + (x.kcal * (x.source === 'main' ? 0.2 : 0.1)) ** 2, 0));

export const MOMENTS = ['Petit-déjeuner', 'Déjeuner', 'Collation', 'Dîner'];

/** Dans l'ordre de la journée, pas dans celui où on les a notés. */
export const duJour = (repas: readonly Repas[], jour: string): Repas[] =>
  repas.filter((r) => r.jour === jour).sort((a, b) => MOMENTS.indexOf(a.nom) - MOMENTS.indexOf(b.nom) || a.date - b.date);

// --- Repas habituels -------------------------------------------------------------

export interface Habituel { cle: string; nom: string; portions: Portion[]; fois: number; minute: number }

const signature = (r: Repas) => r.portions.map((x) => x.nom).sort().join('|').toLowerCase();

/** Les repas déjà pris, les plus probables d'abord : fréquence, puis heure proche. */
export function habituels(repas: readonly Repas[], maintenant: number, combien = 6): Habituel[] {
  const par = new Map<string, Repas[]>();
  for (const r of repas) if (r.portions.length) (par.get(signature(r)) ?? par.set(signature(r), []).get(signature(r))!).push(r);
  const m = minuteDuJour(maintenant);
  return [...par]
    .map(([cle, l]) => {
      const dernier = l.reduce((a, b) => (b.date > a.date ? b : a));
      const minute = Math.round(l.reduce((t, r) => t + minuteDuJour(r.date), 0) / l.length);
      return { cle, nom: dernier.nom, portions: dernier.portions, fois: l.length, minute };
    })
    .sort((a, b) => note(b, m) - note(a, m))
    .slice(0, combien);
}
/** Une demi-heure d'écart pèse autant qu'une fois de plus : à midi, le déjeuner passe devant la collation. */
const note = (h: Habituel, m: number) => Math.min(h.fois, 8) - Math.min(16, Math.abs(h.minute - m) / 30);

// --- Recherche --------------------------------------------------------------------

/** [code, nom, kcal, protéines, glucides, lipides, fibres] pour 100 g. */
export type LigneAliment = [number, string, number, number | null, number | null, number | null, number | null];
export interface Aliment { ligne: LigneAliment; cherche: string }

const simple = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/œ/g, 'oe').replace(/Œ/g, 'oe').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const indexer = (lignes: readonly LigneAliment[]): Aliment[] => lignes.map((ligne) => ({ ligne, cherche: simple(ligne[1]) }));

const VIDES = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'a', 'au', 'aux', 'd', 'l', 'et', 'en']);

/**
 * Le mot seul, tel qu'on le dit à table, et la ligne de Ciqual qu'il désigne le plus
 * souvent. « Skyr » n'y est pas : la ligne la plus proche est donnée sous son vrai nom.
 */
export const EVIDENTS: Record<string, string[]> = {
  skyr: ['Spécialité laitière riche en protéines, nature', 'Fromage blanc, nature, 0% MG'],
  banane: ['Banane, chair sans peau, crue'], pomme: ['Pomme, chair et peau, crue'], avocat: ['Avocat, chair sans peau, sans noyau, cru'],
  pate: ['Pâtes sèches, standard, cuites, sans sel ajouté', 'Pâtes sèches, au blé complet, cuites, sans sel ajouté'],
  riz: ['Riz blanc, cuit, sans sel ajouté', 'Riz basmati, cuit, sans sel ajouté'],
  cafe: ['Café, non instantané, sans sucres ajoutés, prêt à boire', 'Café expresso, non instantané, sans sucres ajoutés, prêt à boire'],
  poulet: ['Poulet, filet sans peau grillé/poêlé', 'Poulet, filet sans peau cru'], dinde: ['Dinde, escalope rôtie/cuite au four'],
  steak: ['Boeuf, steak haché 5% MG cuit', 'Boeuf, steak haché 15% MG cuit'], boeuf: ['Boeuf, steak haché 5% MG cuit', 'Boeuf, faux-filet rôti/cuit au four'],
  thon: ['Thon, au naturel, appertisé, égoutté'], saumon: ['Saumon, cuit, sans précision (aliment moyen)'],
  oeuf: ['Oeuf dur', 'Oeuf au plat, sans matière grasse', 'Oeuf brouillé, avec matière grasse'],
  lait: ['Lait demi-écrémé (aliment moyen)'], yaourt: ['Yaourt ou lait fermenté, nature', 'Yaourt à la grecque nature'], pain: ['Pain (aliment moyen)'],
  'pomme terre': ['Pomme de terre, cuite (aliment moyen)'], brocoli: ['Brocoli, cuit (aliment moyen)'], jambon: ['Jambon cuit, supérieur, découenné dégraissé'],
  coca: ['Cola, sucré', 'Cola, sans sucres ajoutés, avec édulcorants'], 'coca zero': ['Cola, sans sucres ajoutés, avec édulcorants'], nutella: ['Pâte à tartiner chocolat et noisette'], beurre: ['Beurre à 80% MG minimum, doux', 'Beurre à 80% MG, demi-sel'],
  avoine: ['Flocons d\'avoine'], tomate: ['Tomate sans précision, crue (aliment moyen)'], amande: ['Amande, avec peau, sans sel ajouté'],
};

/** Ce qui se compte à la pièce : personne ne pèse un œuf. Poids moyens de la partie mangée. */
const PIECES: [RegExp, string, string, number][] = [
  [/^oeuf (dur|poche|cru|au plat|a la coque|brouille)/, 'œuf', 'œufs', 50], [/^banane chair sans peau crue/, 'banane', 'bananes', 120], [/^pomme (chair|[a-z]+ chair)/, 'pomme', 'pommes', 150],
  [/^(orange|poire) chair/, 'fruit', 'fruits', 150], [/^kiwi chair/, 'kiwi', 'kiwis', 75], [/^clementine/, 'clémentine', 'clémentines', 60], [/^(yaourt|fromage blanc|specialite laitiere)/, 'pot', 'pots', 125],
  [/^pain (aliment moyen|au levain|complet|de mie|blanc)/, 'tranche', 'tranches', 30], [/^avocat chair/, 'avocat', 'avocats', 140],
];
export function pieces(nom: string): { nom: string; g: number }[] {
  const p = PIECES.find(([re]) => re.test(simple(nom)));
  return p ? [1, 2, 3].map((n) => ({ nom: `${n} ${n > 1 ? p[2] : p[1]}`, g: n * p[3] })) : [];
}

/** Tous les mots tapés sont dans le nom : pour retrouver ce qu'on a déjà mangé. */
export const ressemble = (nom: string, demande: string): boolean => {
  const parts = simple(nom).split(' ');
  const mots = simple(demande).split(' ').filter((m) => m && !VIDES.has(m)).map(racine);
  return mots.length > 0 && mots.every((m) => parts.some((x) => x.startsWith(m)));
};

/** Pluriel toléré : « oeufs » trouve « Oeuf ». */
const racine = (mot: string) => (mot.length > 3 ? mot.replace(/[sx]$/, '') : mot);

/** Une lettre oubliée, en trop, changée ou inversée avec sa voisine. */
export function uneFaute(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}

export function chercher(aliments: readonly Aliment[], demande: string, combien = 30): LigneAliment[] {
  const exacts = chercherExact(aliments, demande, combien);
  if (exacts.length) return exacts;
  const mots = simple(demande).split(' ').filter((m) => m.length > 1 && !VIDES.has(m));
  // « riz poulet » : deux aliments, pas un. On propose les premiers de chacun.
  if (mots.length > 1) {
    const par = mots.map((m) => chercher(aliments, m, 6));
    return [...new Set(Array.from({ length: 6 }, (_, i) => par.map((l) => l[i])).flat())].filter((x) => x !== undefined).slice(0, combien);
  }
  const mot = racine(mots[0] ?? '');
  if (mot.length < 4) return [];
  // « beure » : le mot de la table le plus courant à une faute près, en gardant la première lettre.
  const proches = new Map<string, number>();
  for (const { cherche } of aliments) for (const [i, x] of cherche.split(' ').entries()) if (x[0] === mot[0] && uneFaute(mot, racine(x))) proches.set(x, (proches.get(x) ?? 0) + (i === 0 ? 5 : 1));
  const mieux = [...proches].sort((a, b) => b[1] - a[1])[0];
  return mieux ? chercherExact(aliments, mieux[0], combien) : [];
}

function chercherExact(aliments: readonly Aliment[], demande: string, combien: number): LigneAliment[] {
  const entiers = simple(demande).split(' ').filter((m) => m && !VIDES.has(m));
  const mots = entiers.map(racine);
  if (mots.join('').length < 2) return [];
  const evidents = EVIDENTS[mots.join(' ')] ?? [];
  const trouves: { ligne: LigneAliment; note: number }[] = [];
  for (const { ligne, cherche } of aliments) {
    const rang = evidents.indexOf(ligne[1]);
    if (rang >= 0) { trouves.push({ ligne, note: 1000 - rang }); continue; }
    const parts = cherche.split(' ');
    let n = 0;
    for (const [k, m] of mots.entries()) {
      // Le mot tel qu'il est tapé d'abord : « pâtes » n'est pas « pâte brisée ».
      const exact = parts.indexOf(entiers[k]);
      const i = exact >= 0 ? exact : parts.findIndex((x) => x.startsWith(m));
      if (i < 0) { n = -1; break; }
      n += (i === 0 ? 40 : 12 - Math.min(10, i)) + (racine(parts[i]) === m ? 20 : 0) + (exact >= 0 ? 10 : 0);
    }
    if (n < 0) continue;
    // Les noms courts sont les aliments simples ; ce que Ciqual moyenne est un bon défaut.
    trouves.push({ ligne, note: n - cherche.length / 4 + (/aliment moyen/.test(cherche) ? 15 : 0) - (/\bcrue?\b/.test(cherche) && /viande|poulet|boeuf|porc|dinde|riz|pate/.test(cherche) ? 6 : 0) - (/\b(poudre|moulu|bebe|1er age|2e age)\b/.test(cherche) ? 40 : 0) });
  }
  return trouves.sort((a, b) => b.note - a.note).slice(0, combien).map((t) => t.ligne);
}

/** Pas dans Ciqual, et pour cause : la recette change d'une marque à l'autre. Le pot, lui, le dit. */
export const surLePot = (demande: string): boolean => /\b(whey|caseine|isolat|gainer|shaker|creatine|proteine en poudre|poudre de proteine|barre proteinee?)/.test(simple(demande));

/** 4 kcal par gramme de protéines : au-delà des calories du plat, un des deux chiffres est faux. L'étiquette arrondit, on laisse 10 %. */
export const proteinesPossibles = (kcal: number, p: number): boolean => p * 4 <= kcal * 1.1 + 4;

export function portionCiqual(a: LigneAliment, grammes: number): Portion {
  const k = grammes / 100;
  const x = (v: number | null) => (v === null ? undefined : Math.round(v * k * 10) / 10);
  return { nom: a[1], grammes, kcal: Math.round(a[2] * k), p: x(a[3]), g: x(a[4]), l: x(a[5]), source: 'ciqual' };
}

export const doser = (p: Portion, grammes: number): Portion => {
  const k = p.grammes > 0 ? grammes / p.grammes : 1;
  const x = (v?: number) => (v === undefined ? undefined : Math.round(v * k * 10) / 10);
  return { ...p, grammes, kcal: Math.round(p.kcal * k), p: x(p.p), g: x(p.g), l: x(p.l) };
};

// --- Code-barres ------------------------------------------------------------------

/** Clé de contrôle des codes EAN-8, UPC-A et EAN-13 : évite d'interroger le réseau pour une faute de frappe. */
export function codeValide(code: string): boolean {
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(code)) return false;
  const c = [...code].map(Number);
  const cle = c.pop()!;
  const s = c.reverse().reduce((t, n, i) => t + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (s % 10)) % 10 === cle;
}

/** Transforme la réponse d'Open Food Facts en portion, ou dit ce qui manque. */
export function portionOff(json: unknown): { portion: Portion; parPortion: number | null } {
  const p = (json as { status?: number; product?: Record<string, unknown> })?.product;
  if (!p) throw new Error('Produit inconnu d’Open Food Facts.');
  const n = (p.nutriments ?? {}) as Record<string, unknown>;
  const lire = (k: string) => { const v = Number(n[k]); return n[k] !== undefined && n[k] !== '' && Number.isFinite(v) && v >= 0 ? v : undefined; };
  const kj = lire('energy-kj_100g') ?? lire('energy_100g');
  const kcal = lire('energy-kcal_100g') ?? (kj !== undefined ? kj / 4.184 : undefined);
  const nom = String(p.product_name_fr || p.product_name || '').trim();
  if (!nom || kcal === undefined || kcal > 950) throw new Error('La fiche de ce produit est incomplète : pas de calories lisibles.');
  const marque = String(p.brands ?? '').split(',')[0].trim();
  const par = Number(p.serving_quantity);
  return {
    portion: { nom: marque && !nom.toLowerCase().includes(marque.toLowerCase()) ? `${nom}, ${marque}` : nom, grammes: 100, kcal: Math.round(kcal), p: lire('proteins_100g'), g: lire('carbohydrates_100g'), l: lire('fat_100g'), source: 'off' },
    parPortion: Number.isFinite(par) && par > 0 && par < 2000 ? Math.round(par) : null,
  };
}

/** Seul le code part sur le réseau. */
export async function lireProduit(code: string): Promise<ReturnType<typeof portionOff>> {
  const champs = 'product_name_fr,product_name,brands,nutriments,serving_quantity';
  let r: Response;
  try {
    r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${champs}`, { signal: AbortSignal.timeout(12_000), referrerPolicy: 'no-referrer', credentials: 'omit' });
  } catch {
    throw new Error('Pas de réponse. Vérifie ta connexion, ou cherche l’aliment par son nom.');
  }
  if (r.status === 404) throw new Error('Produit inconnu d’Open Food Facts.');
  if (!r.ok) throw new Error('Open Food Facts ne répond pas pour le moment.');
  return portionOff(await r.json());
}
