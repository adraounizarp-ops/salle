import { EXERCICES, fiche, type LigneModele, type Modele } from './modele';
import type { Materiel, Profil } from './suivi';

/**
 * Un programme de départ selon le nombre de jours et le matériel. Les charges
 * sont à zéro : l'appli ne connaît pas ta force, et la première séance sert à
 * la trouver. Chaque programme atteint les séries que le Coach demande ensuite
 * pour les pectoraux, le dos et les jambes : il ne se reproche pas son plan.
 */

type Trame = [string, number, [number, number], number][];

const T: Record<Materiel, Record<'haut' | 'bas' | 'pousse' | 'tire' | 'completA' | 'completB', Trame>> = {
  salle: {
    completA: [['squat', 3, [5, 8], 180], ['bench-press', 4, [6, 8], 150], ['barbell-row', 3, [6, 10], 150], ['lateral-raise', 3, [12, 15], 75], ['cable-crunch', 3, [10, 15], 60]],
    completB: [['romanian-deadlift', 3, [8, 10], 150], ['incline-dumbbell-press', 3, [8, 12], 120], ['lat-pulldown', 3, [8, 12], 120], ['overhead-press', 3, [6, 10], 120], ['leg-press', 3, [10, 12], 120], ['ez-bar-curl', 3, [8, 12], 75]],
    haut: [['bench-press', 4, [6, 8], 150], ['barbell-row', 4, [6, 10], 150], ['overhead-press', 3, [8, 10], 120], ['lat-pulldown', 3, [8, 12], 120], ['ez-bar-curl', 3, [8, 12], 75], ['rope-tricep-pushdown', 3, [10, 14], 75]],
    bas: [['squat', 4, [5, 8], 180], ['romanian-deadlift', 3, [8, 10], 150], ['leg-press', 3, [10, 12], 120], ['seated-leg-curl', 3, [10, 12], 90], ['standing-calf-raise', 4, [12, 15], 60]],
    pousse: [['bench-press', 4, [6, 8], 150], ['incline-dumbbell-press', 3, [8, 12], 120], ['cable-fly', 3, [10, 15], 90], ['machine-shoulder-press', 3, [8, 12], 120], ['lateral-raise', 3, [12, 15], 75], ['rope-tricep-pushdown', 3, [10, 14], 75]],
    tire: [['barbell-row', 4, [6, 8], 150], ['lat-pulldown', 3, [8, 12], 120], ['seated-row', 3, [8, 12], 120], ['face-pull', 3, [12, 15], 75], ['ez-bar-curl', 3, [8, 12], 90]],
  },
  halteres: {
    completA: [['goblet-squat', 3, [8, 12], 120], ['dumbbell-bench-press', 4, [8, 12], 120], ['dumbbell-bent-over-row', 3, [8, 12], 120], ['lateral-raise', 3, [12, 15], 75], ['bicep-curl', 3, [10, 12], 75]],
    completB: [['dumbbell-romanian-deadlift', 3, [8, 12], 120], ['incline-dumbbell-press', 3, [8, 12], 120], ['seated-dumbbell-press', 3, [8, 12], 120], ['one-arm-dumbbell-row', 3, [8, 12], 90], ['walking-lunge', 3, [10, 12], 90], ['dumbbell-overhead-tricep-extension', 3, [10, 12], 75]],
    haut: [['dumbbell-bench-press', 4, [8, 12], 120], ['dumbbell-bent-over-row', 4, [8, 12], 120], ['seated-dumbbell-press', 3, [8, 12], 120], ['lateral-raise', 3, [12, 15], 75], ['bicep-curl', 3, [10, 12], 75], ['dumbbell-overhead-tricep-extension', 3, [10, 12], 75]],
    bas: [['goblet-squat', 4, [8, 12], 120], ['dumbbell-romanian-deadlift', 4, [8, 12], 120], ['bulgarian-split-squat', 3, [8, 12], 90], ['dumbbell-hip-thrust', 3, [10, 15], 90]],
    pousse: [['dumbbell-bench-press', 4, [8, 12], 120], ['incline-dumbbell-press', 3, [8, 12], 120], ['dumbbell-fly', 3, [10, 15], 90], ['seated-dumbbell-press', 3, [8, 12], 120], ['lateral-raise', 3, [12, 15], 75], ['tricep-kickback', 3, [10, 15], 60]],
    tire: [['dumbbell-bent-over-row', 5, [8, 12], 120], ['one-arm-dumbbell-row', 5, [8, 12], 90], ['rear-delt-fly', 3, [12, 15], 75], ['bicep-curl', 3, [10, 12], 75], ['hammer-curl', 3, [10, 12], 75]],
  },
  corps: {
    completA: [['bodyweight-squat', 4, [12, 20], 75], ['push-up', 4, [8, 15], 90], ['towel-row', 4, [8, 15], 90], ['glute-bridge', 3, [12, 20], 60], ['dead-bug', 3, [8, 12], 45]],
    completB: [['forward-lunge', 4, [10, 15], 75], ['incline-push-up', 3, [10, 20], 90], ['doorway-row', 4, [8, 15], 90], ['pike-push-up', 3, [6, 12], 90], ['chair-dip', 3, [8, 15], 90], ['calf-raise', 3, [15, 20], 45]],
    haut: [['push-up', 4, [8, 15], 90], ['towel-row', 4, [8, 15], 90], ['chair-dip', 3, [8, 15], 90], ['doorway-row', 3, [8, 15], 90], ['dead-bug', 3, [8, 12], 45]],
    bas: [['bodyweight-squat', 4, [12, 20], 75], ['forward-lunge', 4, [10, 15], 75], ['glute-bridge', 4, [12, 20], 60], ['calf-raise', 4, [15, 20], 45]],
    pousse: [['push-up', 4, [8, 15], 90], ['decline-push-up', 3, [6, 12], 90], ['incline-push-up', 3, [10, 20], 75], ['pike-push-up', 3, [6, 12], 90], ['chair-dip', 3, [8, 15], 90]],
    tire: [['towel-row', 5, [8, 15], 90], ['doorway-row', 5, [8, 15], 90], ['dead-bug', 3, [8, 12], 45]],
  },
};

const connus = new Set(EXERCICES.map((e) => e.slug));

export function programme(profil: Profil): Modele[] {
  const t = T[profil.materiel];
  const n = profil.joursParSemaine;
  const choix: [string, Trame][] =
    n <= 2 ? [['Corps entier A', t.completA], ['Corps entier B', t.completB]]
    : n === 3 ? [['Pousser', t.pousse], ['Tirer', t.tire], ['Jambes', t.bas]]
    : [['Haut du corps', t.haut], ['Bas du corps', t.bas], ['Pousser', t.pousse], ['Tirer', t.tire]];
  return choix.map(([nom, trame], i) => ({
    id: `prog-${profil.materiel}-${nom.toLowerCase().replace(/\s+/g, '-')}`,
    nom, favorite: true, ordre: i,
    lignes: trame.filter(([slug]) => connus.has(slug)).map(([slug, series, reps, reposSec]): LigneModele => ({ slug, series, reps, charge: 0, reposSec })),
  }));
}

const GROS = ['Machine', 'Poulie', 'Barre', 'Disque'];
const INTERDITS: Record<Materiel, string[]> = { salle: [], halteres: GROS, corps: [...GROS, 'Haltères', 'Kettlebell', 'Swiss ball'] };

/**
 * Les modèles que le coach peut proposer avec ton matériel. Rien n'est supprimé :
 * une séance à la barre attend dans « Mes séances » que tu retrouves une barre.
 */
export function proposables(modeles: readonly Modele[], profil: Profil): readonly Modele[] {
  const actuels = new Set(programme(profil).map((m) => m.id));
  const faisables = modeles.filter((m) => m.lignes.length > 0 && m.lignes.every((l) => !INTERDITS[profil.materiel].includes(fiche(l.slug).materiel)));
  const enPlace = faisables.some((m) => actuels.has(m.id));
  // Un ancien programme de l'appli s'efface devant l'actuel ; tes propres séances restent toujours.
  const l = faisables.filter((m) => !m.id.startsWith('prog-') || actuels.has(m.id) || (!enPlace && m.id.startsWith(`prog-${profil.materiel}-`)));
  return l.length ? l : modeles;
}

/** Pour les tests : aucun exercice de la trame ne doit manquer au catalogue. */
export const slugsDuProgramme = (): string[] => [...new Set(Object.values(T).flatMap((m) => Object.values(m).flatMap((x) => x.map((l) => l[0]))))];
