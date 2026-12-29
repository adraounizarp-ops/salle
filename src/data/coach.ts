import { recuperation, type Forme } from './forme';
import { effort, formatCharge, pasEffort, seriesDures, unRmEpley, type Serie } from './metriques';
import { fiche, nomGroupe, type LigneModele, type Modele, type SeanceFaite } from './modele';
import { dansLaFenetre, derniereDe, tonnageSeance, volumeParGroupe } from './selection';
import { JOUR, borner, joursEntre, ecartType, moyenne, type EntreeJournal, type Jour } from './suivi';

/**
 * Le coach : des règles fixes, appliquées à ton historique. Pas de hasard, pas
 * de réseau, et chaque conseil porte sa raison.
 */

export type Version = 'prevue' | 'courte' | 'legere';

export interface LigneProposee extends LigneModele {
  /** Charge de la dernière fois, ou null si c'est la première. */
  avant: number | null;
  /** Répétitions préremplies : ce qu'on peut raisonnablement attendre à cette charge. */
  vise: number;
  raison: string;
  sens: 'monte' | 'tient' | 'baisse' | 'neuf';
}

export interface Proposition {
  modele: Modele;
  version: Version;
  lignes: LigneProposee[];
  minutes: number;
  tonnage: number;
  /** Tonnage de la dernière fois que ce modèle a été fait. */
  reference: number;
  raison: string;
}

// --- Progression ------------------------------------------------------------------

/** Le plus petit cran utile selon le matériel. */
export function cran(slug: string): number {
  const f = fiche(slug);
  if (f.type !== 'charge_reps') return 0;
  if (f.materiel === 'Barre') return f.groupe === 'jambes' ? 5 : 2.5;
  if (f.materiel === 'Haltères' || f.materiel === 'Kettlebell') return 2;
  return 2.5;
}

export interface Passage { date: number; series: Serie[] }

/**
 * Toutes les fois où un exercice a été fait, de la plus ancienne à la plus récente.
 * Une séance légère est baissée exprès : la compter ferait passer un jour de
 * récupération pour une perte de niveau.
 */
export const passages = (historique: readonly SeanceFaite[], slug: string): Passage[] =>
  historique
    .filter((s) => s.version !== 'legere')
    .flatMap((s) => s.exercices.filter((e) => e.slug === slug).map((e) => ({ date: s.date, series: e.series.filter((x) => x.faite && !x.echauffement) })))
    .filter((p) => p.series.length > 0)
    .sort((a, b) => a.date - b.date);

const meilleur = (p: Passage) => Math.max(0, ...p.series.map((s) => unRmEpley(s.charge, Math.min(12, s.reps)) ?? 0));

/** Trois passages de suite sans dépasser le meilleur d'avant : ça bloque. */
export function bloque(historique: readonly SeanceFaite[], slug: string): boolean {
  const p = passages(historique, slug).map(meilleur);
  if (p.length < 4 || p[p.length - 1] === 0) return false;
  return Math.max(...p.slice(-3)) <= Math.max(...p.slice(0, -3));
}

/** Combien de passages depuis le dernier vrai progrès. */
export function sansProgres(historique: readonly SeanceFaite[], slug: string): number {
  const p = passages(historique, slug).map(meilleur);
  return p.length - 1 - p.indexOf(Math.max(...p));
}

/** La charge pour repartir : 10 % de moins, et toujours au moins un cran. Null quand il n'y a pas de cran en dessous. */
export function repli(slug: string, charge: number): number | null {
  const pas = cran(slug);
  const moins = Math.min(charge - pas, Math.round((charge * 0.9) / pas) * pas);
  return moins >= pas ? moins : null;
}

/**
 * La charge allégée d'un exercice bloqué, une seule fois : après une baisse, on
 * laisse quatre passages pour remonter avant d'en proposer une autre.
 */
export function allegement(historique: readonly SeanceFaite[], slug: string): number | null {
  if (!bloque(historique, slug)) return null;
  const c = passages(historique, slug).slice(-4).map((p) => Math.max(...p.series.map((s) => s.charge)));
  return c.some((x, i) => i > 0 && x < c[i - 1]) ? null : repli(slug, c[c.length - 1]);
}

/** Le conseil pour débloquer, chiffré : le même que la séance proposée. */
export function debloquer(historique: readonly SeanceFaite[], slug: string, charge: number): string {
  const r = allegement(historique, slug);
  return r === null ? `Garde ${formatCharge(charge)} kg et vise une répétition de plus` : `Une séance à ${formatCharge(r)} kg, puis une répétition de plus à chaque fois`;
}

/**
 * Double progression : on monte d'abord les répétitions jusqu'au haut de la
 * fourchette, puis la charge, et on repart du bas.
 */
export function progresser(l: LigneModele, historique: readonly SeanceFaite[]): LigneProposee {
  const tous = passages(historique, l.slug);
  const p = tous[tous.length - 1];
  const f = fiche(l.slug);
  if (!p) return { ...l, avant: null, vise: l.reps[1], sens: 'neuf', raison: l.charge > 0 ? 'Première fois : charge à ajuster.' : 'Première fois : charge à trouver.' };

  const charge = Math.max(...p.series.map((s) => s.charge));
  const lourdes = p.series.filter((s) => s.charge === charge);
  const reps = Math.min(...lourdes.map((s) => s.reps));
  const [bas, haut] = l.reps;
  const dur = p.series.some((s) => (s.rpe ?? 0) >= 10);
  const pas = cran(l.slug);
  // La cible ne passe jamais sous ce qui a déjà été fait en tout : 12, 12 et 10 donnent 12, pas 11.
  const cible = borner(Math.max(reps + 1, Math.ceil(moyenne(lourdes.map((s) => s.reps)))), bas, haut);
  const base = { ...l, avant: charge, vise: cible };
  const assez = lourdes.length >= Math.min(l.series, 3);

  if (f.type !== 'charge_reps') {
    const plus = Math.max(bas, reps + pasEffort(f.type));
    return { ...base, reps: [Math.min(bas, plus), Math.max(haut, plus)], charge, vise: plus, sens: 'tient', raison: `${effort(f.type, reps)} la dernière fois : vise ${effort(f.type, plus)}.` };
  }
  if (reps >= haut && assez && !dur) {
    // Epley dans l'autre sens : plus lourd, on perd une ou deux répétitions, et c'est normal.
    const unRm = charge * (1 + Math.min(reps, 12) / 30);
    const vise = borner(Math.floor(30 * (unRm / (charge + pas) - 1)), bas, haut);
    return { ...base, charge: charge + pas, vise, sens: 'monte', raison: `${lourdes.length} × ${reps} à ${formatCharge(charge)} kg : tu montes de ${formatCharge(pas)} kg.` };
  }
  const allege = allegement(historique, l.slug);
  if (allege !== null) return { ...base, charge: allege, vise: haut, sens: 'baisse', raison: `${sansProgres(historique, l.slug)} séances sans progrès : une fois plus léger, puis tu remontes.` };
  const avant = tous[tous.length - 2];
  const repsAvant = avant ? Math.min(...avant.series.filter((s) => s.charge === Math.max(...avant.series.map((x) => x.charge))).map((s) => s.reps)) : Infinity;
  if (reps < bas && repsAvant < bas) {
    const moins = repli(l.slug, charge);
    if (moins !== null) return { ...base, charge: moins, sens: 'baisse', raison: `${reps} à ${formatCharge(charge)} kg : ${formatCharge(moins)} kg te gardent entre ${bas} et ${haut}.` };
  }
  if (reps >= haut && dur) return { ...base, charge, sens: 'tient', raison: `${reps} répétitions, mais à la limite : même charge, plus propre.` };
  if (reps >= haut) return { ...base, charge, sens: 'tient', raison: `Réussi sur ${lourdes.length} série${lourdes.length > 1 ? 's' : ''} seulement : confirme sur ${l.series}.` };
  return { ...base, charge, sens: 'tient', raison: `${reps} au plus bas ; à ${haut}, tu montes.` };
}

// --- Choix de la séance -------------------------------------------------------------

/** Installation, séries et repos. Quarante secondes d'effort par série. */
export const dureeEstimee = (lignes: readonly LigneModele[]): number =>
  Math.round(lignes.reduce((t, l) => t + 90 + l.series * 40 + (l.series - 1) * l.reposSec + 30, 0) / 60);

/** La durée de tes trois dernières fois vaut mieux qu'une estimation. Une version plus courte la réduit d'autant. */
function dureeAttendue(modele: Modele, lignes: readonly LigneModele[], historique: readonly SeanceFaite[]): number {
  const vraies = historique.filter((s) => s.modeleId === modele.id && !s.version && s.dureeSec > 900).slice(-3).map((s) => s.dureeSec / 60).sort((a, b) => a - b);
  const estimee = dureeEstimee(lignes);
  if (!vraies.length) return estimee;
  return Math.round((vraies[Math.floor(vraies.length / 2)] * estimee) / Math.max(1, dureeEstimee(modele.lignes)));
}

const tonnagePrevu = (lignes: readonly LigneProposee[]) =>
  lignes.reduce((t, l) => t + (fiche(l.slug).type === 'charge_reps' ? l.series * l.vise * l.charge : 0), 0);

const groupesDe = (m: Modele) => {
  const g = new Map<string, number>();
  for (const l of m.lignes) g.set(fiche(l.slug).groupe, (g.get(fiche(l.slug).groupe) ?? 0) + l.series);
  return g;
};

/** Le modèle dont les muscles sont les plus reposés, à égalité celui qui attend depuis le plus longtemps. */
export function choisirModele(modeles: readonly Modele[], historique: readonly SeanceFaite[], maintenant: number): { modele: Modele; repos: number; jours: number | null } | null {
  const candidats = modeles.filter((m) => m.lignes.length > 0);
  if (!candidats.length) return null;
  const recup = recuperation(historique, maintenant);
  const notes = candidats.map((modele) => {
    const g = [...groupesDe(modele)].filter(([k]) => recup.has(k));
    const total = g.reduce((t, [, n]) => t + n, 0);
    const repos = total ? g.reduce((t, [k, n]) => t + recup.get(k)!.part * n, 0) / total : 1;
    const d = derniereDe(historique, modele.id);
    const jours = d ? joursEntre(d.date, maintenant) : null;
    return { modele, repos, jours, note: repos * 10 + Math.min(jours ?? 10, 10) + (modele.favorite ? 1 : 0) };
  });
  return notes.reduce((a, b) => (b.note > a.note ? b : a));
}

export function proposer(
  modele: Modele, historique: readonly SeanceFaite[], version: Version, forme: Forme | null, maintenant: number, repos?: number,
): Proposition {
  let lignes = modele.lignes.map((l) => progresser(l, historique));
  const fatigue = forme !== null && forme.score + forme.marge < 50;

  if (version === 'courte') {
    // Les exercices qui comptent le plus passent en premier dans un modèle : on garde ceux-là.
    lignes = lignes.slice(0, 3).map((l) => ({ ...l, series: Math.min(l.series, 3), reposSec: Math.min(l.reposSec, 120) }));
  }
  if (version === 'legere') {
    lignes = lignes.map((l) => {
      if (l.avant === null || fiche(l.slug).type !== 'charge_reps') return { ...l, series: Math.max(2, l.series - 1) };
      return { ...l, series: Math.max(2, l.series - 1), charge: repli(l.slug, l.avant) ?? l.avant, sens: 'baisse' as const, raison: `Au lieu de ${l.series} × ${l.vise} à ${formatCharge(l.charge)} kg.` };
    });
  }

  const derniere = derniereDe(historique, modele.id);
  // Le repère de tonnage : la dernière séance complète, pas une version allégée exprès.
  const complete = derniereDe(historique.filter((s) => !s.version), modele.id);
  const depuis = derniere ? joursEntre(derniere.date, maintenant) : null;
  const montees = lignes.filter((l) => l.sens === 'monte').length;
  const morceaux: string[] = [];
  if (depuis === null) morceaux.push('Tu ne l’as encore jamais faite : garde 2 répétitions en réserve à chaque série, la bonne charge se règle toute seule ensuite.');
  else morceaux.push(depuis === 0 ? 'Déjà faite aujourd’hui.' : `Faite ${depuis === 1 ? 'hier' : `il y a ${depuis} jours`}${repos !== undefined ? (repos >= 0.95 ? ', muscles reposés' : `, muscles reposés à ${Math.round(repos * 20) * 5} %`) : ''}.`);
  if (version === 'legere') morceaux.push(lignes.some((l) => l.avant !== null) ? 'Une série de moins par exercice, et moins lourd : environ 10 %, au cran près. Tu récupères sans t’arrêter.' : 'Une série de moins par exercice.');
  else if (montees) morceaux.push(`${montees} exercice${montees > 1 ? 's' : ''} à alourdir.`);
  if (fatigue && version === 'prevue') morceaux.push('Ta forme est basse : la version légère serait plus sage.');

  return {
    modele, version, lignes, minutes: dureeAttendue(modele, lignes, historique), tonnage: Math.round(tonnagePrevu(lignes)),
    reference: complete ? tonnageSeance(complete) : 0, raison: morceaux.join(' '),
  };
}

// --- Bilan de la semaine --------------------------------------------------------------

export interface Constat { sens: 'haut' | 'bas' | 'note'; titre: string; detail: string }

/** Repère courant, pas un seuil : plus de séries aide encore au-delà, de moins en moins. */
export const SERIES_VISEES = 10;

export function bilan(historique: readonly SeanceFaite[], modeles: readonly Modele[], joursVises: number, maintenant: number): { titre: string; constats: Constat[] } {
  const semaine = dansLaFenetre(historique, 7);
  const constats: Constat[] = [];
  if (!historique.length) {
    return { titre: 'Pas encore de séance à analyser', constats: [{ sens: 'note', titre: 'Fais une première séance', detail: 'Ensuite, tu verras ici ce qui monte et ce qui bloque.' }] };
  }

  const slugs = [...new Set(historique.filter((s) => maintenant - s.date < 45 * JOUR).flatMap((s) => s.exercices.map((e) => e.slug)))];
  const montees = slugs
    .map((slug) => {
      const p = passages(historique, slug).filter((x) => maintenant - x.date < 30 * JOUR);
      if (p.length < 2) return null;
      const de = Math.max(...p[0].series.map((s) => s.charge));
      const a = Math.max(...p[p.length - 1].series.map((s) => s.charge));
      return a > de && meilleur(p[p.length - 1]) > meilleur(p[0]) ? { slug, de, a, gain: a / de - 1, jours: Math.round((p[p.length - 1].date - p[0].date) / JOUR) } : null;
    })
    .filter((x) => x !== null)
    .sort((a, b) => b.gain - a.gain);
  if (montees[0]) constats.push({ sens: 'haut', titre: fiche(montees[0].slug).nomFr, detail: `De ${formatCharge(montees[0].de)} à ${formatCharge(montees[0].a)} kg en ${montees[0].jours} jours` });

  const actifs = new Set(modeles.flatMap((m) => m.lignes.map((l) => l.slug)));
  const coince = slugs.filter((s) => actifs.has(s) && bloque(historique, s)).sort((a, b) => sansProgres(historique, b) - sansProgres(historique, a))[0];
  if (coince) {
    const p = passages(historique, coince);
    const charge = Math.max(...p[p.length - 1].series.map((s) => s.charge));
    constats.push({ sens: 'bas', titre: fiche(coince).nomFr, detail: `${sansProgres(historique, coince)} séances sans progrès, à ${formatCharge(charge)} kg` });
    constats.push({ sens: 'note', titre: 'Pour débloquer', detail: debloquer(historique, coince, charge) });
  }

  const volume = new Map(volumeParGroupe(historique, 7).map((v) => [v.groupe, v.series]));
  const vises = new Set(modeles.flatMap((m) => m.lignes.map((l) => fiche(l.slug).groupe)));
  const faible = ['pectoraux', 'dos', 'jambes', 'epaules', 'bras'].filter((g) => vises.has(g)).map((g) => ({ g, n: volume.get(g) ?? 0 })).sort((a, b) => a.n - b.n)[0];
  if (semaine.length >= joursVises && faible && faible.n < SERIES_VISEES) {
    constats.push({ sens: 'bas', titre: `${nomGroupe(faible.g)} : ${faible.n} série${faible.n > 1 ? 's' : ''}`, detail: `Vise plutôt ${SERIES_VISEES} séries par semaine` });
  }

  const reste = Math.max(0, joursVises - semaine.length);
  if (reste) constats.push({ sens: 'note', titre: `${semaine.length} séance${semaine.length > 1 ? 's' : ''} sur ${joursVises} en 7 jours`, detail: reste === 1 ? 'Encore une pour tenir ton rythme' : `Encore ${reste} pour tenir ton rythme` });

  const titre = semaine.length === 0 ? 'Aucune séance cette semaine'
    : coince ? (montees.length ? 'Ça monte, avec un point à débloquer' : 'Un exercice à débloquer')
    : montees.length ? 'Tes charges montent' : `${semaine.length} séance${semaine.length > 1 ? 's' : ''} cette semaine`;
  return { titre, constats: constats.slice(0, 4) };
}

// --- Habitudes et sommeil ----------------------------------------------------------------

export interface Effet { habitude: string; minutes: number; marge: number; avec: number; sans: number; net: boolean }

/**
 * La nuit qui suit un jour avec l'habitude, comparée à celle qui suit un jour
 * sans. Il faut cinq nuits de chaque côté, et l'écart doit dépasser sa marge
 * (deux erreurs types) pour être annoncé comme net.
 */
export function effets(journal: readonly EntreeJournal[], jours: readonly Jour[], habitudes: readonly string[]): Effet[] {
  const sommeil = new Map(jours.filter((j) => j.sommeil !== undefined).map((j) => [j.id, j.sommeil!]));
  const lendemain = (id: string) => { const d = new Date(id + 'T12:00'); d.setDate(d.getDate() + 1); return d.toLocaleDateString('sv-SE'); };
  const suivis = journal.filter((e) => e.repondu && sommeil.has(lendemain(e.id)));
  return habitudes
    .map((habitude) => {
      const avec: number[] = [], sans: number[] = [];
      for (const e of suivis) (e.habitudes?.includes(habitude) ? avec : sans).push(sommeil.get(lendemain(e.id))!);
      if (avec.length < 5 || sans.length < 5) return null;
      const minutes = Math.round(moyenne(avec) - moyenne(sans));
      const marge = Math.round(2 * Math.sqrt(ecartType(avec) ** 2 / avec.length + ecartType(sans) ** 2 / sans.length));
      return { habitude, minutes, marge, avec: avec.length, sans: sans.length, net: Math.abs(minutes) > marge };
    })
    .filter((x): x is Effet => x !== null)
    .sort((a, b) => b.minutes - a.minutes);
}

export const seriesTotales = (s: SeanceFaite) => s.exercices.reduce((n, e) => n + seriesDures(e.series), 0);
