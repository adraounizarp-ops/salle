/**
 * Les données de tous les jours : profil, montre, repas, journal, analyses.
 * Mêmes règles que `modele.ts` : des objets autonomes, stockés tels quels.
 */

export type Objectif = 'muscle' | 'perte' | 'forme';
export type Materiel = 'salle' | 'halteres' | 'corps';

export interface Profil {
  objectif: Objectif;
  joursParSemaine: number;
  materiel: Materiel;
  /** Sert uniquement à la formule de dépense au repos. */
  sexe?: 'h' | 'f';
  anneeNaissance?: number;
  /** Centimètres. */
  taille?: number;
  /** Minutes de sommeil visées par nuit. */
  besoinSommeil: number;
  /** Heure de lever, en minutes depuis minuit. */
  lever: number;
  faitLe: number;
}

export const PROFIL_PAR_DEFAUT: Profil = {
  objectif: 'muscle',
  joursParSemaine: 3,
  materiel: 'salle',
  besoinSommeil: 480,
  lever: 420,
  faitLe: 0,
};

export type Phase = 'eveil' | 'paradoxal' | 'leger' | 'profond' | 'sommeil';

export interface SegmentSommeil {
  debut: number;
  fin: number;
  phase: Phase;
}

/** Ce qu'on sait d'une journée. L'identifiant est la date locale, AAAA-MM-JJ. */
export interface Jour {
  id: string;
  /** Minutes dormies dans la nuit qui finit ce jour-là. */
  sommeil?: number;
  segments?: SegmentSommeil[];
  /** Variabilité cardiaque de la nuit, en ms, et nombre de relevés. */
  vfc?: number;
  vfcN?: number;
  /** Pouls au repos, bpm. */
  poulsRepos?: number;
  /** Pouls de la journée, par tranches de 5 minutes : [minute, bpm]. */
  pouls?: [number, number][];
  pas?: number;
  actif?: number;
  basal?: number;
  vo2?: number;
  respiration?: number;
  /** La nuit a été saisie à la main, pas mesurée. */
  aLaMain?: boolean;
  /** Saisie par-dessus une nuit de la montre : elle garde la main sur les envois suivants. */
  corrigee?: boolean;
  /** Ce que la montre avait mesuré avant la correction : on peut toujours y revenir. */
  mesure?: { sommeil: number; segments: SegmentSommeil[] };
  recuLe: number;
}

export interface Portion {
  nom: string;
  grammes: number;
  kcal: number;
  /** Protéines, glucides, lipides, en grammes. Absent quand la source ne le dit pas. */
  p?: number;
  g?: number;
  l?: number;
  source: 'ciqual' | 'off' | 'main';
}

export interface Repas {
  id: string;
  /** Jour auquel il compte, AAAA-MM-JJ. */
  jour: string;
  date: number;
  nom: string;
  portions: Portion[];
}

export interface EntreeJournal {
  /** AAAA-MM-JJ. */
  id: string;
  /** Centilitres d'eau bus. */
  eau?: number;
  /** Heures des cafés. */
  cafes?: number[];
  habitudes?: string[];
  /** Vrai dès qu'on a rempli les habitudes : « rien coché » n'est pas « pas répondu ». */
  repondu?: boolean;
}

export interface Analyse {
  id: string;
  date: number;
  nom: string;
  valeur: number;
  unite: string;
  /** Bornes imprimées par le laboratoire. */
  min?: number;
  max?: number;
}

export const HABITUDES_DE_DEPART = [
  'Café l’après-midi',
  'Alcool',
  'Dîner après 21 h',
  'Écran au lit',
  'Sport le soir',
  'Jeu vidéo le soir',
];

// --- Dates -------------------------------------------------------------------

export const MINUTE = 60_000;
export const HEURE = 3_600_000;
export const JOUR = 86_400_000;

/** La date locale, AAAA-MM-JJ. `toISOString` donnerait la date de Londres. */
export function cleJour(d: number | Date): string {
  const x = new Date(d);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
}

/** Midi du jour donné : loin des changements d'heure, donc sûr à additionner. */
export function midi(cle: string): number {
  const [a, m, j] = cle.split('-').map(Number);
  return new Date(a, m - 1, j, 12).getTime();
}

export const decaler = (cle: string, jours: number): string => cleJour(midi(cle) + jours * JOUR);

/** Combien de jours de calendrier séparent deux dates : hier soir est « hier », même à neuf heures d'ici. */
export const joursEntre = (avant: number, apres: number): number => Math.round((midi(cleJour(apres)) - midi(cleJour(avant))) / JOUR);

export const minuteDuJour = (d: number): number => {
  const x = new Date(d);
  return x.getHours() * 60 + x.getMinutes();
};

/** 412 → « 6 h 52 ». Espaces insécables : un « h » ne passe jamais seul à la ligne. */
export function heures(minutes: number): string {
  const t = Math.round(Math.abs(minutes));
  const h = Math.floor(t / 60);
  const m = t % 60;
  if (h === 0) return `${m}\u00a0min`;
  return m === 0 ? `${h}\u00a0h` : `${h}\u00a0h\u00a0${String(m).padStart(2, '0')}`;
}

/** Une heure d'horloge : 1395 → « 23 h 15 ». */
export function horloge(minutes: number): string {
  const t = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const m = t % 60;
  return m === 0 ? `${Math.floor(t / 60)}\u00a0h` : `${Math.floor(t / 60)}\u00a0h\u00a0${String(m).padStart(2, '0')}`;
}

export const mediane = (v: readonly number[]): number => {
  const t = [...v].sort((a, b) => a - b), m = t.length >> 1;
  return t.length % 2 ? t[m] : (t[m - 1] + t[m]) / 2;
};
export const moyenne = (v: readonly number[]): number => v.reduce((a, b) => a + b, 0) / v.length;

export function ecartType(v: readonly number[]): number {
  if (v.length < 2) return 0;
  const m = moyenne(v);
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1));
}

export const borner = (x: number, min: number, max: number): number => Math.min(max, Math.max(min, x));
