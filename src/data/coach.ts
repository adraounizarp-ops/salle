import { GROUPES_SUIVIS, recuperation, type Forme } from './forme';
import { effort, formatCharge, formatNombre, pasEffort, seriesDures, type Serie } from './metriques';
import { fiche, nomGroupe, type LigneModele, type Modele, type SeanceFaite } from './modele';
import { dansLaFenetre, derniereDe, estSport, tonnageSeance, volumeParGroupe } from './selection';
import { JOUR, borner, heures, joursEntre, ecartType, moyenne, type EntreeJournal, type Jour } from './suivi';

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

/** Le plus petit cran utile selon le matériel, et selon la charge : 2 kg de plus sur 8, c'est un quart. */
export function cran(slug: string, charge = Infinity): number {
  const f = fiche(slug);
  if (f.type !== 'charge_reps') return 0;
  if (f.materiel === 'Barre') return f.groupe === 'jambes' && charge >= 60 ? 5 : 2.5;
  if (f.materiel === 'Haltères' || f.materiel === 'Kettlebell') return charge < 10 ? 1 : 2;
  return f.groupe === 'jambes' && charge >= 100 && charge < Infinity ? 5 : 2.5;
}

export interface Passage { date: number; series: Serie[] }

/**
 * Toutes les fois où un exercice a été fait, de la plus ancienne à la plus récente.
 * Une séance légère est baissée exprès : la compter ferait passer un jour de
 * récupération pour une perte de niveau.
 */
export const passages = (historique: readonly SeanceFaite[], slug: string, legeres = false): Passage[] =>
  historique
    .filter((s) => legeres || s.version !== 'legere')
    .flatMap((s) => s.exercices.filter((e) => e.slug === slug).map((e) => ({ date: s.date, series: e.series.filter((x) => x.faite && !x.echauffement) })))
    .filter((p) => p.series.length > 0)
    .sort((a, b) => a.date - b.date);

/** Epley, sans la coupure à 12 : ici on compare un exercice à lui-même, et passer de 12 à 15 est un progrès. */
const unRmDe = (charge: number, reps: number) => charge * (1 + Math.min(reps, 20) / 30);
const repsA = (unRm: number, charge: number) => Math.floor(30 * (unRm / charge - 1) + 1e-6);
const meilleur = (p: Passage) => Math.max(0, ...p.series.map((s) => unRmDe(s.charge, s.reps)));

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
  const pas = cran(slug, charge - 0.01);
  const moins = Math.min(charge - pas, Math.round((charge * 0.9) / pas) * pas);
  return moins >= pas ? moins : null;
}

/** Dix pour cent de moins que prévu, au cran le plus proche : en version légère, la précision compte plus que les gros disques. */
function plusLeger(slug: string, charge: number): number {
  const pas = Math.min(2.5, cran(slug, charge - 0.01));
  const moins = Math.min(charge - pas, Math.round((charge * 0.9) / pas) * pas);
  return moins >= pas ? moins : charge;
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
  // Fait seulement en version légère : ce n'est pas une référence de progrès, mais la charge est connue.
  const legere = p ? undefined : passages(historique, l.slug, true).at(-1);
  if (legere) {
    const c = Math.max(...legere.series.map((s) => s.charge));
    const faites = Math.min(...legere.series.filter((s) => s.charge === c).map((s) => s.reps));
    // Une série de plus, et jamais moins de répétitions que le jour allégé.
    return { ...l, charge: c, avant: c, vise: borner(faites, l.reps[0], Math.max(faites, l.reps[1])), sens: 'tient', raison: `Fait en version légère${c > 0 ? ` à ${formatCharge(c)} kg` : ''} : refais autant, sur ${l.series} séries.` };
  }
  if (!p) return { ...l, avant: null, vise: l.reps[1], sens: 'neuf', raison: f.type !== 'charge_reps' ? 'Première fois.' : l.charge > 0 ? 'Première fois : charge à ajuster.' : 'Première fois : note la charge que tu prends.' };

  const charge = Math.max(...p.series.map((s) => s.charge));
  const lourdes = p.series.filter((s) => s.charge === charge);
  const reps = Math.min(...lourdes.map((s) => s.reps));
  const [bas, haut] = l.reps;
  const dur = p.series.some((s) => (s.rpe ?? 0) >= 10);
  const pas = cran(l.slug, charge);
  // La cible ne passe jamais sous ce qui a déjà été fait en tout : 12, 12 et 10 donnent 12, pas 11.
  const cible = Math.min(haut, Math.max(reps + 1, Math.ceil(moyenne(lourdes.map((s) => s.reps)))));
  const base = { ...l, avant: charge, vise: cible };
  const assez = lourdes.length >= Math.min(l.series, 3);

  if (f.type !== 'charge_reps') {
    // Un temps mal arrêté ne fait pas l'exercice : pour une durée, on part de la série du milieu.
    const tenu = pasEffort(f.type) > 1 ? p.series.map((s) => s.reps).sort((a, b) => a - b)[Math.floor(p.series.length / 2)] : reps;
    const plus = Math.max(bas, tenu + pasEffort(f.type));
    return { ...base, reps: [Math.min(bas, plus), Math.max(haut, plus)], charge, vise: plus, sens: 'tient', raison: `${effort(f.type, tenu)} la dernière fois : vise ${effort(f.type, plus)}.`.replace('..', '.') };
  }
  if (reps >= haut && assez && !dur) {
    // Epley dans l'autre sens : plus lourd, on perd une ou deux répétitions, et c'est normal.
    const attendu = repsA(unRmDe(charge, reps), charge + pas);
    // Un cran trop gros pour la charge : on gagne d'abord des répétitions, cinq au plus.
    if (attendu < Math.ceil(bas * 0.75) && reps < haut + 5) {
      return { ...base, charge, reps: [bas, reps + 1], vise: reps + 1, sens: 'tient', raison: `${formatCharge(pas)} kg de plus, c'est ${Math.round((pas / charge) * 100)} % : passe d'abord à ${reps + 1} répétitions.` };
    }
    const vise = borner(attendu, 1, haut);
    return { ...base, charge: charge + pas, vise, sens: 'monte', raison: `${lourdes.length} × ${reps} à ${formatCharge(charge)} kg : tu montes de ${formatCharge(pas)} kg${vise < bas ? `, donc ${vise} suffisent au début` : ''}.` };
  }
  const allege = allegement(historique, l.slug);
  if (allege !== null) return { ...base, charge: allege, vise: haut, sens: 'baisse', raison: `${sansProgres(historique, l.slug)} séances sans progrès : une fois plus léger, puis tu remontes.` };
  const avant = tous[tous.length - 2];
  const repsAvant = avant ? Math.min(...avant.series.filter((s) => s.charge === Math.max(...avant.series.map((x) => x.charge))).map((s) => s.reps)) : Infinity;
  // Sous la fourchette deux fois, et sans progresser entre les deux.
  if (reps < bas && repsAvant < bas && meilleur(p) <= meilleur(avant)) {
    const moins = repli(l.slug, charge);
    if (moins !== null) return { ...base, charge: moins, sens: 'baisse', raison: `${reps} à ${formatCharge(charge)} kg : ${formatCharge(moins)} kg te gardent entre ${bas} et ${haut}.` };
  }
  if (reps >= haut && dur) return { ...base, charge, sens: 'tient', raison: `${reps} répétitions, mais à fond : refais-les avec une en réserve, puis tu montes.` };
  if (reps >= haut) return { ...base, charge, sens: 'tient', raison: `Réussi sur ${lourdes.length} série${lourdes.length > 1 ? 's' : ''} seulement : confirme sur ${l.series}.` };
  return { ...base, charge, sens: 'tient', raison: `Fais ${l.series} × ${haut} et la charge montera.` };
}

// --- Choix de la séance -------------------------------------------------------------

/** Installation, séries et repos. Quarante secondes d'effort par série. */
export const dureeEstimee = (lignes: readonly LigneModele[]): number =>
  Math.round(lignes.reduce((t, l) => t + 90 + l.series * 40 + (l.series - 1) * l.reposSec + 30, 0) / 60);

/** La durée annoncée d'une séance : la même sur tous les écrans. */
export const dureePrevue = (modele: Modele, historique: readonly SeanceFaite[]) => dureeAttendue(modele, modele.lignes, historique);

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

/** Les jours écoulés depuis que chaque groupe a vraiment travaillé. Un sport ne compte pas, dix est un maximum. */
function attenteDesGroupes(historique: readonly SeanceFaite[], maintenant: number): Map<string, number> {
  const attente = new Map<string, number>(GROUPES_SUIVIS.map((g) => [g, 10]));
  for (const s of historique) {
    if (estSport(s)) continue;
    for (const e of s.exercices) {
      const g = fiche(e.slug).groupe;
      if (attente.has(g) && seriesDures(e.series) > 0) attente.set(g, Math.min(attente.get(g)!, Math.max(0, joursEntre(s.date, maintenant))));
    }
  }
  return attente;
}

/** Le modèle dont les muscles sont les plus reposés, à égalité celui qui attend depuis le plus longtemps. */
export function choisirModele(modeles: readonly Modele[], historique: readonly SeanceFaite[], maintenant: number): { modele: Modele; repos: number; jours: number | null } | null {
  const candidats = modeles.filter((m) => m.lignes.length > 0);
  if (!candidats.length) return null;
  const recup = recuperation(historique, maintenant);
  const attente = attenteDesGroupes(historique, maintenant);
  const notes = candidats.map((modele) => {
    const g = [...groupesDe(modele)].filter(([k]) => recup.has(k));
    const total = g.reduce((t, [, n]) => t + n, 0);
    const repos = total ? g.reduce((t, [k, n]) => t + recup.get(k)!.part * n, 0) / total : 1;
    const d = derniereDe(historique, modele.id);
    const jours = d ? joursEntre(d.date, maintenant) : null;
    // Jamais faite : ce sont ses muscles qui attendent. Un jour de moins, pour qu'à égalité une séance connue passe avant.
    const neuve = total ? g.reduce((t, [k, n]) => t + attente.get(k)! * n, 0) / total - 1 : 3;
    return { modele, repos, jours, note: repos * 10 + Math.min(jours ?? neuve, 10) + (modele.favorite ? 0.5 : 0) };
  });
  return notes.reduce((a, b) => (b.note > a.note ? b : a));
}

/** Même au mieux de sa marge, la forme reste sous 35 : le repos passe avant la séance. */
export const reposConseille = (forme: Forme | null): boolean => forme !== null && forme.score + forme.marge < 35;

/** La séance finirait à moins d'une heure du coucher. Les heures sont en minutes depuis minuit. */
export function tropTard(minute: number, duree: number, coucher: number): boolean {
  // Entre minuit et 4 h, on est encore la veille au soir.
  const m = minute < 240 ? minute + 1440 : minute;
  const c = coucher < 720 ? coucher + 1440 : coucher;
  return m + duree + 60 > c;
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
      return { ...l, series: Math.max(2, l.series - 1), charge: l.sens === 'baisse' ? l.charge : plusLeger(l.slug, l.charge), sens: 'baisse' as const, raison: `Au lieu de ${l.series} × ${l.vise} à ${formatCharge(l.charge)} kg.` };
    });
  }

  const derniere = derniereDe(historique, modele.id);
  // Le repère de tonnage : la dernière séance complète, pas une version allégée exprès.
  const complete = derniereDe(historique.filter((s) => !s.version), modele.id);
  const depuis = derniere ? joursEntre(derniere.date, maintenant) : null;
  const montees = lignes.filter((l) => l.sens === 'monte').length;
  const morceaux: string[] = [];
  if (fatigue) morceaux.push(`Ta forme est à ${forme.score}, donc basse même en comptant sa marge${version === 'legere' ? ' : on allège.' : '. La version légère serait plus sage.'}${forme.score < 35 && !reposConseille(forme) ? ' Te reposer est aussi un bon choix.' : ''}`);
  const dejaBouge = historique.some((s) => !estSport(s) && joursEntre(s.date, maintenant) === 0);
  if (repos !== undefined && repos < 0.5 && !dejaBouge && !reposConseille(forme)) morceaux.push('Tes muscles sont encore fatigués : te reposer aujourd’hui est aussi un bon choix.');
  if (depuis === null) morceaux.push('Première fois : garde 2 répétitions en réserve.');
  else morceaux.push(depuis === 0 ? 'Déjà faite aujourd’hui.' : `Faite ${depuis === 1 ? 'hier' : `il y a ${depuis} jours`}${repos !== undefined ? (repos >= 0.95 ? ', muscles reposés' : `, muscles reposés à ${Math.round(repos * 20) * 5} %`) : ''}.`);
  if (version === 'legere') morceaux.push(lignes.some((l) => l.avant !== null) ? 'Une série de moins par exercice, et environ 10 % moins lourd, au cran près.' : 'Une série de moins par exercice.');
  else if (version === 'courte') morceaux.push('Les trois premiers exercices, trois séries au plus.');
  else if (montees) morceaux.push(`${montees} exercice${montees > 1 ? 's' : ''} à alourdir.`);

  return {
    modele, version, lignes, minutes: dureeAttendue(modele, lignes, historique), tonnage: Math.round(tonnagePrevu(lignes)),
    reference: complete ? tonnageSeance(complete) : 0, raison: morceaux.join(' '),
  };
}

// --- Bilan de la semaine --------------------------------------------------------------

export interface Constat { sens: 'haut' | 'bas' | 'note'; titre: string; detail: string }

/**
 * Repère courant, pas un seuil : plus de séries aide encore au-delà, de moins en
 * moins. À une ou deux séances par semaine, dix ne tiennent pas. Les bras et les
 * épaules n'y sont pas : chaque tirage et chaque développé les travaille déjà.
 */
export const seriesVisees = (joursParSemaine: number) => (joursParSemaine <= 2 ? 6 : 10);
export const GROUPES_COMPTES = ['pectoraux', 'dos', 'jambes'];

/** Ce que le bilan sait en dehors des séances. */
export interface Contexte {
  /** Écart moyen avec le besoin, en kcal par jour. */
  repas?: { ecart: number; besoin: number; jours: number };
  sommeil?: { manque: number; nuits: number; coucher: string };
}

const compter = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

export function bilan(historique: readonly SeanceFaite[], modeles: readonly Modele[], joursVises: number, maintenant: number, contexte: Contexte = {}): { titre: string; constats: Constat[] } {
  const semaine = dansLaFenetre(historique, 7).filter((s) => !estSport(s));
  const constats: Constat[] = [];
  const { repas, sommeil } = contexte;
  const vie: Constat[] = [];
  if (sommeil && sommeil.manque >= 60) vie.push({ sens: 'bas', titre: `${heures(sommeil.manque)} de sommeil en retard`, detail: `Sur tes ${sommeil.nuits} dernières nuits. Ce soir, au lit à ${sommeil.coucher}.` });
  if (repas && Math.abs(repas.ecart) >= repas.besoin * 0.1) {
    const kcal = `${formatNombre(Math.abs(repas.ecart))} kcal`;
    vie.push({ sens: repas.ecart < 0 ? 'bas' : 'note', titre: repas.ecart < 0 ? `Il manque ${kcal} par jour` : `${kcal} de trop par jour`, detail: `En moyenne sur ${compter(repas.jours, 'jour noté', 'jours notés')}, si rien n’y manque` });
  }
  if (!historique.length) {
    return { titre: 'Pas encore de séance à analyser', constats: [{ sens: 'note', titre: 'Fais une première séance', detail: 'Ensuite, tu verras ici ce qui monte et ce qui bloque.' }, ...vie] };
  }

  const slugs = [...new Set(historique.filter((s) => maintenant - s.date < 45 * JOUR).flatMap((s) => s.exercices.map((e) => e.slug)))];
  const montees = slugs
    .map((slug) => {
      const p = passages(historique, slug).filter((x) => maintenant - x.date < 30 * JOUR);
      if (p.length < 2) return null;
      const de = Math.max(...p[0].series.map((s) => s.charge));
      const a = Math.max(...p[p.length - 1].series.map((s) => s.charge));
      return de > 0 && a > de && meilleur(p[p.length - 1]) > meilleur(p[0]) ? { slug, de, a, gain: a / de - 1, jours: Math.round((p[p.length - 1].date - p[0].date) / JOUR) } : null;
    })
    .filter((x) => x !== null)
    .sort((a, b) => b.gain - a.gain);
  if (montees[0]) constats.push({ sens: 'haut', titre: fiche(montees[0].slug).nomFr, detail: `De ${formatCharge(montees[0].de)} à ${formatCharge(montees[0].a)} kg en ${montees[0].jours} jours` });

  const actifs = new Set(modeles.flatMap((m) => m.lignes.map((l) => l.slug)));
  const coinces = slugs.filter((s) => actifs.has(s) && bloque(historique, s)).sort((a, b) => sansProgres(historique, b) - sansProgres(historique, a));
  const coince = coinces[0];
  if (coince) {
    const p = passages(historique, coince);
    const charge = Math.max(...p[p.length - 1].series.map((s) => s.charge));
    constats.push({
      sens: 'note', titre: coinces.length > 1 ? `${coinces.length} exercices n’avancent plus` : `${fiche(coince).nomFr} n’avance plus`,
      detail: `${coinces.length > 1 ? `${fiche(coince).nomFr} d’abord : ` : ''}${sansProgres(historique, coince)} séances à ${formatCharge(charge)} kg. ${debloquer(historique, coince, charge)}.`,
    });
  }

  constats.push(...vie);

  const cible = seriesVisees(joursVises);
  const volume = new Map(volumeParGroupe(historique, 7).map((v) => [v.groupe, v.series]));
  const vises = new Set(modeles.flatMap((m) => m.lignes.map((l) => fiche(l.slug).groupe)));
  // Un groupe que l'appli a elle-même allégé cette semaine ne se fait pas reprocher ses séries.
  const alleges = new Set(semaine.filter((s) => s.version).flatMap((s) => s.exercices.map((e) => fiche(e.slug).groupe)));
  const faible = GROUPES_COMPTES.filter((g) => vises.has(g) && !alleges.has(g)).map((g) => ({ g, n: volume.get(g) ?? 0 })).sort((a, b) => a.n - b.n)[0];
  if (semaine.length >= joursVises && faible && faible.n < cible) {
    constats.push({ sens: 'note', titre: `${nomGroupe(faible.g)} : ${faible.n} série${faible.n > 1 ? 's' : ''}`, detail: `En 7 jours. Vise plutôt ${cible}` });
  }

  const reste = Math.max(0, joursVises - semaine.length);
  if (reste) constats.push({ sens: 'note', titre: `${semaine.length} séance${semaine.length > 1 ? 's' : ''} sur ${joursVises} en 7 jours`, detail: reste === 1 ? 'Encore une pour tenir ton rythme' : `Encore ${reste} pour tenir ton rythme` });

  const titre = semaine.length === 0 ? 'Aucune séance en 7 jours'
    : coince ? (montees.length ? `${compter(montees.length, 'exercice monte', 'exercices montent')}, ${compter(coinces.length, 'stagne', 'stagnent')}` : `${compter(coinces.length, 'exercice stagne', 'exercices stagnent')}`)
    : montees.length ? 'Tes charges montent' : `${semaine.length} séance${semaine.length > 1 ? 's' : ''} en 7 jours`;
  return { titre, constats: constats.slice(0, 5) };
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
