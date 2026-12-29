import { seriesDures } from './metriques';
import { fiche, musclesDuSport, nomGroupe, type SeanceFaite } from './modele';
import { HEURE, borner, decaler, ecartType, heures, mediane, midi, minuteDuJour, moyenne, type Jour, type Profil } from './suivi';

/**
 * La forme du jour, sur 100.
 *
 *   Sommeil  40   la nuit comparée au besoin
 *   VFC      30   la variabilité cardiaque comparée à ton habitude
 *   Pouls    15   le pouls au repos comparé à ton habitude
 *   Muscles  15   ce qu'il reste des séances des 72 dernières heures
 *
 * C'est un repère construit ici, pas une mesure médicale. Chaque part montre
 * son calcul, et une donnée absente ne vaut ni zéro ni « normal » : elle sort
 * du total et élargit la marge.
 */

export type ClePart = 'sommeil' | 'vfc' | 'pouls' | 'muscles';

export interface Part {
  cle: ClePart;
  nom: string;
  points: number;
  sur: number;
  detail: string;
  /** Incertitude de la part, en points, et d'où elle vient. */
  doute: number;
  origine: string;
}

export interface Forme {
  score: number;
  marge: number;
  parts: Part[];
  manques: { nom: string; message: string }[];
}

/** Nuits nécessaires avant de parler d'habitude. */
export const NUITS_REPERE = 5;
const SUR: Record<ClePart, number> = { sommeil: 40, vfc: 30, pouls: 15, muscles: 15 };

// --- Muscles -------------------------------------------------------------------

export const GROUPES_SUIVIS = ['pectoraux', 'dos', 'jambes', 'epaules', 'bras'] as const;

/** Repos complet en 72 h ; douze séries dures toutes fraîches vident un groupe. */
export function recuperation(historique: readonly SeanceFaite[], maintenant: number): Map<string, { part: number; date: number | null }> {
  const charge = new Map<string, { charge: number; date: number | null }>(GROUPES_SUIVIS.map((g) => [g, { charge: 0, date: null }]));
  for (const s of historique) {
    const h = (maintenant - s.date) / HEURE;
    if (h < 0 || h >= 72) continue;
    for (const e of s.exercices) {
      // Une heure de sport fatigue ses muscles comme six séries : une convention, dite à l'écran.
      const sport = fiche(e.slug).type === 'distance_duree';
      const dures = sport ? e.series.reduce((t, x) => t + (x.faite ? x.reps / 600 : 0), 0) : seriesDures(e.series);
      for (const nom of sport ? musclesDuSport(e.slug) : [fiche(e.slug).groupe]) {
        const g = charge.get(nom);
        if (!g) continue;
        g.charge += dures * (1 - h / 72);
        g.date = Math.max(g.date ?? 0, s.date);
      }
    }
  }
  return new Map([...charge].map(([g, c]) => [g, { part: 1 - Math.min(1, c.charge / 12), date: c.date }]));
}

/** Le réveil : celui que la montre a vu, sinon l'heure du profil. En minutes depuis minuit. */
export function minuteDuReveil(j: Jour | undefined, profil: Profil): number {
  const fin = j?.segments?.at(-1)?.fin;
  return fin === undefined ? profil.lever : minuteDuJour(fin);
}
const instantDuReveil = (j: Jour, profil: Profil) => j.segments?.at(-1)?.fin ?? midi(j.id) + (profil.lever - 720) * 60_000;

/** Ce que vaut chaque part, dit en clair : de quoi refaire le calcul à la main. */
export const REGLES: Record<ClePart, string> = {
  sommeil: '0 point à la moitié de ton besoin, 40 quand il est couvert, en ligne droite entre les deux',
  vfc: '20 points à ton habitude, 8 de plus ou de moins par écart type. Une VFC varie en proportion : on compte en pour cent, et l’habitude est une moyenne géométrique',
  pouls: '10 points à ton habitude, 4 de plus ou de moins par écart type',
  muscles: 'la récupération moyenne des 5 groupes, sur 15',
};

// --- Score ---------------------------------------------------------------------

/** Les valeurs des 60 jours d'avant, sans le jour jugé : on ne se compare pas à soi-même. */
function habitude(jours: readonly Jour[], cle: string, lire: (j: Jour) => number | undefined): number[] {
  const debut = decaler(cle, -60);
  return jours.filter((j) => j.id < cle && j.id >= debut).map(lire).filter((v): v is number => v !== undefined);
}

export function forme(
  jours: readonly Jour[],
  historique: readonly SeanceFaite[],
  profil: Profil,
  cle: string,
  maintenant = Infinity,
): Forme | null {
  const j = jours.find((x) => x.id === cle);
  // Sans la nuit, il manque la plus grosse part : un jour sans mesure ne doit pas paraître meilleur que les autres.
  if (!j || j.sommeil === undefined) return null;

  const parts: Part[] = [];
  const manques: Forme['manques'] = [];

  if (j.sommeil !== undefined) {
    const part = j.sommeil / profil.besoinSommeil;
    const minutes = j.aLaMain ? 30 : 20;
    parts.push({
      cle: 'sommeil', nom: 'Sommeil', sur: SUR.sommeil,
      points: SUR.sommeil * borner((part - 0.5) / 0.5, 0, 1),
      detail: `${heures(j.sommeil)} pour un besoin de ${heures(profil.besoinSommeil)}`,
      doute: (SUR.sommeil * minutes) / profil.besoinSommeil / 0.5,
      origine: j.aLaMain ? 'durée saisie à la main, à 30 min près' : 'la montre se trompe d’environ 20 min',
    });
  } else manques.push({ nom: 'Sommeil', message: 'Pas de nuit reçue pour ce jour' });

  const vfcs = habitude(jours, cle, (x) => x.vfc).map(Math.log);
  if (j.vfc === undefined) manques.push({ nom: 'VFC', message: 'Pas de VFC reçue pour ce jour' });
  else if (vfcs.length < NUITS_REPERE) manques.push({ nom: 'VFC', message: attendre(NUITS_REPERE - vfcs.length) });
  else {
    const dispersion = Math.max(0.08, ecartType(vfcs));
    const z = (Math.log(j.vfc) - moyenne(vfcs)) / dispersion;
    parts.push({
      cle: 'vfc', nom: 'VFC', sur: SUR.vfc, points: borner(20 + 8 * z, 0, SUR.vfc),
      detail: `${Math.round(j.vfc)} ms cette nuit, ${Math.round(Math.exp(moyenne(vfcs)))} d’habitude`,
      doute: 8 / Math.sqrt(Math.max(1, j.vfcN ?? 1)),
      origine: `moyenne de ${j.vfcN ?? 1} relevé${(j.vfcN ?? 1) > 1 ? 's' : ''} dans la nuit, écart type habituel ${Math.round(dispersion * 100)} %`,
    });
  }

  const reposes = habitude(jours, cle, (x) => x.poulsRepos);
  if (j.poulsRepos === undefined) manques.push({ nom: 'Pouls au repos', message: 'Pas de pouls au repos reçu pour ce jour' });
  else if (reposes.length < NUITS_REPERE) manques.push({ nom: 'Pouls au repos', message: attendre(NUITS_REPERE - reposes.length) });
  else {
    const dispersion = Math.max(1.5, ecartType(reposes));
    const z = (moyenne(reposes) - j.poulsRepos) / dispersion;
    parts.push({
      cle: 'pouls', nom: 'Pouls au repos', sur: SUR.pouls, points: borner(10 + 4 * z, 0, SUR.pouls),
      detail: `${j.poulsRepos} bpm, ${moyenne(reposes).toFixed(1).replace('.', ',')} d’habitude`,
      doute: 4 / dispersion, origine: `relevé à 1 battement près, écart type habituel ${dispersion.toFixed(1).replace('.', ',')} bpm`,
    });
  }

  // Au réveil, pas maintenant : la séance du jour fatigue la forme de demain, jamais celle de ce matin.
  const recup = recuperation(historique, Math.min(maintenant, instantDuReveil(j, profil)));
  const pire = [...recup].sort((a, b) => a[1].part - b[1].part)[0];
  parts.push({
    cle: 'muscles', nom: 'Muscles', sur: SUR.muscles,
    points: SUR.muscles * moyenne([...recup.values()].map((r) => r.part)),
    detail: pire[1].part > 0.95 ? 'Aucune séance récente à récupérer' : `Moyenne de tes 5 groupes au réveil. Le plus entamé, ${nomGroupe(pire[0]).toLowerCase()}, était récupéré à ${Math.round(pire[1].part * 100)}\u00a0%`,
    doute: 2, origine: 'règle des 72 h, la même pour tous',
  });

  // Arrondi au dixième avant d'additionner : la somme affichée est la somme calculée.
  for (const p of parts) p.points = Math.round(p.points * 10) / 10;
  const total = parts.reduce((t, p) => t + p.sur, 0);
  const points = parts.reduce((t, p) => t + p.points, 0);
  // Ce qui manque pourrait valoir un quart de plus ou de moins de sa part.
  const absent = (100 - total) * 0.25;
  const marge = Math.sqrt(parts.reduce((t, p) => t + p.doute ** 2, 0) * (100 / total) ** 2 + absent ** 2);

  return { score: Math.round((points / total) * 100), marge: Math.max(1, Math.round(marge)), parts, manques };
}

/** Le score et ce qu'il peut valoir : un score ne sort jamais de 0 à 100, sa marge non plus. */
export const intervalle = (f: Pick<Forme, 'score' | 'marge'>) => `entre ${Math.max(0, f.score - f.marge)} et ${Math.min(100, f.score + f.marge)}`;

const attendre = (n: number) => `Encore ${n} nuit${n > 1 ? 's' : ''} pour connaître ton habitude`;

/** Les scores d'une période, jours sans donnée compris (null). */
export function serieForme(jours: readonly Jour[], historique: readonly SeanceFaite[], profil: Profil, fin: string, nombre: number): { id: string; score: number | null }[] {
  return Array.from({ length: nombre }, (_, i) => {
    const id = decaler(fin, i - nombre + 1);
    return { id, score: forme(jours, historique, profil, id)?.score ?? null };
  });
}

/** Ton niveau habituel : la médiane des 14 jours d'avant, à partir de 5 jours connus. Une seule mauvaise nuit ne la déplace pas. */
export function formeHabituelle(serie: readonly { score: number | null }[]): number | null {
  const v = serie.map((s) => s.score).filter((s): s is number => s !== null);
  return v.length < NUITS_REPERE ? null : Math.round(mediane(v));
}

export type Niveau = 'haute' | 'normale' | 'basse';
export const niveau = (score: number): Niveau => (score >= 70 ? 'haute' : score >= 50 ? 'normale' : 'basse');

// --- Sommeil --------------------------------------------------------------------

/** La montre se trompe d'une vingtaine de minutes : en dessous, ce n'est ni un retard ni une avance. */
export const MARGE_NUIT = 20;

/** Ce qui manque sur les 7 dernières nuits connues. Une grosse nuit rembourse. */
export function dette(jours: readonly Jour[], besoin: number, cle: string): { minutes: number; nuits: number } {
  const debut = decaler(cle, -6);
  const nuits = jours.filter((j) => j.id >= debut && j.id <= cle && j.sommeil !== undefined);
  return { minutes: Math.max(0, nuits.reduce((t, j) => t + (Math.abs(besoin - j.sommeil!) < MARGE_NUIT ? 0 : besoin - j.sommeil!), 0)), nuits: nuits.length };
}

/**
 * Se coucher à temps : besoin, plus un quart d'heure pour s'endormir. Dernier
 * café 8 h 45 avant. Le retard de la semaine se rattrape par petits bouts, une
 * demi-heure plus tôt au maximum. Et si tu t'endors bien plus tard que l'idéal,
 * on avance d'une demi-heure à la fois : un conseil intenable ne sert à rien.
 */
export function heureDuCoucher(profil: Profil, retard = 0, habituel?: number): { coucher: number; dernierCafe: number; avance: number; ideal: number; palier: boolean } {
  const tour = (m: number) => ((m % 1440) + 1440) % 1440;
  const avance = retard >= 60 ? borner(Math.floor(retard / 60) * 15, 15, 30) : 0;
  const ideal = tour(profil.lever - profil.besoinSommeil - 15 - avance);
  const plusTard = habituel === undefined ? 0 : tour(habituel - ideal + 720) - 720;
  const palier = plusTard > 45;
  const coucher = palier ? Math.round(tour(habituel! - 30) / 5) * 5 % 1440 : ideal;
  return { avance, ideal, palier, coucher, dernierCafe: tour(coucher - 525) };
}

/** L'heure où tu t'endors d'habitude : la médiane des 14 dernières nuits vues par la montre, à partir de 5 : une seule nuit courte ne la déplace pas. */
export function endormissement(jours: readonly Jour[], cle: string): number | undefined {
  const debut = decaler(cle, -13);
  // Compté depuis midi : 23 h 50 et 0 h 10 se suivent.
  const v = jours.filter((j) => j.id >= debut && j.id <= cle && j.segments?.length).map((j) => (minuteDuJour(j.segments![0].debut) + 720) % 1440);
  return v.length < 5 ? undefined : (mediane(v) + 720) % 1440;
}

