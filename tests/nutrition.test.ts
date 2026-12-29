import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EVIDENTS, besoins, chercher, codeValide, depenseRepos, doser, habituels, indexer, pieces, portionCiqual, portionOff, totaux, type LigneAliment } from '../src/data/nutrition';
import { PROFIL_PAR_DEFAUT, type Repas } from '../src/data/suivi';

const profil = { ...PROFIL_PAR_DEFAUT, sexe: 'h' as const, anneeNaissance: 1996, taille: 180, joursParSemaine: 3 };
const lignes = (JSON.parse(readFileSync('public/aliments.json', 'utf8')) as { aliments: LigneAliment[] }).aliments;
const table = indexer(lignes);

describe('besoins', () => {
  it('Mifflin-St Jeor : 80 kg, 180 cm, 30 ans, homme = 1 780 kcal', () => {
    expect(depenseRepos(profil, 80, 2026)).toBe(1780);
    expect(depenseRepos({ ...profil, sexe: 'f' }, 80, 2026)).toBe(1614);
  });
  it('sans poids ou profil incomplet : rien, plutôt qu’un chiffre faux', () => {
    expect(besoins(profil, undefined, 2026)).toBeNull();
    expect(besoins({ ...profil, taille: undefined }, 80, 2026)).toBeNull();
  });
  it('les macros font bien le total, et la montre l’emporte dès 3 jours', () => {
    const b = besoins(profil, 80, 2026)!;
    expect(Math.abs(b.p * 4 + b.g * 4 + b.l * 9 - b.kcal)).toBeLessThan(6);
    expect(b.p).toBe(128);
    expect(besoins(profil, 80, 2026, { kcal: 2900, jours: 5 })!.depense).toBe(2900);
    expect(besoins(profil, 80, 2026, { kcal: 2900, jours: 2 })!.depense).toBe(b.depense);
  });
  it('en perte, ne descend jamais sous la dépense au repos', () => {
    const b = besoins({ ...profil, objectif: 'perte', joursParSemaine: 0 }, 80, 2026, { kcal: 1800, jours: 5 })!;
    expect(b.kcal).toBeGreaterThanOrEqual(b.repos);
  });
});

describe('aliments', () => {
  it('trouve ce qu’on tape, accents et pluriels compris', () => {
    for (const [q, motif] of [['oeufs', /^Oeuf/], ['œuf dur', /oeuf.*dur/i], ['banane', /^Banane/], ['riz blanc cuit', /^Riz blanc, cuit/], ['pates cuites', /^Pâtes/], ['flocons avoine', /^Flocons d'avoine/], ['yaourt', /^Yaourt/], ['blanc de poulet', /poulet/i]] as [string, RegExp][]) {
      expect(chercher(table, q)[0]?.[1] ?? 'rien pour ' + q).toMatch(motif);
    }
    expect(chercher(table, 'x')).toEqual([]);
    expect(chercher(table, 'zzzz')).toEqual([]);
  });
  it('dose et additionne', () => {
    const riz = lignes.find((x) => x[1] === 'Riz blanc, cuit, sans sel ajouté')!;
    const p = portionCiqual(riz, 200);
    expect(p.kcal).toBe(310);
    expect(doser(p, 100).kcal).toBe(155);
    const t = totaux([p, { nom: 'x', grammes: 0, kcal: 300, source: 'main' }]);
    expect(t).toMatchObject({ kcal: 610, incomplet: true, marge: Math.round(Math.hypot(31, 60)) });
    expect(totaux([])).toMatchObject({ kcal: 0, marge: 0 });
  });
  it('propose d’abord les repas fréquents à cette heure', () => {
    const r = (id: string, nom: string, h: number): Repas => ({ id, jour: '2026-12-20', nom, date: new Date(2026, 11, 20, h).getTime(), portions: [{ nom, grammes: 100, kcal: 100, source: 'main' }] });
    const l = [r('1', 'Skyr', 8), r('2', 'Skyr', 8), r('3', 'Riz', 13), r('4', 'Riz', 13), r('5', 'Pomme', 13)];
    expect(habituels(l, new Date(2026, 11, 29, 13).getTime()).map((h) => h.nom)).toEqual(['Riz', 'Pomme', 'Skyr']);
    expect(habituels(l, new Date(2026, 11, 29, 8).getTime())[0]).toMatchObject({ nom: 'Skyr', fois: 2 });
  });
});

describe('les mots de tous les jours', () => {
  const noms = new Set(lignes.map((l) => l[1]));
  const premier = (q: string) => chercher(table, q)[0]?.[1];
  it('chaque raccourci désigne une vraie ligne de la table', () => {
    expect(Object.values(EVIDENTS).flat().filter((n) => !noms.has(n))).toEqual([]);
  });
  it('un mot simple donne l’aliment simple', () => {
    expect(premier('pâtes')).toContain('Pâtes sèches');
    expect(premier('banane')).toContain('chair');
    expect(premier('café')).toContain('prêt à boire');
    expect(premier('poulet')).toContain('filet');
    expect(premier('œufs')).toBe('Oeuf dur');
    expect(premier('skyr')).toContain('protéines');
    expect(premier('pommes de terre')).toContain('cuite');
  });
  it('un œuf se compte à la pièce', () => {
    expect(pieces('Oeuf dur')[1]).toEqual({ nom: '2 œufs', g: 100 });
    expect(pieces('Pomme de terre, cuite (aliment moyen)')).toEqual([]);
  });
});

describe('code-barres', () => {
  it('vérifie la clé', () => {
    expect(codeValide('3017620422003')).toBe(true);
    expect(codeValide('3017620422004')).toBe(false);
    expect(codeValide('96385074')).toBe(true);
    expect(codeValide('abc')).toBe(false);
  });
  it('lit une fiche, convertit les kJ, refuse une fiche sans calories', () => {
    const f = portionOff({ status: 1, product: { product_name_fr: 'Pâte à tartiner', brands: 'Marque, Autre', serving_quantity: '15', nutriments: { 'energy-kcal_100g': 539, proteins_100g: 6.3, carbohydrates_100g: 57.5, fat_100g: 30.9 } } });
    expect(f).toMatchObject({ parPortion: 15, portion: { nom: 'Pâte à tartiner, Marque', kcal: 539, p: 6.3 } });
    expect(portionOff({ product: { product_name: 'Eau', nutriments: { energy_100g: 418.4 } } }).portion.kcal).toBe(100);
    expect(() => portionOff({ product: { product_name: 'X', nutriments: {} } })).toThrow('incomplète');
    expect(() => portionOff({ status: 0 })).toThrow('inconnu');
  });
});
