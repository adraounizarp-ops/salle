import { enregistrerRepas, repas, supprimerRepas } from './magasin';
import { indexer, type Aliment, type LigneAliment } from './nutrition';
import { cleJour, midi, minuteDuJour, type Portion, type Repas } from './suivi';

/** Ce qu'on fait avec les repas : ajouter, corriger, revenir en arrière. */

export const MOMENTS = ['Petit-déjeuner', 'Déjeuner', 'Collation', 'Dîner'];
const HEURES = [8 * 60, 12 * 60 + 30, 16 * 60 + 30, 20 * 60];

export const momentDe = (t: number): string => {
  const m = minuteDuJour(t);
  return m < 240 ? 'Dîner' : m < 630 ? 'Petit-déjeuner' : m < 900 ? 'Déjeuner' : m < 1110 ? 'Collation' : 'Dîner';
};

/**
 * Ajoute au repas du même nom ce jour-là, ou en commence un. Rend de quoi
 * annuler : on remet exactement ce qu'il y avait avant.
 */
export async function ajouter(jour: string, nom: string, portions: Portion[]): Promise<() => void> {
  const avant = repas.value.find((r) => r.jour === jour && r.nom === nom);
  const heure = jour === cleJour(Date.now()) ? Date.now() : midi(jour) + ((HEURES[MOMENTS.indexOf(nom)] ?? 720) - 720) * 60_000;
  const r: Repas = avant ? { ...avant, portions: [...avant.portions, ...portions] } : { id: `r${Date.now()}`, jour, date: heure, nom, portions };
  await enregistrerRepas(r);
  return () => void (avant ? enregistrerRepas(avant) : supprimerRepas(r.id));
}

export async function retirer(r: Repas, i?: number): Promise<() => void> {
  const reste = i === undefined ? [] : r.portions.filter((_, k) => k !== i);
  if (reste.length) await enregistrerRepas({ ...r, portions: reste });
  else await supprimerRepas(r.id);
  return () => void enregistrerRepas(r);
}

let table: Promise<Aliment[]> | null = null;
/** La table Ciqual n'est chargée qu'en ouvrant la recherche. Elle reste ensuite en mémoire. */
export const tableAliments = (): Promise<Aliment[]> => {
  table ??= fetch(`${import.meta.env.BASE_URL}aliments.json`)
    .then((r) => { if (!r.ok) throw new Error('table absente'); return r.json() as Promise<{ aliments: LigneAliment[] }>; })
    .then((j) => indexer(j.aliments))
    .catch((e) => { table = null; throw e; });
  return table;
};
