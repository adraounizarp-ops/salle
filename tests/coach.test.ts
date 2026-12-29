import { describe, expect, it } from 'vitest';
import { bilan, bloque, choisirModele, debloquer, effets, progresser, proposer, repli } from '../src/data/coach';
import { MODELES_DE_DEPART } from '../src/data/demarrage';
import { programme, slugsDuProgramme } from '../src/data/programme';
import { EXERCICES, type LigneModele, type SeanceFaite } from '../src/data/modele';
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
    expect(progresser({ ...l, slug: 'bicep-curl' }, [s(3, 12, [8, 8, 8], undefined, 'bicep-curl')]).charge).toBe(14);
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
    expect(repli('lateral-raise', 2)).toBeNull();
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
    expect(bilan(h, MODELES_DE_DEPART, 3, M).constats.some((c) => c.detail.includes('3 séances sans progrès'))).toBe(true);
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
