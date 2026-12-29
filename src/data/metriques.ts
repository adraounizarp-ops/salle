/**
 * Les règles de calcul. Une seule définition du tonnage dans toute l'app.
 *
 * Tonnage = Σ(répétitions × charge) sur les séries de travail.
 *   · l'échauffement est enregistré mais exclu ;
 *   · le poids du corps est exclu : sur une traction ou des dips lestés, seul
 *     le lest compte en kilos, les répétitions sont comptées à part ;
 *   · un exercice au poids du corps, en durée ou en distance ne produit pas de
 *     tonnage — il compte en répétitions et en séries dures.
 */

export type TypeExercice = 'charge_reps' | 'poids_corps' | 'assiste' | 'duree' | 'distance_duree';

export interface Serie {
  reps: number;
  /** Kilos saisis. Sur un exercice lesté, c'est le lest seul. */
  charge: number;
  echauffement: boolean;
  rpe?: number;
  faite: boolean;
}

export const produitTonnage = (type: TypeExercice): boolean => type === 'charge_reps';

/** Exercices tenus ou cardio : on compte du temps, pas des répétitions. */
export const enSecondes = (type: TypeExercice): boolean => type === 'duree' || type === 'distance_duree';

/** Ce qu'on compte sur une série, en toutes lettres : « 8 rép. », « 45 s », « 12 min ». */
export const effort = (type: TypeExercice, n: number): string =>
  type === 'distance_duree' ? `${formatCharge(Math.round((n / 60) * 10) / 10)}\u00a0min` : type === 'duree' ? `${n}\u00a0s` : `${n}\u00a0rép.`;

/** Une série telle qu'on la lit partout : « 8 × 62,5 kg », « 12 rép. », « 45 s ». */
export const decrireSerie = (s: Serie, type: TypeExercice): string =>
  type === 'charge_reps' && s.charge > 0 ? `${s.reps} × ${formatCharge(s.charge)}\u00a0kg` : effort(type, s.reps);

/** Le plus petit pas utile sur ce qu'on compte : une répétition, cinq secondes, une minute. */
export const pasEffort = (type: TypeExercice): number => (type === 'distance_duree' ? 60 : type === 'duree' ? 5 : 1);

/** Au-delà, c'est presque toujours un doigt qui a glissé. `repere` : la plus lourde charge connue sur cet exercice. */
export const douteuse = (type: TypeExercice, reps: number, charge: number, repere = 0): boolean =>
  type === 'charge_reps' ? charge > (repere > 0 ? Math.max(repere * 1.5, repere + 15) : 400) || reps > 60 : type === 'duree' ? reps > 1800 : type === 'distance_duree' ? reps > 5 * 3600 : reps > 200;

export function tonnageSerie(s: Serie, type: TypeExercice): number {
  if (!produitTonnage(type) || s.echauffement) return 0;
  return s.reps * s.charge;
}

export function tonnageExercice(series: readonly Serie[], type: TypeExercice, seulementFaites = false): number {
  return series
    .filter((s) => !seulementFaites || s.faite)
    .reduce((total, s) => total + tonnageSerie(s, type), 0);
}

/** Séries dures : séries de travail réalisées, hors échauffement. */
export function seriesDures(series: readonly Serie[]): number {
  return series.filter((s) => s.faite && !s.echauffement).length;
}

/** 1RM estimé, formule d'Epley. Au-delà de ~10 répétitions elle dérive : on s'arrête là. */
export function unRmEpley(charge: number, reps: number): number | null {
  if (charge <= 0 || reps <= 0 || reps > 12) return null;
  return Math.round(charge * (1 + reps / 30) * 10) / 10;
}

// --- Mise en forme -----------------------------------------------------------

/**
 * Séparateur de milliers : espace insécable. L'espace fine (U+202F) serait plus
 * juste typographiquement mais manque au sous-ensemble latin de Geist, où elle
 * disparaît purement et simplement.
 */
export const formatNombre = (n: number): string =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/**
 * Accord au pluriel. « 1 minutes » et « 1 exercices » sont les deux fautes que
 * produit mécaniquement un carnet qui compte, et elles sautent aux yeux sur la
 * toute première séance — celle où il n'y a justement qu'un exercice.
 */
/** Le ressenti d'une série, tel qu'on l'a touché. */
export const nomRessenti = (rpe?: number) => (rpe === undefined ? '' : rpe <= 7.5 ? 'Facile' : rpe < 10 ? 'Juste' : 'À fond');

export const pluriel = (n: number, mot: string, forme = `${mot}s`): string =>
  Math.abs(n) >= 2 ? forme : mot;

export const formatCharge = (n: number): string =>
  (Math.round(n * 100) / 100).toString().replace('.', ',');

export function formatDuree(secondes: number): string {
  const h = Math.floor(secondes / 3600);
  const m = Math.floor((secondes % 3600) / 60);
  const s = Math.floor(secondes % 60);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
