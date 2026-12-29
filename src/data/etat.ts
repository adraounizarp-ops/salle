import { computed, effect, signal } from '@preact/signals';
import { choisirModele, effets, passages, proposer, reposConseille, tropTard, type Version } from './coach';
import { dette, endormissement, forme, formeHabituelle, heureDuCoucher, minuteDuReveil, serieForme } from './forme';
import { proposables } from './programme';
import { fiche, kcalDuSport } from './modele';
import { habitudes, historique, journal, jours, mesures, modeles, profil, repas } from './magasin';
import { JOURS_MONTRE, besoins, duJour, totaux } from './nutrition';
import { courbeEnergie, courbeStress } from './stress';
import { PROFIL_PAR_DEFAUT, cleJour, decaler, minuteDuJour, moyenne } from './suivi';
import { estSport, seriesSeance } from './selection';

/**
 * Ce que les écrans affichent, calculé une seule fois. Jour, Séance, Manger,
 * Coach et Moi lisent les mêmes valeurs : deux écrans ne peuvent pas se
 * contredire sur le même chiffre.
 */

export const maintenant = signal(Date.now());
const battre = () => { maintenant.value = Date.now(); };
setInterval(battre, 60_000);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && battre());

// Une séance ou un repas qu'on vient de noter ne doit pas se retrouver « dans le futur ».
effect(() => {
  void [historique.value, repas.value, jours.value, journal.value];
  battre();
});

export const aujourdhui = computed(() => cleJour(maintenant.value));
export const profilActif = computed(() => profil.value ?? PROFIL_PAR_DEFAUT);
export const jourCourant = computed(() => jours.value.find((j) => j.id === aujourdhui.value));

// --- Forme --------------------------------------------------------------------------

export const laForme = computed(() => forme(jours.value, historique.value, profilActif.value, aujourdhui.value, maintenant.value));
export const serieDeForme = computed(() => {
  const s = serieForme(jours.value, historique.value, profilActif.value, aujourdhui.value, 15);
  return s;
});
export const niveauHabituel = computed(() => formeHabituelle(serieDeForme.value.slice(0, -1)));

/** Le retard de la semaine, et l'heure du coucher qui en tient compte : la même sur tous les écrans. */
export const maDette = computed(() => dette(jours.value, profilActif.value.besoinSommeil, aujourdhui.value));
export const monCoucher = computed(() => heureDuCoucher(profilActif.value, maDette.value.minutes, endormissement(jours.value, aujourdhui.value)));

// --- Séance --------------------------------------------------------------------------

export const choixDuCoach = computed(() => choisirModele(proposables(modeles.value, profilActif.value), historique.value, maintenant.value));
/** La séance que l'on regarde : celle du coach, sauf si on en a choisi une autre. */
export const modeleChoisi = signal<string | null>(null);
export const modeleRegarde = computed(() => modeles.value.find((m) => m.id === modeleChoisi.value && m.lignes.length > 0) ?? choixDuCoach.value?.modele ?? null);

/** La même fonction partout : la version courte du Coach est celle de Séance. */
export const proposition = (version: Version, modele = modeleRegarde.value) => {
  if (!modele) return null;
  const c = choixDuCoach.value;
  return proposer(modele, historique.value, version, laForme.value, maintenant.value, c?.modele.id === modele.id ? c.repos : undefined);
};

/** Forme basse, marge comprise : la version légère est présélectionnée. */
export const versionConseillee = computed<Version>(() => (laForme.value && laForme.value.score + laForme.value.marge < 50 ? 'legere' : 'prevue'));

export const seancesDuJour = computed(() => historique.value.filter((s) => cleJour(s.date) === aujourdhui.value && !estSport(s)));
export const sportsDuJour = computed(() => historique.value.filter((s) => cleJour(s.date) === aujourdhui.value && estSport(s)));

/** La séance qu'on vient d'enregistrer : son bilan mène à Jour, pas à « refaire ». */
export const vientDeFinir = signal<string | null>(null);

// --- Corps et repas --------------------------------------------------------------------

export const dernierPoids = computed(() => [...mesures.value].reverse().find((m) => m.poids !== undefined)?.poids);

/** Dépense vue par la montre, sur les jours finis des deux semaines d'avant. */
const depenseAvant = (id: string) => {
  const debut = decaler(id, -14);
  const v = jours.value.filter((j) => j.id >= debut && j.id < id && (j.basal ?? 0) > 1000 && j.actif !== undefined).map((j) => j.basal! + j.actif!);
  return v.length ? { kcal: moyenne(v), jours: v.length } : undefined;
};
const depenseMesuree = computed(() => depenseAvant(aujourdhui.value));

/** Le poids connu ce jour-là, ou le premier noté ensuite. */
const poidsLe = (id: string) => {
  const peses = mesures.value.filter((m) => m.poids !== undefined);
  return ([...peses].reverse().find((m) => cleJour(m.date) <= id) ?? peses[0])?.poids;
};

export const mesBesoins = computed(() => besoins(profilActif.value, dernierPoids.value, new Date(maintenant.value).getFullYear(), depenseMesuree.value));
/** Les premiers jours où la cible vient de la montre et plus de la formule : elle a bougé, on le dit. */
export const cibleDeMontre = computed(() => sportDejaCompte.value && (depenseMesuree.value?.jours ?? 99) < JOURS_MONTRE + 3);
/** La montre compte déjà le sport dans sa moyenne : le noter ne change pas le besoin. */
export const sportDejaCompte = computed(() => !!mesBesoins.value && !mesBesoins.value.origine.startsWith('Repos'));
/** Le besoin d'un jour précis : un sport noté ce jour-là s'y ajoute. La montre, elle, l'a déjà compté dans sa moyenne. */
export function besoinsLe(id: string) {
  // Un jour passé garde la cible qu'il avait : ni le poids ni la montre d'aujourd'hui ne la réécrivent.
  const kg = poidsLe(id);
  const b = id === aujourdhui.value ? mesBesoins.value : besoins(profilActif.value, kg, Number(id.slice(0, 4)), depenseAvant(id));
  if (!b || !kg || !b.origine.startsWith('Repos')) return b && { ...b, sport: undefined };
  const faits = historique.value.filter((s) => cleJour(s.date) === id && estSport(s)).flatMap((s) => s.exercices);
  const plus = faits.reduce((t, e) => t + kcalDuSport(e.slug, e.series.reduce((n, x) => n + (x.faite ? x.reps : 0), 0), kg), 0);
  return { ...b, kcal: b.kcal + plus, g: b.g + Math.round(plus / 4), sport: plus ? { kcal: plus, noms: [...new Set(faits.map((e) => fiche(e.slug).nomFr.toLowerCase()))].join(' et ') } : undefined };
}

/** Séance, repos, ou demain : le même avis dans Jour, Séance et Coach. */
export const avis = computed<'seance' | 'repos' | 'tard'>(() => {
  if (reposConseille(laForme.value)) return 'repos';
  const p = proposition(versionConseillee.value);
  return p && tropTard(minuteDuJour(maintenant.value), p.minutes, monCoucher.value.coucher) ? 'tard' : 'seance';
});

export const repasDuJour = computed(() => duJour(repas.value, aujourdhui.value));
export const mange = computed(() => totaux(repasDuJour.value.flatMap((r) => r.portions)));

// --- Stress et énergie --------------------------------------------------------------------

const poulsHabituel = computed(() => {
  const v = jours.value.filter((j) => j.poulsRepos !== undefined && j.id < aujourdhui.value).slice(-14).map((j) => j.poulsRepos!);
  return v.length ? moyenne(v) : undefined;
});
/** Le réveil de ce matin : changer l'heure du profil ne réécrit pas une nuit déjà mesurée. */
export const reveil = computed(() => minuteDuReveil(jourCourant.value, profilActif.value));
export const stressDuJour = computed(() => courbeStress(jourCourant.value, profilActif.value, poulsHabituel.value, new Date(maintenant.value).getFullYear()).filter((p) => p.minute >= reveil.value - 30));
export const energieDuJour = computed(() => {
  // Avant le lever, la journée n'a pas commencé.
  if (!laForme.value || minuteDuJour(maintenant.value) < reveil.value) return [];
  return courbeEnergie(laForme.value.score, reveil.value, minuteDuJour(maintenant.value), stressDuJour.value, [
    ...seancesDuJour.value.map((s) => ({ minute: minuteDuJour(s.date), series: seriesSeance(s) })),
    ...sportsDuJour.value.map((s) => ({ minute: minuteDuJour(s.date), series: 0, minutes: s.dureeSec / 60 })),
  ]);
});

// --- Habitudes -------------------------------------------------------------------------------

export const mesEffets = computed(() => effets(journal.value, jours.value, habitudes.value));

export { passages };
