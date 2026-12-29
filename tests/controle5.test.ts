import { describe, expect, it } from 'vitest';
import { bilan, progresser } from '../src/data/coach';
import { dette, endormissement, forme, heureDuCoucher } from '../src/data/forme';
import type { Modele, SeanceFaite } from '../src/data/modele';
import { programme, proposables } from '../src/data/programme';
import { JOUR, PROFIL_PAR_DEFAUT, decaler, midi, type Jour } from '../src/data/suivi';

const ID = '2026-06-15';
const p = { ...PROFIL_PAR_DEFAUT, lever: 420, besoinSommeil: 480 };
const faite = (date: number, slug: string, charge: number, reps: number[], version?: 'legere'): SeanceFaite => ({
  id: `s${date}`, modeleId: 'm', nom: 'x', date, dureeSec: 3000, ...(version ? { version } : {}),
  exercices: [{ slug, series: reps.map((r) => ({ reps: r, charge, echauffement: false, faite: true })) }],
});

describe('ce que le contrôle 5 a trouvé', () => {
  it('ne propose que des séances faisables avec le matériel', () => {
    const salle = programme({ ...p, materiel: 'salle' }), halteres = programme({ ...p, materiel: 'halteres' });
    const perso: Modele = { ...halteres[0], id: 'a-moi' };
    expect(proposables([...salle, ...halteres], { ...p, materiel: 'halteres' })).toEqual(halteres);
    expect(proposables([...salle, ...halteres, perso], { ...p, materiel: 'salle' })).toEqual([...salle, perso]);
    // Rien de faisable : mieux vaut proposer quelque chose que rien.
    expect(proposables(salle, { ...p, materiel: 'corps' })).toEqual(salle);
    for (const materiel of ['salle', 'halteres', 'corps'] as const) for (const joursParSemaine of [2, 3, 4]) {
      const x = { ...p, materiel, joursParSemaine };
      expect(proposables(programme(x), x)).toEqual(programme(x));
    }
  });

  it('ne recule pas après une séance légère', () => {
    const l = { slug: 'barbell-row', series: 4, reps: [6, 8] as [number, number], charge: 0, reposSec: 120 };
    expect(progresser(l, [faite(midi(ID), 'barbell-row', 55, [8, 8, 8], 'legere')])).toMatchObject({ charge: 55, vise: 8 });
  });

  it('garde la forme du matin après la séance du jour', () => {
    const jours: Jour[] = [{ id: ID, sommeil: 480, recuLe: 0 }];
    const soir = midi(ID) + 6 * 3_600_000;
    expect(forme(jours, [faite(soir - 3_600_000, 'squat', 100, Array(12).fill(5))], p, ID, soir)).toEqual(forme(jours, [], p, ID, soir));
    expect(forme(jours, [faite(midi(ID) - JOUR, 'squat', 100, Array(12).fill(5))], p, ID, soir)!.score).toBeLessThan(forme(jours, [], p, ID, soir)!.score);
  });

  it('ne compte pas dix minutes comme une dette, et avance le coucher par étapes', () => {
    expect(dette([0, 1, 2, 3].map((n) => ({ id: decaler(ID, -n), sommeil: 470, recuLe: 0 })), 480, ID).minutes).toBe(0);
    const nuits: Jour[] = [0, 1, 2, 3, 4].map((n) => { const debut = midi(decaler(ID, -n)) - 12 * 3_600_000 - 12 * 60_000; return { id: decaler(ID, -n), sommeil: 430, recuLe: 0, segments: [{ debut, fin: debut + 430 * 60_000, phase: 'leger' }] }; });
    expect(endormissement(nuits, ID)).toBe(1428); // 23 h 48
    expect(heureDuCoucher(p, 0, 1428)).toMatchObject({ palier: true, coucher: 1400, ideal: 1365 });
    expect(heureDuCoucher(p, 0, 1380)).toMatchObject({ palier: false, coucher: 1365 });
    // Après minuit, l'écart se compte toujours dans le bon sens.
    expect(heureDuCoucher(p, 0, 30)).toMatchObject({ palier: true, coucher: 0 });
  });

  it('ne reproche pas les séries que l’appli a retirées', () => {
    const m = programme({ ...p, materiel: 'salle' });
    const h = (v?: 'legere') => [1, 2, 3].map((n) => faite(Date.now() - n * JOUR, 'barbell-row', 55, [8, 8, 8], v));
    expect(bilan(h('legere'), m.slice(1, 2), 3, Date.now()).constats.some((c) => /^Dos/.test(c.titre))).toBe(false);
  });
});
