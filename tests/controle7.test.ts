import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bilan, progresser, proposer } from '../src/data/coach';
import { forme, heureDuCoucher } from '../src/data/forme';
import type { SeanceFaite } from '../src/data/modele';
import { chercher, duJour, habituels, indexer, proteinesPossibles, surLePot, uneFaute, type LigneAliment } from '../src/data/nutrition';
import { fusionner, lireMaJournee } from '../src/data/sante';
import { courbeEnergie, courbeStress, moyenneStress } from '../src/data/stress';
import { PROFIL_PAR_DEFAUT, decaler, midi, type Jour, type Repas } from '../src/data/suivi';

const ID = '2026-12-29';
const T = midi(ID);

describe('ce que le contrôle 7 a trouvé', () => {
  it('renvoie au pot pour les poudres de protéines, pas pour le reste', () => {
    for (const m of ['whey', 'Whey vanille', 'protéine en poudre', 'barre protéinée', 'créatine', 'caséine']) expect(surLePot(m), m).toBe(true);
    for (const m of ['fromage blanc', 'protéine de soja', 'barre céréalière', 'poulet']) expect(surLePot(m), m).toBe(false);
  });

  it('refuse plus de protéines que les calories ne le permettent', () => {
    expect(proteinesPossibles(650, 200)).toBe(false);
    expect(proteinesPossibles(650, 60)).toBe(true);
    // Blanc de poulet : presque tout vient des protéines, l'arrondi ne doit pas le bloquer.
    expect(proteinesPossibles(110, 25)).toBe(true);
    expect(proteinesPossibles(10, 3)).toBe(true);
  });

  const table = indexer((JSON.parse(readFileSync('public/aliments.json', 'utf8')) as { aliments: LigneAliment[] }).aliments);
  const premier = (q: string) => chercher(table, q)[0]?.[1];

  it('trouve malgré une faute, une marque ou deux aliments d’un coup', () => {
    expect(premier('beure')).toMatch(/^Beurre/);
    expect(premier('pouelt')).toMatch(/^Poulet/);
    expect(premier('coca')).toBe('Cola, sucré');
    expect(premier('nutella')).toMatch(/^Pâte à tartiner/);
    const deux = chercher(table, 'riz poulet').slice(0, 2).map((a) => a[1]);
    expect(deux[0]).toMatch(/^Riz/);
    expect(deux[1]).toMatch(/^Poulet/);
    expect(chercher(table, 'xqzt')).toEqual([]);
    expect([uneFaute('beure', 'beurre'), uneFaute('riz', 'riz'), uneFaute('pain', 'peine')]).toEqual([true, false, false]);
  });

  it('range les repas dans l’ordre de la journée et propose le déjeuner à midi', () => {
    const r = (nom: string, h: number, jour = ID): Repas => ({ id: nom + jour, jour, date: midi(jour) + (h - 12) * 3_600_000, nom, portions: [{ nom, grammes: 0, kcal: 500, source: 'main' }] });
    expect(duJour([r('Dîner', 8), r('Petit-déjeuner', 9), r('Déjeuner', 10)], ID).map((x) => x.nom)).toEqual(['Petit-déjeuner', 'Déjeuner', 'Dîner']);
    const passes = Array.from({ length: 8 }, (_, i) => decaler(ID, -i - 1));
    const l = [...passes.map((j) => r('Collation', 16.5, j)), ...passes.slice(0, 5).map((j) => r('Déjeuner', 12.5, j))];
    expect(habituels(l, T + 40 * 60_000)[0].nom).toBe('Déjeuner');
  });

  it('garde la mesure de la montre sous une nuit corrigée', () => {
    const recue = lireMaJournee('sommeil;Profond;2026-12-28T23:00:00+01:00;2026-12-29T07:00:00+01:00', T).jours[0];
    const j = fusionner({ id: ID, sommeil: 400, aLaMain: true, corrigee: true, recuLe: 0 }, recue);
    expect(j).toMatchObject({ sommeil: 400, corrigee: true, mesure: { sommeil: 480 } });
    expect(j.segments).toBeUndefined();
  });

  it('avance le coucher comme la règle écrite : un quart d’heure par heure entière', () => {
    expect([40, 60, 90, 120, 300].map((m) => heureDuCoucher(PROFIL_PAR_DEFAUT, m).avance)).toEqual([0, 15, 15, 30, 30]);
  });

  it('fait payer le sport en énergie, et ne moyenne pas un relevé seul', () => {
    const fin = (s: { minute: number; series: number; minutes?: number }[]) => courbeEnergie(80, 420, 1200, [], s).at(-1)!.energie;
    expect(fin([]) - fin([{ minute: 1080, series: 0, minutes: 90 }])).toBe(9);
    expect(moyenneStress([{ minute: 420, stress: 13 }])).toBeNull();
    expect(moyenneStress([10, 20, 30].map((stress, i) => ({ minute: i * 30, stress })))).toBe(20);
  });

  it('compare le pouls à l’habitude, pas au réveil d’une mauvaise nuit', () => {
    const j: Jour = { id: ID, poulsRepos: 63, pouls: [[600, 88]], recuLe: 0 };
    const p = { ...PROFIL_PAR_DEFAUT, anneeNaissance: 1994 };
    expect(courbeStress(j, p, 53, 2026)[0].stress).toBeGreaterThan(courbeStress(j, p, undefined, 2026)[0].stress);
  });

  const seance = (slug: string, reps: number[], charge = 0, date = T - 3 * 86_400_000): SeanceFaite =>
    ({ id: `s${date}`, modeleId: null, nom: 'Essai', date, dureeSec: 3600, exercices: [{ slug, series: reps.map((x) => ({ reps: x, charge, echauffement: false, faite: true })) }] });

  it('ne juge pas un gainage sur sa série ratée', () => {
    expect(progresser({ slug: 'plank', series: 3, reps: [30, 60], charge: 0, reposSec: 60 }, [seance('plank', [60, 5, 60])]).raison).toMatch(/^60\ss la dernière fois : vise 65\ss\.$/);
  });

  it('parle de repos quand la forme est très basse, pas après une séance déjà faite', () => {
    const m = { id: 'm', nom: 'Jambes', favorite: false, lignes: [{ slug: 'bench-press', series: 3, reps: [8, 12] as [number, number], charge: 60, reposSec: 120 }] };
    const f = { ...forme([{ id: ID, sommeil: 200, recuLe: 0 }], [], PROFIL_PAR_DEFAUT, ID, T)!, score: 23, marge: 14 };
    expect(proposer(m, [], 'legere', f, T)!.raison).toMatch(/Te reposer est aussi un bon choix/);
    const faite = seance('bench-press', [8, 8, 8], 60, T - 3_600_000);
    expect(proposer(m, [faite], 'prevue', { ...f, score: 65 }, T, 0.3)!.raison).not.toMatch(/reposer/);
  });

  it('compte sur sept jours glissants et le dit', () => {
    expect(bilan([seance('plank', [60])], [], 1, T).titre).toMatch(/en 7 jours$/);
  });
});
