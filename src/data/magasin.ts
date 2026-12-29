import { signal } from '@preact/signals';
import * as db from './base';
import { REGLAGES_PAR_DEFAUT, type BilanImport, type Reglages } from './base';
import { MODELES_DE_DEPART, historiqueDeDemonstration } from './demarrage';
import { fiche, type LigneModele, type Mesure, type Modele, type SeanceEnCours, type SeanceFaite } from './modele';
import { passages, progresser, type Proposition } from './coach';
import type { Serie } from './metriques';
import { prechargerIllustrations } from './precache';
import { fusionner, lireMaJournee, type Reception } from './sante';
import { tonnageExerciceFait } from './selection';
import { suiviDeDemonstration } from './demo-suivi';
import { HABITUDES_DE_DEPART, cleJour, type Analyse, type EntreeJournal, type Jour, type Profil, type Repas } from './suivi';

/**
 * Le magasin : l'état de l'application, et le seul endroit qui écrit dans la
 * base. Les écrans lisent des signaux et appellent des actions ; aucun d'eux
 * ne connaît Dexie.
 */

export const modeles = signal<Modele[]>([]);
export const historique = signal<SeanceFaite[]>([]);
export const mesures = signal<Mesure[]>([]);
export const enCours = signal<SeanceEnCours | null>(null);
export const reglages = signal<Reglages>(REGLAGES_PAR_DEFAUT);
export const jours = signal<Jour[]>([]);
export const repas = signal<Repas[]>([]);
export const journal = signal<EntreeJournal[]>([]);
export const profil = signal<Profil | null>(null);
export const analyses = signal<Analyse[]>([]);
export const habitudes = signal<string[]>(HABITUDES_DE_DEPART);
export const pret = signal(false);

async function relireModeles() {
  const tous = await db.lireModeles();
  modeles.value = tous.sort((a, b) => (a.ordre ?? 0) - (b.ordre ?? 0));
}

async function relireHistorique() {
  historique.value = await db.lireHistorique();
}

async function relireMesures() {
  mesures.value = await db.lireMesures();
}

async function relireSuivi() {
  [jours.value, repas.value, journal.value, profil.value, analyses.value, habitudes.value] = await Promise.all([
    db.lireJours(),
    db.lireRepas(),
    db.lireJournal(),
    db.lireProfil(),
    db.lireAnalyses(),
    db.lireHabitudes(),
  ]);
}

/** Au démarrage : on charge tout, et on sème les trois modèles au premier lancement. */
export async function demarrer(): Promise<void> {
  if (await db.baseVierge()) {
    for (const m of MODELES_DE_DEPART) await db.ecrireModele(m);
  }

  await Promise.all([relireModeles(), relireHistorique(), relireMesures(), relireSuivi()]);
  reglages.value = await db.lireReglages();
  enCours.value = await db.lireEnCours();
  pret.value = true;

  // Sans attendre : l'app doit s'afficher, pas patienter sur une permission.
  void db.demanderPersistance();

  // Les favorites sont ce qu'on lancera en salle, souvent sans réseau.
  prechargerIllustrations(
    modeles.value.filter((m) => m.favorite).flatMap((m) => m.lignes.map((l) => l.slug)),
  );
}

// --- Modèles -----------------------------------------------------------------

export async function enregistrerModele(m: Modele): Promise<void> {
  const existe = modeles.value.some((x) => x.id === m.id);
  await db.ecrireModele({ ...m, ordre: m.ordre ?? (existe ? 0 : modeles.value.length) });
  await relireModeles();
  prechargerIllustrations(m.lignes.map((l) => l.slug));
}

export async function supprimerModele(id: string): Promise<void> {
  await db.effacerModele(id);
  await relireModeles();
}

export async function basculerFavorite(id: string): Promise<void> {
  const m = modeles.value.find((x) => x.id === id);
  if (!m) return;
  await db.ecrireModele({ ...m, favorite: !m.favorite });
  await relireModeles();
}

// --- Séance en cours ---------------------------------------------------------

/** Déplie une proposition du coach en séance saisissable, avec ses références de tonnage. */
export function preparer(p: Proposition): SeanceEnCours {
  prechargerIllustrations(p.lignes.map((l) => l.slug));

  // La référence d'un exercice est sa dernière exécution, quelle que soit la séance.
  const referenceExercice: Record<string, number> = {};
  const chargeAvant: Record<string, number> = {};
  for (const l of p.lignes) {
    const dernier = passages(historique.value, l.slug).at(-1);
    if (!dernier) continue;
    referenceExercice[l.slug] = tonnageExerciceFait({ slug: l.slug, series: dernier.series });
    chargeAvant[l.slug] = Math.max(...dernier.series.map((s) => s.charge));
  }

  return {
    modeleId: p.modele.id,
    nom: p.modele.nom,
    debut: Date.now(),
    exercices: p.lignes.map((l) => ({ slug: l.slug, series: seriesVides(l.series, l.vise, l.charge) })),
    referenceExercice,
    // Une version courte ou légère ne se compare pas à une séance complète.
    referenceSeance: p.version === 'prevue' ? p.reference : 0,
    version: p.version === 'prevue' ? undefined : p.version,
    reposParExercice: Object.fromEntries(p.lignes.map((l) => [l.slug, l.reposSec])),
    raisons: Object.fromEntries(p.lignes.map((l) => [l.slug, l.raison])),
    chargeAvant,
  };
}

/** Préremplies à la cible : un geste suffit quand la série se passe comme prévu. */
export const seriesVides = (combien: number, reps: number, charge: number): Serie[] =>
  Array.from({ length: combien }, () => ({ reps, charge, echauffement: false, faite: false }));

/** Un exercice jamais réglé : une fourchette qui a du sens pour ce qu'on y compte. */
export function ligneNeuve(slug: string): LigneModele {
  const f = fiche(slug);
  if (f.type === 'distance_duree') return { slug, series: 1, reps: [600, 1200], charge: 0, reposSec: 60 };
  if (f.type === 'duree') return { slug, series: 3, reps: [30, 60], charge: 0, reposSec: 60 };
  return { slug, series: 3, reps: [8, 12], charge: 0, reposSec: 120 };
}

/** Une séance sans modèle : on choisit les exercices en route. */
export const seanceLibre = (): SeanceEnCours => ({
  modeleId: null, nom: 'Séance libre', debut: Date.now(), exercices: [], referenceExercice: {}, referenceSeance: 0, reposParExercice: {}, raisons: {}, chargeAvant: {},
});

/** Ajoute un exercice à la séance en cours, à la charge que le coach propose. */
export function ajouterExercice(s: SeanceEnCours, slug: string, place = s.exercices.length): SeanceEnCours {
  // Si l'exercice est dans une de tes séances, on garde sa fourchette et son repos.
  const connue = modeles.value.flatMap((m) => m.lignes).find((x) => x.slug === slug);
  const l = progresser(connue ?? ligneNeuve(slug), historique.value);
  const dernier = passages(historique.value, slug).at(-1);
  const exercices = [...s.exercices];
  exercices.splice(place, 0, { slug, series: seriesVides(l.series, l.vise, l.charge) });
  return {
    ...s,
    exercices,
    referenceExercice: { ...s.referenceExercice, ...(dernier ? { [slug]: tonnageExerciceFait({ slug, series: dernier.series }) } : {}) },
    reposParExercice: { ...s.reposParExercice, [slug]: s.reposParExercice[slug] ?? l.reposSec },
    raisons: { ...s.raisons, [slug]: l.raison },
    chargeAvant: { ...s.chargeAvant, ...(l.avant !== null ? { [slug]: l.avant } : {}) },
  };
}

/**
 * Chaque frappe du pavé passe par ici. L'écriture est différée : on ne touche
 * la base qu'une fois la rafale de taps finie, mais assez tôt pour qu'une
 * fermeture de l'app ne perde rien.
 */
let differe: ReturnType<typeof setTimeout> | undefined;

const validees = (s: SeanceEnCours | null) => s?.exercices.reduce((n, e) => n + e.series.filter((x) => x.faite).length, 0) ?? 0;

export function majEnCours(s: SeanceEnCours | null): void {
  const avant = validees(enCours.value);
  enCours.value = s;
  clearTimeout(differe);
  // Une série validée n'attend pas : c'est la seule chose qu'on ne retapera pas.
  if (validees(s) !== avant) return void db.ecrireEnCours(s);
  differe = setTimeout(() => void db.ecrireEnCours(s), 400);
}

/** Écrit tout de suite, sans attendre le délai. */
export async function viderLeDiffere(): Promise<void> {
  clearTimeout(differe);
  await db.ecrireEnCours(enCours.value);
}

export async function abandonner(): Promise<void> {
  clearTimeout(differe);
  enCours.value = null;
  await db.ecrireEnCours(null);
}

/** Clôt la séance en cours et la range dans l'historique. */
export async function terminer(note?: string): Promise<SeanceFaite | null> {
  const s = enCours.value;
  if (!s) return null;

  // Reprise le lendemain d'un oubli : la séance s'est arrêtée à sa dernière série.
  const oubliee = s.derniereSerie && Date.now() - s.derniereSerie > 45 * 60_000;
  const fin = oubliee ? s.derniereSerie! : Date.now();

  const faite: SeanceFaite = {
    id: `s${s.debut}`,
    modeleId: s.modeleId,
    nom: s.nom,
    date: fin,
    dureeSec: Math.round((fin - s.debut) / 1000),
    note: note?.trim() || undefined,
    ...(s.version ? { version: s.version } : {}),
    // Les séries jamais validées ne sont pas des séries faites.
    exercices: s.exercices
      .map((e) => ({ ...e, series: e.series.filter((x) => x.faite) }))
      .filter((e) => e.series.length > 0),
  };

  clearTimeout(differe);
  await db.ecrireSeance(faite);
  await db.ecrireEnCours(null);
  enCours.value = null;
  await relireHistorique();
  return faite;
}

export async function supprimerSeance(id: string): Promise<void> {
  await db.effacerSeance(id);
  await relireHistorique();
}

// --- Le corps ----------------------------------------------------------------

export async function enregistrerMesure(m: Mesure): Promise<void> {
  await db.ecrireMesure(m);
  await relireMesures();
}

export async function supprimerMesure(id: string): Promise<void> {
  await db.effacerMesure(id);
  await relireMesures();
}

// --- Suivi de tous les jours --------------------------------------------------

/** Lit le texte du raccourci, le fusionne avec l'existant, et rend le compte rendu à afficher. */
export async function recevoirMaJournee(texte: string): Promise<Reception> {
  const recu = lireMaJournee(texte);
  if (recu.jours.length) {
    const deja = new Map(jours.value.map((j) => [j.id, j]));
    // Une nuit notée à la main faute de montre laisse la place à la vraie mesure : on le dit.
    recu.remplacees = recu.jours.flatMap((j) => { const a = deja.get(j.id); return a?.aLaMain && !a.corrigee && a.sommeil !== undefined && j.segments ? [{ id: j.id, avant: a.sommeil }] : []; });
    await db.ecrireJours(recu.jours.map((j) => fusionner(deja.get(j.id), j)));
    jours.value = await db.lireJours();
  }
  // Une pesée par jour suffit, et une pesée saisie à la main n'est jamais remplacée.
  const parJour = new Map(recu.poids.map((p) => [cleJour(p.date), p]));
  for (const [cle, p] of parJour) {
    const existe = mesures.value.some((m) => m.poids !== undefined && cleJour(m.date) === cle);
    if (!existe) await db.ecrireMesure({ id: `montre-${cle}`, date: p.date, poids: Math.round(p.valeur * 10) / 10 });
  }
  if (parJour.size) await relireMesures();
  return recu;
}

/** Remet une journée exactement comme elle était, phases de la montre comprises. */
export async function remettreJour(j: Jour): Promise<void> {
  await db.ecrireJours([j]);
  jours.value = await db.lireJours();
}

/** La nuit saisie à la main, quand la montre n'a rien envoyé. */
export async function noterSommeil(id: string, minutes: number | null): Promise<void> {
  const ancien = jours.value.find((j) => j.id === id);
  const j: Jour = { ...(ancien ?? { id }), id, recuLe: Date.now() };
  if (minutes === null) {
    delete j.sommeil;
    delete j.aLaMain;
    delete j.corrigee;
    delete j.mesure;
  } else {
    j.sommeil = minutes;
    j.aLaMain = true;
    if (ancien?.segments && ancien.sommeil !== undefined) {
      j.corrigee = true;
      j.mesure = { sommeil: ancien.sommeil, segments: ancien.segments };
    }
    delete j.segments;
  }
  await db.ecrireJours([j]);
  jours.value = await db.lireJours();
}

/** Revient à la nuit vue par la montre, phases comprises. */
export async function reprendreMesure(id: string): Promise<void> {
  const j = jours.value.find((x) => x.id === id);
  if (!j?.mesure) return;
  const { mesure, ...reste } = j;
  delete reste.aLaMain;
  delete reste.corrigee;
  await remettreJour({ ...reste, ...mesure });
}

/** Le signal d'abord : deux ajouts coup sur coup partent chacun de la valeur à jour. */
export async function enregistrerRepas(r: Repas): Promise<void> {
  repas.value = [...repas.value.filter((x) => x.id !== r.id), r].sort((a, b) => a.date - b.date);
  await db.ecrireRepas(r);
}

export async function supprimerRepas(id: string): Promise<void> {
  repas.value = repas.value.filter((x) => x.id !== id);
  await db.effacerRepas(id);
}

export const journalDu = (id: string): EntreeJournal => journal.value.find((e) => e.id === id) ?? { id };

/** Les touches rapides s'enchaînent : chacune part de la valeur affichée, pas de celle de la base. */
export async function majJournal(id: string, modif: Partial<EntreeJournal>): Promise<void> {
  const e = { ...journalDu(id), ...modif, id };
  journal.value = [...journal.value.filter((x) => x.id !== id), e].sort((a, b) => a.id.localeCompare(b.id));
  await db.ecrireJournal(e);
}

export async function enregistrerProfil(p: Profil): Promise<void> {
  profil.value = p;
  await db.ecrireProfil(p);
}

export async function majAnalyses(a: Analyse[]): Promise<void> {
  analyses.value = [...a].sort((x, y) => y.date - x.date);
  await db.ecrireAnalyses(analyses.value);
}

export async function majHabitudes(h: string[]): Promise<void> {
  habitudes.value = h;
  await db.ecrireHabitudes(h);
}

/** Range une séance saisie d'un bloc après coup, ou une séance corrigée. */
export async function enregistrerSeance(s: SeanceFaite): Promise<void> {
  await db.ecrireSeance(s);
  await relireHistorique();
}

// --- Réglages ----------------------------------------------------------------

export async function majReglages(modif: Partial<Reglages>): Promise<void> {
  const suivant = { ...reglages.value, ...modif };
  reglages.value = suivant;
  await db.ecrireReglages(suivant);
}

// --- Jeu de démonstration et remise à zéro -----------------------------------

/** Les données d'essai ne se versent que dans un carnet vide : elles écriraient sur de vraies nuits. */
export const carnetVide = () => !historique.value.length && !jours.value.length && !repas.value.length && !journal.value.length;

/** Remplit un trimestre de séances et un mois de suivi, pour essayer les écrans avec du contenu. */
export async function chargerDemonstration(): Promise<void> {
  if (!carnetVide()) return;
  // Le programme de départ, jamais commencé, ferait doublon avec les séances d'essai.
  if (!historique.value.length) for (const m of modeles.value) if (m.id.startsWith('prog-')) await db.effacerModele(m.id);
  for (const m of MODELES_DE_DEPART) await db.ecrireModele(m);
  for (const s of historiqueDeDemonstration()) await db.ecrireSeance(s);
  const demo = suiviDeDemonstration(Date.now());
  await db.ecrireJours(demo.jours);
  for (const r of demo.repas) await db.ecrireRepas(r);
  for (const e of demo.journal) await db.ecrireJournal(e);
  for (const m of demo.mesures) await db.ecrireMesure(m);
  await db.ecrireProfil({ ...demo.profil, ...profil.value });
  await Promise.all([relireModeles(), relireHistorique(), relireMesures(), relireSuivi()]);
}

export async function remiseAZero(): Promise<void> {
  await db.toutEffacer();
  for (const m of MODELES_DE_DEPART) await db.ecrireModele(m);
  enCours.value = null;
  reglages.value = REGLAGES_PAR_DEFAUT;
  await Promise.all([relireModeles(), relireHistorique(), relireMesures(), relireSuivi()]);
}

// --- Sauvegarde ---------------------------------------------------------------

export async function exporter(): Promise<Blob> {
  const donnees = await db.exporter();
  await majReglages({ dernierExport: donnees.exporteLe });
  return new Blob([JSON.stringify(donnees, null, 1)], { type: 'application/json' });
}

export async function importer(
  texte: string,
): Promise<BilanImport> {
  let brut: unknown;
  try {
    brut = JSON.parse(texte);
  } catch {
    throw new Error("Ce fichier n'est pas une sauvegarde de Salle.");
  }

  const bilan = await db.importer(brut);
  await Promise.all([relireModeles(), relireHistorique(), relireMesures(), relireSuivi()]);
  reglages.value = await db.lireReglages();
  // Le fichier qu'on vient de lire est lui-même une sauvegarde de tout ce qui est là.
  const quand = (brut as { exporteLe?: unknown }).exporteLe;
  if (typeof quand === 'number' && quand <= Date.now()) await majReglages({ dernierExport: Math.max(quand, reglages.value.dernierExport ?? 0) });
  return bilan;
}

/** Un export vaut la peine d'être rappelé une fois par mois. */
export function exportDepasse(): boolean {
  const dernier = reglages.value.dernierExport;
  if (historique.value.length === 0) return false;
  return dernier === null || Date.now() - dernier > 30 * 86_400_000;
}
