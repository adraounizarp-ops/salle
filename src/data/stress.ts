import { borner, moyenne, type Jour, type Profil } from './suivi';

/**
 * Stress et énergie, estimés avec le pouls.
 *
 * Le pouls assis, comparé au pouls au repos, dit à quel point le corps est
 * sollicité. Au-delà de 40 % de la réserve cardiaque on considère que c'est un
 * effort, et on l'écarte : le sport n'est pas du stress. Un café, un escalier
 * ou un repas lourd font aussi monter la courbe : c'est écrit à l'écran.
 */

const EFFORT = 0.4;

/** Tanaka : 208 − 0,7 × âge. Sans âge, on prend 35 ans. */
export const poulsMax = (profil: Profil, annee: number): number =>
  208 - 0.7 * (profil.anneeNaissance ? borner(annee - profil.anneeNaissance, 10, 100) : 35);

export interface PointStress { minute: number; stress: number }

export function courbeStress(j: Jour | undefined, profil: Profil, repos: number | undefined, annee: number): PointStress[] {
  // L'habitude d'abord : après une mauvaise nuit le pouls au repos monte, et s'en servir cacherait le stress.
  const base = repos ?? j?.poulsRepos;
  if (!j?.pouls || !base) return [];
  const reserve = poulsMax(profil, annee) - base;
  if (reserve < 40) return [];
  const brut = j.pouls
    .map(([minute, bpm]) => ({ minute, r: (bpm - base) / reserve }))
    .filter((x) => x.r <= EFFORT)
    .map((x) => ({ minute: x.minute, stress: borner((x.r / EFFORT) * 100, 0, 100) }));

  // Une demi-heure par point : la montre ne relève pas le pouls à intervalle fixe.
  const par = new Map<number, number[]>();
  for (const x of brut) {
    const m = Math.floor(x.minute / 30) * 30;
    (par.get(m) ?? par.set(m, []).get(m)!).push(x.stress);
  }
  return [...par].map(([minute, v]) => ({ minute, stress: Math.round(moyenne(v)) })).sort((a, b) => a.minute - b.minute);
}

/** Un ou deux relevés ne font pas une journée. */
export const moyenneStress = (points: readonly PointStress[]): number | null => (points.length < 3 ? null : Math.round(moyenne(points.map((p) => p.stress))));

export const motStress = (s: number): string => (s < 40 ? 'calme' : s < 60 ? 'modéré' : 'élevé');

export interface PointEnergie { minute: number; energie: number }

/**
 * L'énergie part de la forme du matin. Chaque demi-heure éveillée coûte 1 point,
 * jusqu'à 2 de plus quand le stress est au maximum ; une séance coûte un
 * demi-point par série dure, un sport un point toutes les dix minutes.
 */
export function courbeEnergie(
  depart: number,
  lever: number,
  maintenant: number,
  stress: readonly PointStress[],
  seances: readonly { minute: number; series: number; minutes?: number }[],
): PointEnergie[] {
  const par = new Map(stress.map((s) => [s.minute, s.stress]));
  const debut = Math.floor(lever / 30) * 30;
  const points: PointEnergie[] = [{ minute: debut, energie: Math.round(depart) }];
  let e = depart;
  for (let m = debut; m + 30 <= maintenant; m += 30) {
    e -= 1 + (2 * (par.get(m) ?? 25)) / 100;
    for (const s of seances) if (s.minute > m && s.minute <= m + 30) e -= s.series * 0.5 + (s.minutes ?? 0) / 10;
    e = Math.max(5, e);
    points.push({ minute: m + 30, energie: Math.round(e) });
  }
  return points;
}
