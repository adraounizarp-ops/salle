import { describe, expect, it } from 'vitest';
import { dette, forme, heureDuCoucher, recuperation } from '../src/data/forme';
import { courbeEnergie, courbeStress } from '../src/data/stress';
import { PROFIL_PAR_DEFAUT, decaler, horloge, midi, type Jour } from '../src/data/suivi';
import type { SeanceFaite } from '../src/data/modele';

const ID = '2026-12-29';
const profil = { ...PROFIL_PAR_DEFAUT, besoinSommeil: 480, lever: 420 };
const nuits = (n: number): Jour[] => Array.from({ length: n }, (_, i) => ({ id: decaler(ID, i - n), sommeil: 450, vfc: 48 + (i % 3) * 2, vfcN: 8, poulsRepos: 57 + (i % 3), recuLe: 0 }));
const auj = (x: Partial<Jour>): Jour => ({ id: ID, recuLe: 0, ...x });
const seance = (h: number, slug: string, series: number): SeanceFaite => ({ id: 'x' + h, modeleId: null, nom: 'x', date: midi(ID) - h * 3_600_000, dureeSec: 3600, exercices: [{ slug, series: Array.from({ length: series }, () => ({ reps: 8, charge: 50, echauffement: false, faite: true })) }] });

describe('forme', () => {
  it('aucune donnée : pas de score', () => {
    expect(forme([], [], profil, ID)).toBeNull();
    expect(forme([auj({ pas: 3000 })], [], profil, ID)).toBeNull();
  });
  it('une seule nuit : un score, une grande marge, et ce qui manque est dit', () => {
    const f = forme([auj({ sommeil: 480, vfc: 50, poulsRepos: 57 })], [], profil, ID)!;
    expect(f.score).toBe(100);
    expect(f.parts.map((p) => p.cle)).toEqual(['sommeil', 'muscles']);
    expect(f.manques.map((m) => m.message)).toEqual(['Encore 5 nuits pour connaître ton habitude', 'Encore 5 nuits pour connaître ton habitude']);
    expect(f.marge).toBeGreaterThan(10);
  });
  it('un jour habituel : 20/30 en VFC et 10/15 en pouls', () => {
    const f = forme([...nuits(30), auj({ sommeil: 480, vfc: 50, vfcN: 9, poulsRepos: 58 })], [], profil, ID)!;
    const p = Object.fromEntries(f.parts.map((x) => [x.cle, x.points]));
    expect(p.sommeil).toBe(40);
    expect(p.vfc).toBeCloseTo(20, 0);
    expect(p.pouls).toBeCloseTo(10, 0);
    expect(p.muscles).toBe(15);
    expect(f.score).toBe(Math.round(f.parts.reduce((t, x) => t + x.points, 0)));
    expect(f.marge).toBeLessThan(8);
  });
  it('une mauvaise nuit fait baisser le score', () => {
    const bon = forme([...nuits(30), auj({ sommeil: 470, vfc: 52, poulsRepos: 57 })], [], profil, ID)!;
    const mauvais = forme([...nuits(30), auj({ sommeil: 290, vfc: 36, poulsRepos: 65 })], [], profil, ID)!;
    expect(mauvais.score).toBeLessThan(50);
    expect(bon.score - mauvais.score).toBeGreaterThan(30);
  });
  it('reste entre 0 et 100 avec des valeurs extrêmes', () => {
    for (const x of [{ sommeil: 0, vfc: 5, poulsRepos: 130 }, { sommeil: 1200, vfc: 300, poulsRepos: 30 }]) {
      const f = forme([...nuits(10), auj(x)], [seance(1, 'squat', 60)], profil, ID)!;
      expect(f.score).toBeGreaterThanOrEqual(0);
      expect(f.score).toBeLessThanOrEqual(100);
    }
  });
});

describe('ce que le contrôle 3 a trouvé', () => {
  it('la somme des parts affichées donne le score', () => {
    const f = forme([...nuits(20), auj({ sommeil: 407, vfc: 49.3, vfcN: 7, poulsRepos: 58 })], [seance(20, 'squat', 9)], profil, ID)!;
    expect(Math.round(f.parts.reduce((t, p) => t + Number(p.points.toFixed(1)), 0))).toBe(f.score);
  });
  it('on ne se couche pas à la même heure avec 6 h 40 de retard', () => {
    expect(heureDuCoucher(profil).coucher - heureDuCoucher(profil, 400).coucher).toBe(60);
    expect(heureDuCoucher(profil, 59).avance).toBe(0);
    expect(heureDuCoucher(profil, 120).avance).toBe(30);
  });
});

describe('muscles, sommeil, stress', () => {
  it('un groupe travaillé hier est fatigué, plus rien après 72 h', () => {
    expect(recuperation([seance(24, 'squat', 9)], midi(ID)).get('jambes')!.part).toBeCloseTo(0.5, 5);
    expect(recuperation([seance(73, 'squat', 9)], midi(ID)).get('jambes')!.part).toBe(1);
    expect(recuperation([seance(24, 'squat', 9)], midi(ID)).get('dos')!.part).toBe(1);
  });
  it('dette et heure du coucher', () => {
    expect(dette([auj({ sommeil: 420 }), { id: decaler(ID, -1), sommeil: 510, recuLe: 0 }], 480, ID)).toEqual({ minutes: 30, nuits: 2 });
    const c = heureDuCoucher(profil);
    expect(horloge(c.coucher)).toBe('22\u00a0h\u00a045');
    expect(horloge(c.dernierCafe)).toBe('14\u00a0h');
  });
  it('l’effort n’est pas du stress', () => {
    const c = courbeStress(auj({ poulsRepos: 60, pouls: [[600, 60], [605, 84], [900, 170]] }), { ...profil, anneeNaissance: 1996 }, undefined, 2026);
    expect(c).toHaveLength(1);
    expect(c[0].stress).toBeGreaterThan(0);
    expect(courbeStress(auj({ pouls: [[600, 60]] }), profil, undefined, 2026)).toEqual([]);
  });
  it('l’énergie baisse, plus vite après une séance, et ne passe pas sous 5', () => {
    const sans = courbeEnergie(80, 420, 1200, [], []);
    const avec = courbeEnergie(80, 420, 1200, [], [{ minute: 1080, series: 18 }]);
    expect(sans[0]).toEqual({ minute: 420, energie: 80 });
    expect(avec.at(-1)!.energie).toBe(sans.at(-1)!.energie - 9);
    expect(courbeEnergie(20, 0, 1435, [], []).at(-1)!.energie).toBe(5);
  });
});
