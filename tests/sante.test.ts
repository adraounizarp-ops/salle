import { describe, expect, it } from 'vitest';
import { fusionner, lireDate, lireMaJournee, lireNombre, lirePhase } from '../src/data/sante';

const MAINTENANT = new Date(2026, 11, 29, 8, 0).getTime();
const NUIT = `SALLE 1
sommeil;Léger;2026-12-28T23:48:00+01:00;2026-12-29T00:20:00+01:00
sommeil;Profond;2026-12-29T00:20:00+01:00;2026-12-29T01:10:00+01:00
sommeil;Éveillé;2026-12-29T01:10:00+01:00;2026-12-29T01:16:00+01:00
sommeil;Paradoxal;2026-12-29T01:16:00+01:00;2026-12-29T02:00:00+01:00
vfc;50;2026-12-28T23:55:00+01:00
vfc;60,5 ms;2026-12-29T01:30:00+01:00
vfc;20;2026-12-29T07:40:00+01:00
repos;56 battements/min;2026-12-29T06:00:00+01:00
pouls;60;2026-12-29T07:01:00+01:00
pouls;64;2026-12-29T07:03:00+01:00
pas;1 234;2026-12-29T07:30:00+01:00
poids;74,6 kg;2026-12-29T07:10:00+01:00`;

describe('dates et nombres écrits par un iPhone français', () => {
  const attendu = new Date(2026, 11, 29, 7, 12).getTime();
  it.each(['2026-12-29T07:12:00+01:00', '2026-12-29T06:12:00Z', '2026-12-29 07:12', '29/12/2026 07:12', '29/12/2026 à 07:12', '29 déc. 2026 à 07:12', '29 décembre 2026 07:12:00', 'mar. 29 déc. 2026 à 07:12'])('%s', (s) => {
    expect(lireDate(s)).toBe(attendu);
  });
  it('refuse une date impossible', () => {
    expect(lireDate('31/02/2026 10:00')).toBeNull();
    expect(lireDate('demain')).toBeNull();
  });
  it('une date seule reste au bon jour, pas à l’heure de Londres', () => {
    expect(new Date(lireDate('2026-12-29')!).getDate()).toBe(29);
  });
  it('lit les nombres', () => {
    expect(lireNombre('52,3 ms')).toBe(52.3);
    expect(lireNombre('1 234')).toBe(1234);
    expect(lireNombre('12 345,5 kcal')).toBe(12345.5);
    expect(lireNombre('Profond')).toBeNull();
  });
  it('lit les phases en français et en anglais', () => {
    expect(['Profond', 'Deep', 'Paradoxal', 'REM', 'Léger', 'Core', 'Essentiel', 'Éveillé', 'Awake', 'Au lit', 'Endormi'].map(lirePhase)).toEqual(['profond', 'profond', 'paradoxal', 'paradoxal', 'leger', 'leger', 'leger', 'eveil', 'eveil', 'lit', 'sommeil']);
  });
});

describe('lireMaJournee', () => {
  const r = lireMaJournee(NUIT, MAINTENANT);
  const j = r.jours.find((x) => x.id === '2026-12-29')!;

  it('range la nuit sur le jour du réveil, sans compter l’éveil', () => {
    expect(j.sommeil).toBe(32 + 50 + 44);
    expect(j.segments).toHaveLength(4);
  });
  it('garde la VFC de la nuit, celle de 23 h 55 comprise, et laisse celle du matin', () => {
    expect(j.vfcN).toBe(2);
    expect(j.vfc).toBeCloseTo(Math.sqrt(50 * 60.5), 0);
  });
  it('lit le reste', () => {
    expect(j.poulsRepos).toBe(56);
    expect(j.pouls).toEqual([[420, 62]]);
    expect(j.pas).toBe(1234);
    expect(r.poids[0].valeur).toBe(74.6);
    expect(r.ignorees).toHaveLength(0);
  });
  it('un texte vide ou étranger ne casse rien', () => {
    expect(lireMaJournee('', MAINTENANT).jours).toEqual([]);
    const x = lireMaJournee('Bonjour maman\nrdv 18h', MAINTENANT);
    expect(x.jours).toEqual([]);
    expect(x.ignorees).toHaveLength(2);
  });
  it('un texte abîmé garde les bonnes lignes et explique les autres', () => {
    const x = lireMaJournee('vfc;9999;2026-12-29T03:00\nvfc;48;2026-12-29T03:00\npouls;;2026-12-29T03:00\nrepos;55\nvfc;50;2031-01-01T03:00\nsommeil;Bidule;2026-12-29T01:00;2026-12-29T02:00', MAINTENANT);
    expect(x.lues).toBe(1);
    expect(x.ignorees.map((i) => i.raison)).toEqual(['valeur impossible', 'valeur illisible', 'date illisible', 'date hors limites', 'phase de sommeil inconnue']);
  });
  it('deux appareils qui décrivent la même heure ne comptent pas double', () => {
    const x = lireMaJournee('sommeil;Endormi;2026-12-29T00:00;2026-12-29T06:00\nsommeil;Profond;2026-12-29T00:00;2026-12-29T03:00\nsommeil;Léger;2026-12-29T02:00;2026-12-29T06:00', MAINTENANT);
    expect(x.jours[0].sommeil).toBe(360);
  });
  it('reçu deux fois, le même texte ne change rien', () => {
    const deux = fusionner(j, lireMaJournee(NUIT, MAINTENANT).jours.find((x) => x.id === j.id)!);
    expect(deux).toEqual(j);
    expect(lireMaJournee(NUIT + '\n' + NUIT, MAINTENANT).jours.find((x) => x.id === j.id)).toEqual(j);
  });
  it('un envoi partiel n’efface pas les pas déjà reçus', () => {
    expect(fusionner({ id: 'a', recuLe: 1, pas: 9000 }, { id: 'a', recuLe: 2, pas: 300 }).pas).toBe(9000);
  });
  it('une nuit mesurée remplace une nuit saisie à la main', () => {
    const x = fusionner({ id: j.id, recuLe: 1, sommeil: 400, aLaMain: true }, j);
    expect(x.sommeil).toBe(126);
    expect(x.aLaMain).toBeUndefined();
  });
});
