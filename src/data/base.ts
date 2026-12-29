import Dexie, { type EntityTable } from 'dexie';
import type { Mesure, Modele, SeanceEnCours, SeanceFaite } from './modele';
import { HABITUDES_DE_DEPART, type Analyse, type EntreeJournal, type Jour, type Profil, type Repas } from './suivi';

/**
 * La base locale. Tout vit dans l'iPhone : aucun compte, aucun serveur, aucune
 * requête réseau à l'exécution.
 *
 * Les formes stockées sont exactement celles de `modele.ts` — pas de couche de
 * traduction, donc l'export JSON est lisible et réimportable tel quel.
 */

/** Réglages de l'application, une seule ligne. */
export interface Reglages {
  prenom: string;
  /** Poids de la barre olympique, en kg. */
  barre: number;
  /** Disques disponibles dans la salle, du plus lourd au plus léger. */
  disques: number[];
  /** Signal sonore à la fin du repos. */
  sonRepos: boolean;
  /** Horodatage du dernier export, pour le rappel mensuel. */
  dernierExport: number | null;
}

export const REGLAGES_PAR_DEFAUT: Reglages = {
  prenom: '',
  barre: 20,
  disques: [25, 20, 15, 10, 5, 2.5, 1.25],
  sonRepos: true,
  dernierExport: null,
};

/**
 * Le fourre-tout à clé : réglages et séance en cours. Deux objets uniques qui
 * ne méritent pas chacun leur table.
 */
interface Entree {
  cle: string;
  valeur: unknown;
}

const base = new Dexie('salle') as Dexie & {
  modeles: EntityTable<Modele, 'id'>;
  seances: EntityTable<SeanceFaite, 'id'>;
  mesures: EntityTable<Mesure, 'id'>;
  jours: EntityTable<Jour, 'id'>;
  repas: EntityTable<Repas, 'id'>;
  journal: EntityTable<EntreeJournal, 'id'>;
  entrees: EntityTable<Entree, 'cle'>;
};

// `date` et `modeleId` sont indexés : l'historique se trie et se filtre dessus
// à chaque écran.
base.version(1).stores({
  modeles: 'id, nom, favorite',
  seances: 'id, date, modeleId',
  entrees: 'cle',
});

// Les relevés du corps. Une version ajoutée ne touche pas aux tables
// existantes : l'historique déjà saisi traverse la migration intact.
base.version(2).stores({
  mesures: 'id, date',
});

// Le suivi de tous les jours : montre, repas, journal. Toujours en ajout seul,
// pour qu'un retour à la version précédente retrouve ses tables inchangées.
base.version(3).stores({
  jours: 'id',
  repas: 'id, jour, date',
  journal: 'id',
});

export { base };

// --- Accès ---------------------------------------------------------------

export const lireModeles = () => base.modeles.toArray();

/** L'historique, du plus ancien au plus récent : l'ordre que tout attend. */
export const lireHistorique = () => base.seances.orderBy('date').toArray();

export const ecrireModele = (m: Modele) => base.modeles.put(m);
export const effacerModele = (id: string) => base.modeles.delete(id);

export const ecrireSeance = (s: SeanceFaite) => base.seances.put(s);
export const effacerSeance = (id: string) => base.seances.delete(id);

/** Les relevés du plus ancien au plus récent : l'ordre que la courbe attend. */
export const lireMesures = () => base.mesures.orderBy('date').toArray();

export const ecrireMesure = (m: Mesure) => base.mesures.put(m);
export const effacerMesure = (id: string) => base.mesures.delete(id);

async function lireEntree<T>(cle: string, defaut: T): Promise<T> {
  const e = await base.entrees.get(cle);
  return e === undefined ? defaut : (e.valeur as T);
}

const ecrireEntree = (cle: string, valeur: unknown) => base.entrees.put({ cle, valeur });

export const lireReglages = () =>
  lireEntree<Reglages>('reglages', REGLAGES_PAR_DEFAUT).then((r) => ({
    ...REGLAGES_PAR_DEFAUT,
    ...r,
  }));
export const ecrireReglages = (r: Reglages) => ecrireEntree('reglages', r);

export const lireEnCours = () => lireEntree<SeanceEnCours | null>('enCours', null);
export const ecrireEnCours = (s: SeanceEnCours | null) => ecrireEntree('enCours', s);

// --- Suivi de tous les jours -----------------------------------------------

export const lireJours = () => base.jours.orderBy('id').toArray();
export const ecrireJours = (l: Jour[]) => base.jours.bulkPut(l);

export const lireRepas = () => base.repas.orderBy('date').toArray();
export const ecrireRepas = (r: Repas) => base.repas.put(r);
export const effacerRepas = (id: string) => base.repas.delete(id);

export const lireJournal = () => base.journal.orderBy('id').toArray();
export const ecrireJournal = (e: EntreeJournal) => base.journal.put(e);

export const lireProfil = () => lireEntree<Profil | null>('profil', null);
export const ecrireProfil = (p: Profil) => ecrireEntree('profil', p);

export const lireAnalyses = () => lireEntree<Analyse[]>('analyses', []);
export const ecrireAnalyses = (a: Analyse[]) => ecrireEntree('analyses', a);

export const lireHabitudes = () => lireEntree<string[]>('habitudes', HABITUDES_DE_DEPART);
export const ecrireHabitudes = (h: string[]) => ecrireEntree('habitudes', h);

/** Vrai au tout premier lancement : rien n'a encore été écrit. */
export async function baseVierge(): Promise<boolean> {
  return (await base.modeles.count()) === 0 && (await base.seances.count()) === 0;
}

export async function toutEffacer(): Promise<void> {
  await base.transaction('rw', base.tables, async () => {
    for (const t of base.tables) await t.clear();
  });
}

// --- Sauvegarde ----------------------------------------------------------

export interface Sauvegarde {
  format: 'salle';
  /** 1 : sans relevés du corps. 2 : avec. 3 : avec le suivi quotidien. Toutes se relisent. */
  version: 1 | 2 | 3;
  exporteLe: number;
  modeles: Modele[];
  seances: SeanceFaite[];
  mesures?: Mesure[];
  reglages: Reglages;
  jours?: Jour[];
  repas?: Repas[];
  journal?: EntreeJournal[];
  profil?: Profil | null;
  analyses?: Analyse[];
  habitudes?: string[];
}

export interface BilanImport {
  modeles: number;
  seances: number;
  mesures: number;
  jours: number;
  repas: number;
}

export async function exporter(): Promise<Sauvegarde> {
  return {
    format: 'salle',
    version: 3,
    exporteLe: Date.now(),
    modeles: await lireModeles(),
    seances: await lireHistorique(),
    mesures: await lireMesures(),
    reglages: await lireReglages(),
    jours: await lireJours(),
    repas: await lireRepas(),
    journal: await lireJournal(),
    profil: await lireProfil(),
    analyses: await lireAnalyses(),
    habitudes: await lireHabitudes(),
  };
}

/**
 * Remplace tout le contenu par celui de la sauvegarde. On écrase plutôt qu'on
 * fusionne : fusionner deux historiques sans clé stable inventerait des
 * séances en double, ce qui fausserait chaque comparaison de tonnage.
 */
export async function importer(
  brut: unknown,
): Promise<BilanImport> {
  const s = brut as Partial<Sauvegarde>;
  if (!s || s.format !== 'salle' || !Array.isArray(s.modeles) || !Array.isArray(s.seances)) {
    throw new Error("Ce fichier n'est pas une sauvegarde de Salle.");
  }

  // Une sauvegarde de version 1 n'a pas de relevés : son absence n'est pas une
  // erreur, c'est une sauvegarde d'avant.
  const mesures = Array.isArray(s.mesures) ? (s.mesures as Mesure[]) : [];

  // Même logique pour le suivi : une sauvegarde d'avant n'en a pas, et la
  // restaurer remet l'appli dans l'état où elle était, sans suivi. Un objet sans
  // identifiant ferait échouer toute la restauration : on l'écarte.
  const liste = <T extends { id: string }>(v: unknown): T[] =>
    Array.isArray(v) ? (v as T[]).filter((x) => x && typeof x.id === 'string') : [];
  const jours = liste<Jour>(s.jours);
  const repas = liste<Repas>(s.repas).filter((r) => Array.isArray(r.portions));
  const journal = liste<EntreeJournal>(s.journal);

  await base.transaction('rw', base.tables, async () => {
    for (const t of [base.modeles, base.seances, base.mesures, base.jours, base.repas, base.journal]) await t.clear();
    await base.modeles.bulkPut(s.modeles as Modele[]);
    await base.seances.bulkPut(s.seances as SeanceFaite[]);
    await base.mesures.bulkPut(mesures);
    await base.jours.bulkPut(jours);
    await base.repas.bulkPut(repas);
    await base.journal.bulkPut(journal);
    if (s.reglages) await ecrireEntree('reglages', { ...REGLAGES_PAR_DEFAUT, ...s.reglages });
    if (s.profil) await ecrireEntree('profil', s.profil);
    await ecrireEntree('analyses', liste<Analyse>(s.analyses));
    if (Array.isArray(s.habitudes)) await ecrireEntree('habitudes', s.habitudes);
  });

  return { modeles: s.modeles.length, seances: s.seances.length, mesures: mesures.length, jours: jours.length, repas: repas.length };
}

/**
 * Demande à iOS de ne pas purger le stockage. Sans cela, Safari efface les
 * données d'un site non visité pendant sept jours ; une app installée sur
 * l'écran d'accueil en est exemptée, et cet appel renforce la protection.
 */
export async function demanderPersistance(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}
