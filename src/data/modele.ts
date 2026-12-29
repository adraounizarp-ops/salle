import catalogue from '../catalog/exercices.json';
import type { Serie, TypeExercice } from './metriques';

/**
 * Les formes de données de l'app. Elles sont pensées pour passer telles quelles
 * dans IndexedDB au lot suivant : un modèle et une séance faite sont déjà des
 * objets autonomes, identifiés, sérialisables.
 */

export interface FicheExercice {
  slug: string;
  nomFr: string;
  nomEn: string;
  type: TypeExercice;
  leste: boolean;
  materiel: string;
  muscle: string;
  groupe: string;
  secondaires: string[];
  etirement: boolean;
}

/** Les sports qui se notent en minutes. Le catalogue, lui, ne connaît que la salle. */
const SPORTS: FicheExercice[] = [['badminton', 'Badminton', 'Badminton'], ['football', 'Football', 'Football'], ['basketball', 'Basket', 'Basketball'], ['tennis', 'Tennis', 'Tennis'], ['escalade', 'Escalade', 'Climbing']].map(
  ([slug, nomFr, nomEn]) => ({ slug, nomFr, nomEn, type: 'distance_duree', leste: false, materiel: 'Sport', muscle: 'Cardio', groupe: 'jambes', secondaires: [], etirement: false }),
);

/** Les muscles qu'un sport fatigue, et sa dépense en MET : multiples du repos, ordres de grandeur du Compendium. */
const EFFORT_SPORT: Record<string, { muscles: string[]; met: number }> = {
  badminton: { muscles: ['jambes'], met: 5.5 }, running: { muscles: ['jambes'], met: 9 }, cycling: { muscles: ['jambes'], met: 7 }, swimming: { muscles: ['dos', 'epaules'], met: 6 },
  walking: { muscles: [], met: 3.5 }, football: { muscles: ['jambes'], met: 7 }, basketball: { muscles: ['jambes'], met: 6.5 }, tennis: { muscles: ['jambes'], met: 7 },
  escalade: { muscles: ['dos', 'bras'], met: 6 }, rowing: { muscles: ['dos', 'jambes'], met: 6 }, hiking: { muscles: ['jambes'], met: 6 }, 'farmer-carry': { muscles: ['bras'], met: 5 },
};
const effortDe = (slug: string) => EFFORT_SPORT[slug] ?? { muscles: ['jambes'], met: 6 };
export const musclesDuSport = (slug: string): string[] => effortDe(slug).muscles;

/** Les kcal en plus du repos, à la dizaine : le repos est déjà dans le besoin du jour. */
export const kcalDuSport = (slug: string, secondes: number, poids: number): number => Math.round(((effortDe(slug).met - 1) * poids * secondes) / 3600 / 10) * 10;

const PLURIELS: Record<string, string> = { jambes: 'tes jambes', dos: 'ton dos', epaules: 'tes épaules', bras: 'tes bras' };
/** « tes jambes », « ton dos et tes épaules », ou rien pour la marche. */
export const nommerMuscles = (slug: string): string => musclesDuSport(slug).map((m) => PLURIELS[m]).join(' et ');

export const EXERCICES = [...(catalogue.exercices as FicheExercice[]), ...SPORTS];
export const GROUPES = catalogue.groupes as { id: string; nom: string }[];

const PAR_SLUG = new Map(EXERCICES.map((e) => [e.slug, e]));

export function fiche(slug: string): FicheExercice {
  const f = PAR_SLUG.get(slug);
  if (!f) throw new Error(`Exercice inconnu : ${slug}`);
  return f;
}

export const nomGroupe = (id: string) => GROUPES.find((g) => g.id === id)?.nom ?? id;

/** Une ligne de modèle : l'objectif, pas le réalisé. */
export interface LigneModele {
  slug: string;
  series: number;
  reps: [number, number];
  charge: number;
  reposSec: number;
}

export interface Modele {
  id: string;
  nom: string;
  favorite: boolean;
  lignes: LigneModele[];
  /** Rang d'affichage dans la liste des séances. */
  ordre?: number;
}

/** Un exercice tel qu'il a été fait, séries comprises. */
export interface ExerciceFait {
  slug: string;
  series: Serie[];
}

export interface SeanceFaite {
  id: string;
  modeleId: string | null;
  nom: string;
  /** Horodatage de fin. */
  date: number;
  dureeSec: number;
  note?: string;
  /** Séance raccourcie ou allégée exprès : elle ne se compare pas à une séance complète. */
  version?: 'courte' | 'legere';
  exercices: ExerciceFait[];
}

/**
 * Un relevé du corps. Tous les champs sont indépendants et aucun n'est requis :
 * on pèse souvent, on mesure rarement, et un relevé où seul le poids est rempli
 * vaut mieux qu'un relevé qu'on a renoncé à saisir.
 */
export interface Mesure {
  id: string;
  date: number;
  /** Kilogrammes. */
  poids?: number;
  /** Les tours, en centimètres. */
  poitrine?: number;
  epaules?: number;
  /** Bras contracté. */
  bras?: number;
  avantBras?: number;
  /** Tour de taille. */
  taille?: number;
  hanches?: number;
  cuisse?: number;
  mollet?: number;
  cou?: number;
  /** Photo de suivi, déjà réduite, en data URL JPEG. */
  photo?: string;
}

/**
 * Les champs chiffrés d'un relevé, dans l'ordre où l'on se mesure : le poids
 * d'abord, puis du haut vers le bas, et le cou en dernier parce qu'on y pense
 * après. Aucun n'est requis — on remplit ce qu'on a mesuré ce jour-là.
 */
export const CHAMPS_MESURE = [
  { cle: 'poids', nom: 'Poids', unite: 'kg' },
  { cle: 'poitrine', nom: 'Poitrine', unite: 'cm' },
  { cle: 'epaules', nom: 'Épaules', unite: 'cm' },
  { cle: 'bras', nom: 'Bras', unite: 'cm' },
  { cle: 'avantBras', nom: 'Avant-bras', unite: 'cm' },
  { cle: 'taille', nom: 'Taille', unite: 'cm' },
  { cle: 'hanches', nom: 'Hanches', unite: 'cm' },
  { cle: 'cuisse', nom: 'Cuisse', unite: 'cm' },
  { cle: 'mollet', nom: 'Mollet', unite: 'cm' },
  { cle: 'cou', nom: 'Cou', unite: 'cm' },
] as const;

export type CleMesure = (typeof CHAMPS_MESURE)[number]['cle'];

/** Une séance en cours de saisie : un modèle déplié, plus l'heure de départ. */
export interface SeanceEnCours {
  modeleId: string | null;
  nom: string;
  debut: number;
  exercices: ExerciceFait[];
  /** Tonnage de la dernière exécution, par exercice puis pour la séance. */
  referenceExercice: Record<string, number>;
  referenceSeance: number;
  /** Repos voulu, par exercice, repris du modèle. */
  reposParExercice: Record<string, number>;
  version?: 'courte' | 'legere';
  /** Heure de la dernière série validée : une séance oubliée ouverte ne dure pas la nuit. */
  derniereSerie?: number;
  /** Pourquoi cette charge, par exercice. Absent sur une séance entamée avant cette version. */
  raisons?: Record<string, string>;
  /** Charge la plus lourde de la dernière fois, par exercice. */
  chargeAvant?: Record<string, number>;
  /** L'exercice affiché et le repos en cours : l'iPhone peut recharger l'app à tout moment. */
  exo?: number;
  repos?: { fin: number; total: number; prochaine: string; vers: number };
}
