import { describe, expect, it } from 'vitest';
import { GROUPES_COMPTES, bilan, bloque, choisirModele, debloquer, effets, progresser, proposer, repli, reposConseille, seriesVisees, tropTard } from '../src/data/coach';
import { formeHabituelle, recuperation, type Forme } from '../src/data/forme';
import { douteuse } from '../src/data/metriques';
import { estSport, records, recordsRecents, volumeParGroupe } from '../src/data/selection';
import { MODELES_DE_DEPART } from '../src/data/demarrage';
import { programme, slugsDuProgramme } from '../src/data/programme';
import { EXERCICES, fiche, kcalDuSport, type LigneModele, type SeanceFaite } from '../src/data/modele';
import { PROFIL_PAR_DEFAUT, decaler, joursEntre } from '../src/data/suivi';

const M = Date.now();
const J = 86_400_000;
const l: LigneModele = { slug: 'bench-press', series: 3, reps: [6, 8], charge: 60, reposSec: 120 };
const s = (jours: number, charge: number, reps: number[], rpe?: number, slug = 'bench-press', modeleId: string | null = null): SeanceFaite => ({ id: `s${jours}${slug}`, modeleId, nom: 'x', date: M - jours * J, dureeSec: 3000, exercices: [{ slug, series: reps.map((r) => ({ reps: r, charge, echauffement: false, faite: true, rpe })) }] });

describe('progression', () => {
  it('première fois : charge du modèle, sans rien inventer', () => {
    expect(progresser(l, [])).toMatchObject({ charge: 60, avant: null, sens: 'neuf' });
  });
  it('haut de fourchette atteint : + 2,5 kg à la barre, + 5 aux jambes, + 2 aux haltères', () => {
    expect(progresser(l, [s(3, 60, [8, 8, 8])])).toMatchObject({ charge: 62.5, sens: 'monte' });
    expect(progresser({ ...l, slug: 'squat' }, [s(3, 100, [8, 8, 8], undefined, 'squat')]).charge).toBe(105);
    expect(progresser({ ...l, slug: 'bicep-curl' }, [s(3, 24, [8, 8, 8], undefined, 'bicep-curl')]).charge).toBe(26);
  });
  it('réussi mais à la limite : on confirme', () => {
    expect(progresser(l, [s(3, 60, [8, 8, 8], 10)])).toMatchObject({ charge: 60, sens: 'tient' });
  });
  it('une seule série réussie ne suffit pas à monter', () => {
    expect(progresser(l, [s(3, 60, [8])])).toMatchObject({ charge: 60, sens: 'tient' });
  });
  it('raté une fois : on garde ; deux fois : on baisse de 10 %', () => {
    expect(progresser(l, [s(3, 60, [5, 5, 5])]).charge).toBe(60);
    expect(progresser(l, [s(6, 60, [5, 5, 4]), s(3, 60, [5, 5, 5])])).toMatchObject({ charge: 55, sens: 'baisse' });
  });
  it('la charge vient de la dernière fois, même hors du modèle', () => {
    expect(progresser(l, [s(3, 72.5, [7, 7, 6])]).charge).toBe(72.5);
  });
  it('poids du corps : une répétition de plus', () => {
    expect(progresser({ ...l, slug: 'push-up', charge: 0, reps: [8, 15] }, [s(3, 0, [12, 11, 10], undefined, 'push-up')]).raison).toContain('vise 11');
  });
});

describe('séance proposée', () => {
  it('évite les muscles travaillés hier', () => {
    const h = [s(1, 100, Array(14).fill(8), undefined, 'squat', 'jambes')];
    expect(choisirModele(MODELES_DE_DEPART, h, M)!.modele.id).not.toBe('jambes');
    expect(choisirModele([], [], M)).toBeNull();
  });
  it('courte = 3 exercices, légère = 10 % de moins', () => {
    const push = MODELES_DE_DEPART[0];
    const h = [s(4, 80, [7, 7, 7, 7], undefined, 'bench-press', 'push')];
    const prevue = proposer(push, h, 'prevue', null, M);
    const courte = proposer(push, h, 'courte', null, M);
    const legere = proposer(push, h, 'legere', null, M);
    expect(courte.lignes).toHaveLength(3);
    expect(courte.minutes).toBeLessThan(prevue.minutes);
    expect(legere.lignes[0]).toMatchObject({ charge: 72.5, series: 3 });
    expect(prevue.tonnage).toBeGreaterThan(legere.tonnage);
  });
});

describe('ce que la relecture a trouvé', () => {
  const p = { ...l, reps: [6, 8] as [number, number] };
  const plat = [12, 9, 6, 3].map((j) => s(j, 90, [7, 7, 7]));
  it('bloqué : la séance propose la charge que le Coach conseille, une seule fois', () => {
    const x = progresser(p, plat);
    expect(x).toMatchObject({ charge: 80, sens: 'baisse' });
    expect(debloquer(plat, p.slug, 90)).toContain('80 kg');
    const apres = [...plat, s(1, 80, [7, 7, 7])];
    expect(progresser(p, apres).charge).toBe(80);
    expect(debloquer(apres, p.slug, 80)).toContain('Garde 80 kg');
  });
  it('une version légère ne devient pas le repère de la séance complète', () => {
    const m = { id: 'x', nom: 'X', favorite: false, lignes: [l] };
    const h = [s(6, 60, [7, 7, 7], undefined, l.slug, 'x'), { ...s(2, 55, [7, 7], undefined, l.slug, 'x'), version: 'legere' as const }];
    expect(proposer(m, h, 'prevue', null, M).reference).toBe(1260);
  });
});

describe('ce que le contrôle 4 a trouvé', () => {
  const m = (id: string, slug: string) => ({ id, nom: id, favorite: false, lignes: [{ ...l, slug }] });
  it('pousser lundi, tirer jeudi : samedi, c’est jambes, même jamais faite', () => {
    const h = [s(5, 60, [8, 8], undefined, 'bench-press', 'pousser'), s(2, 60, [8, 8], undefined, 'barbell-row', 'tirer')];
    expect(choisirModele([m('pousser', 'bench-press'), m('tirer', 'barbell-row'), m('jambes', 'squat')], h, M)!.modele.id).toBe('jambes');
    // Un badminton la veille fatigue les jambes, mais ne remplace pas la séance.
    expect(choisirModele([m('pousser', 'bench-press'), m('tirer', 'barbell-row'), m('jambes', 'squat')], [...h, s(1, 0, [3600], undefined, 'badminton')], M)!.modele.id).toBe('jambes');
  });
  it('la version légère enlève environ 10 % à ce qui était prévu', () => {
    const x = proposer(m('x', 'bench-press'), [s(3, 70, [12, 12, 12], undefined, 'bench-press', 'x')], 'legere', null, M).lignes[0];
    expect(x.charge).toBe(65);
  });
  it('une séance qui finirait à moins d’une heure du coucher attend demain', () => {
    expect(tropTard(21 * 60, 45, 21 * 60 + 45)).toBe(true);
    expect(tropTard(18 * 60, 60, 22 * 60 + 45)).toBe(false);
    expect(tropTard(23 * 60, 45, 30)).toBe(true);
    expect(tropTard(60, 45, 23 * 60)).toBe(true);
    expect(tropTard(7 * 60, 60, 22 * 60)).toBe(false);
  });
  it('sous 35 même au mieux, le repos passe avant', () => {
    expect(reposConseille({ score: 15, marge: 7 } as Forme)).toBe(true);
    expect(reposConseille({ score: 40, marge: 7 } as Forme)).toBe(false);
    expect(reposConseille(null)).toBe(false);
  });
  it('225 kg aux triceps se remarque, une hausse normale non', () => {
    expect(douteuse('charge_reps', 10, 225, 30)).toBe(true);
    expect(douteuse('charge_reps', 10, 35, 30)).toBe(false);
    expect(douteuse('charge_reps', 10, 12, 4)).toBe(false);
  });
  it('chaque sport fatigue ses muscles, et la marche aucun', () => {
    const jour = (slug: string) => recuperation([s(0, 0, [3600], undefined, slug)], M + 3_600_000);
    expect(jour('swimming').get('jambes')!.part).toBe(1);
    expect(jour('swimming').get('dos')!.part).toBeLessThan(0.6);
    expect(jour('walking').get('jambes')!.part).toBe(1);
    expect(kcalDuSport('badminton', 5400, 80)).toBe(540);
  });
  it('une seule mauvaise nuit ne déplace pas l’habitude', () => {
    expect(formeHabituelle([88, 87, 86, 88, 15].map((score) => ({ score })))).toBe(87);
  });
});

describe('ce que le contrôle 3 a trouvé', () => {
  const lat: LigneModele = { slug: 'lateral-raise', series: 3, reps: [10, 12], charge: 0, reposSec: 75 };
  it('un cran trop gros pour la charge : des répétitions d’abord, puis 1 kg et pas 2', () => {
    expect(progresser(lat, [s(3, 8, [12, 12, 12], undefined, 'lateral-raise')])).toMatchObject({ charge: 8, vise: 13, sens: 'tient' });
    expect(progresser(lat, [s(3, 8, [14, 14, 14], undefined, 'lateral-raise')])).toMatchObject({ charge: 9, sens: 'monte' });
  });
  it('une première séance faite en légère garde ses charges', () => {
    const h = [{ ...s(3, 60, [8, 8], undefined, 'barbell-row', 'x'), version: 'legere' as const }];
    expect(progresser({ ...l, slug: 'barbell-row', charge: 0 }, h)).toMatchObject({ charge: 60, avant: 60, sens: 'tient' });
  });
  it('un modèle tout neuf ne passe pas devant une séance reposée depuis 6 jours', () => {
    const m = (id: string, favorite: boolean) => ({ id, nom: id, favorite, lignes: [{ ...l, slug: 'squat' }] });
    expect(choisirModele([m('neuf', true), m('jambes', false)], [s(6, 100, [8, 8], undefined, 'squat', 'jambes')], M)!.modele.id).toBe('jambes');
  });
  it('chaque programme atteint les séries que le Coach demande', () => {
    for (const materiel of ['salle', 'halteres', 'corps'] as const) for (const n of [2, 3, 4, 5]) {
      const v = new Map<string, number>();
      for (const m of programme({ ...PROFIL_PAR_DEFAUT, materiel, joursParSemaine: n })) for (const x of m.lignes) v.set(fiche(x.slug).groupe, (v.get(fiche(x.slug).groupe) ?? 0) + x.series);
      for (const g of GROUPES_COMPTES) expect(v.get(g) ?? 0, `${materiel}, ${n} jours, ${g}`).toBeGreaterThanOrEqual(seriesVisees(n));
    }
  });
  it('le bilan compte tous les exercices bloqués, le sommeil et les repas', () => {
    const plat = (slug: string) => [12, 9, 6, 3].map((j) => s(j, 90, [7, 7, 7], undefined, slug));
    const m = { id: 'x', nom: 'X', favorite: false, lignes: [l, { ...l, slug: 'squat' }] };
    const b = bilan([...plat('bench-press'), ...plat('squat')], [m], 3, M, { repas: { ecart: -667, besoin: 2400, jours: 5 }, sommeil: { manque: 200, nuits: 7, coucher: '22 h' } });
    expect(b.titre).toContain('2 exercices stagnent');
    expect(b.constats.map((c) => c.titre).join(' ').replace(/\s/g, ' ')).toMatch(/2 exercices n’avancent plus.*3 h 20 de sommeil en retard.*Il manque 667 kcal/);
  });
  it('un record se bat : ni la première fois, ni une séance légère', () => {
    expect(recordsRecents([s(3, 60, [8])])).toHaveLength(0);
    expect(recordsRecents([s(6, 60, [8]), s(3, 65, [8])])).toHaveLength(1);
    expect(recordsRecents([s(6, 60, [8]), { ...s(3, 65, [8]), version: 'legere' as const }])).toHaveLength(0);
    expect(records([s(3, 32.5, [12, 14])]).get('bench-press')).toMatchObject({ reps: 14 });
  });
  it('un sport en minutes n’est ni une séance ni des séries', () => {
    const b = s(1, 0, [5400], undefined, 'badminton');
    expect(estSport(b)).toBe(true);
    expect(volumeParGroupe([b], 7)).toHaveLength(0);
    expect(recuperation([b], M).get('jambes')!.part).toBeLessThan(0.6);
  });
});

describe('ce que le contrôle a trouvé', () => {
  const ligne = { slug: 'bench-press', series: 3, reps: [8, 12] as [number, number], charge: 0, reposSec: 120 };
  it('la cible ne passe jamais sous ce qui a déjà été fait', () => {
    const l = progresser(ligne, [s(3, 80, [12, 12, 10])]);
    expect(l.series * l.vise).toBeGreaterThanOrEqual(34);
  });
  it('repartir plus léger est toujours vraiment plus léger', () => {
    for (const c of [2.5, 5, 10, 32.5, 90, 112.5]) for (const slug of ['bench-press', 'lateral-raise', 'squat']) {
      const x = repli(slug, c);
      if (x !== null) expect(x).toBeLessThan(c);
    }
    expect(repli('lateral-raise', 1)).toBeNull();
  });
  it('hier soir est « hier », pas « aujourd’hui »', () => {
    const hier = new Date(2026, 11, 28, 19, 30).getTime(), matin = new Date(2026, 11, 29, 3, 30).getTime();
    expect(joursEntre(hier, matin)).toBe(1);
    expect(joursEntre(new Date(2026, 2, 28, 23).getTime(), new Date(2026, 2, 29, 23).getTime())).toBe(1);
  });
});

describe('bilan et habitudes', () => {
  it('repère une charge bloquée', () => {
    const h = [s(28, 60, [8, 8, 8]), s(20, 60, [8, 7, 7]), s(13, 60, [7, 7, 7]), s(6, 60, [8, 7, 7])];
    expect(bloque(h, 'bench-press')).toBe(true);
    expect(bloque([...h, s(1, 65, [8, 8, 8])], 'bench-press')).toBe(false);
    expect(bilan(h, MODELES_DE_DEPART, 3, M).constats.some((c) => c.detail.includes('3 séances à 60 kg'))).toBe(true);
  });
  it('sans séance, ne prétend rien', () => {
    expect(bilan([], MODELES_DE_DEPART, 3, M).titre).toBe('Pas encore de séance à analyser');
  });
  it('un effet n’est annoncé qu’avec assez de nuits et un écart au-delà de sa marge', () => {
    const jours = Array.from({ length: 21 }, (_, i) => ({ id: decaler('2026-12-01', i), recuLe: 0, sommeil: i % 2 ? 400 + (i % 5) : 450 + (i % 5) }));
    const journal = Array.from({ length: 20 }, (_, i) => ({ id: decaler('2026-12-01', i), repondu: true, habitudes: i % 2 === 0 ? ['Café'] : [] }));
    expect(effets(journal, jours, ['Café', 'Yoga'])).toMatchObject([{ habitude: 'Café', minutes: -50, avec: 10, sans: 10, net: true }]);
    expect(effets(journal.slice(0, 6), jours, ['Café'])).toEqual([]);
    expect(effets(journal.map((e) => ({ ...e, repondu: false })), jours, ['Café'])).toEqual([]);
  });
  it('les programmes n’utilisent que des exercices du catalogue', () => {
    const connus = new Set(EXERCICES.map((e) => e.slug));
    expect(slugsDuProgramme().filter((x) => !connus.has(x))).toEqual([]);
    for (const materiel of ['salle', 'halteres', 'corps'] as const) for (const n of [1, 2, 3, 4, 6]) expect(programme({ ...PROFIL_PAR_DEFAUT, materiel, joursParSemaine: n }).every((m) => m.lignes.length >= 3)).toBe(true);
  });
});
