import type { Mesure } from './modele';
import { HABITUDES_DE_DEPART, HEURE, MINUTE, PROFIL_PAR_DEFAUT, cleJour, decaler, midi, type EntreeJournal, type Jour, type Phase, type Portion, type Profil, type Repas, type SegmentSommeil } from './suivi';

/** Un mois de suivi inventé, toujours le même, versé seulement à la demande depuis les réglages. */

function hasard(graine: number) {
  let a = graine;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PLATS: { nom: string; h: number; portions: Portion[] }[] = [
  { nom: 'Skyr, flocons, banane', h: 8, portions: [
    { nom: 'Skyr nature', grammes: 200, kcal: 120, p: 20, g: 8, l: 0.4, source: 'main' },
    { nom: "Flocons d'avoine", grammes: 50, kcal: 185, p: 5.7, g: 28.9, l: 3.9, source: 'ciqual' },
    { nom: 'Banane', grammes: 120, kcal: 106, p: 1.3, g: 23.6, l: 0.4, source: 'ciqual' },
  ] },
  { nom: 'Poulet, riz, courgettes', h: 12.75, portions: [
    { nom: 'Poulet, filet', grammes: 160, kcal: 210, p: 42, g: 0, l: 4, source: 'ciqual' },
    { nom: 'Riz blanc, cuit', grammes: 220, kcal: 341, p: 7.3, g: 73, l: 1.5, source: 'ciqual' },
    { nom: 'Courgettes et huile', grammes: 200, kcal: 130, p: 2.4, g: 4, l: 10, source: 'main' },
  ] },
  { nom: 'Saumon, pommes de terre', h: 20, portions: [
    { nom: 'Saumon, cuit', grammes: 140, kcal: 290, p: 31, g: 0, l: 18, source: 'ciqual' },
    { nom: 'Pommes de terre, vapeur', grammes: 300, kcal: 240, p: 5.4, g: 50, l: 0.6, source: 'ciqual' },
    { nom: 'Brocolis', grammes: 200, kcal: 58, p: 4.8, g: 5.6, l: 1, source: 'ciqual' },
  ] },
  { nom: 'Shaker et tartine', h: 16.5, portions: [
    { nom: 'Whey', grammes: 30, kcal: 118, p: 24, g: 2, l: 1.8, source: 'main' },
    { nom: 'Pain complet, beurre de cacahuète', grammes: 75, kcal: 245, p: 9, g: 28, l: 11, source: 'main' },
  ] },
];

export function suiviDeDemonstration(maintenant: number): { jours: Jour[]; repas: Repas[]; journal: EntreeJournal[]; mesures: Mesure[]; profil: Profil } {
  const h = hasard(7);
  const aujourdhui = cleJour(maintenant);
  const jours: Jour[] = [];
  const repas: Repas[] = [];
  const journal: EntreeJournal[] = [];
  const mesures: Mesure[] = [];
  let veille: string[] = [];

  for (let i = 34; i >= 0; i--) {
    const id = decaler(aujourdhui, -i);
    const minuit = midi(id) - 12 * HEURE;
    const tard = veille.includes('Jeu vidéo le soir') ? 32 : 0;
    const cafe = veille.includes('Café après 16 h') ? 18 : 0;
    const coucher = minuit - 25 * MINUTE + (h() * 40 + tard + cafe) * MINUTE;
    const lever = minuit + (415 + h() * 20) * MINUTE;

    const segments: SegmentSommeil[] = [];
    const suite: Phase[] = ['leger', 'profond', 'leger', 'paradoxal'];
    let t = coucher;
    for (let c = 0; t < lever - 5 * MINUTE; c++) {
      const phase = c > 0 && c % 6 === 0 ? 'eveil' : suite[c % 4];
      const base = { eveil: 5, leger: 34, profond: Math.max(6, 30 - c * 2), paradoxal: 10 + c * 1.6, sommeil: 0 }[phase];
      const fin = Math.min(lever, t + base * (0.8 + h() * 0.4) * MINUTE);
      segments.push({ debut: Math.round(t), fin: Math.round(fin), phase });
      t = fin;
    }
    const sommeil = Math.round(segments.reduce((s, x) => s + (x.phase === 'eveil' ? 0 : x.fin - x.debut), 0) / MINUTE);

    const fatigue = (450 - sommeil) / 60;
    const fin = i === 0 ? new Date(maintenant).getHours() * 60 + new Date(maintenant).getMinutes() : 1435;
    const pouls: [number, number][] = [];
    for (let m = 0; m <= fin; m += 15) {
      const x = m / 60;
      const journee = x < 7 ? 1 : 12 + 8 * Math.exp(-((x - 11) ** 2) / 3) + 9 * Math.exp(-((x - 15.5) ** 2) / 4) + (veille.length && x > 20 ? 5 : 0);
      pouls.push([m, Math.round(57 + fatigue + journee + h() * 5)]);
    }
    const part = Math.max(0, (fin - 420) / 1015);
    jours.push({
      id, segments, sommeil, pouls, recuLe: maintenant,
      vfc: Math.round((51 - fatigue * 3 + (h() - 0.5) * 9) * 10) / 10, vfcN: 6 + Math.floor(h() * 4),
      poulsRepos: Math.round(57 + fatigue + (h() - 0.5) * 3), respiration: Math.round((14 + h()) * 10) / 10,
      pas: Math.round((5200 + h() * 5200) * part), actif: Math.round((430 + h() * 260) * part), basal: Math.round(1740 * (fin / 1435)), vo2: Math.round((43.2 + (34 - i) * 0.03) * 10) / 10,
    });

    const faites = HABITUDES_DE_DEPART.filter((n) => ({ 'Café après 16 h': h() < 0.35, 'Jeu vidéo le soir': h() < 0.4, 'Sport le soir': h() < 0.4, Alcool: h() < 0.12, 'Écran au lit': h() < 0.5, 'Dîner après 21 h': h() < 0.2 })[n]);
    veille = faites;
    const cafes = [8.2, 13.6].concat(faites.includes('Café après 16 h') ? [16.6] : []).map((x) => minuit + x * HEURE).filter((x) => x < maintenant);
    journal.push({ id, cafes, eau: Math.min(225, Math.round((25 * fin) / 200) * 1), ...(i > 0 ? { habitudes: faites, repondu: true } : {}) });

    for (const p of PLATS) {
      const date = minuit + p.h * HEURE + Math.round(h() * 30) * MINUTE;
      if (date > maintenant || h() < 0.12) continue;
      repas.push({ id: `demo-${id}-${p.h}`, jour: id, date, nom: p.nom, portions: p.portions });
    }
    if (i % 7 === 0) mesures.push({ id: `demo-${id}`, date: minuit + 8 * HEURE, poids: Math.round((75.4 - (34 - i) * 0.02 + h() * 0.3) * 10) / 10 });
  }

  return { jours, repas, journal, mesures, profil: { ...PROFIL_PAR_DEFAUT, joursParSemaine: 3, sexe: 'h', anneeNaissance: 1995, taille: 178, besoinSommeil: 465, lever: 420, faitLe: maintenant } };
}
