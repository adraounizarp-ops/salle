import { describe, expect, it } from 'vitest';
import { cran } from '../src/data/coach';
import { forme } from '../src/data/forme';
import { JOURS_MONTRE, besoins } from '../src/data/nutrition';
import { fusionner, lireMaJournee } from '../src/data/sante';
import { PROFIL_PAR_DEFAUT, decaler, midi, type Jour } from '../src/data/suivi';

const ID = '2026-12-29';
const p = { ...PROFIL_PAR_DEFAUT, taille: 178, anneeNaissance: 1992, sexe: 'h' as const };
const nuit = (a: string, b: string) => lireMaJournee(`sommeil;Profond;${a};${b}`, midi(ID));

describe('ce que le contrôle 6 a trouvé', () => {
  it('refuse une nuit qui finit avant de commencer', () => {
    expect(nuit('2026-12-29T07:00:00+01:00', '2026-12-28T23:00:00+01:00').jours).toEqual([]);
    expect(nuit('2026-12-28T23:00:00+01:00', '2026-12-29T07:00:00+01:00').jours[0]).toMatchObject({ id: ID, sommeil: 480 });
  });

  it('garde une nuit corrigée à la main quand la montre la renvoie', () => {
    const recue = nuit('2026-12-28T23:00:00+01:00', '2026-12-29T07:00:00+01:00').jours[0];
    const corrigee: Jour = { id: ID, sommeil: 400, aLaMain: true, corrigee: true, recuLe: 0 };
    expect(fusionner(corrigee, recue)).toMatchObject({ sommeil: 400, aLaMain: true });
    expect(fusionner(corrigee, recue).segments).toBeUndefined();
    // Notée à la main faute de montre : la vraie mesure la remplace.
    expect(fusionner({ id: ID, sommeil: 400, aLaMain: true, recuLe: 0 }, recue).sommeil).toBe(480);
  });

  it('ne note pas une journée sans nuit', () => {
    const jours: Jour[] = Array.from({ length: 10 }, (_, i) => ({ id: decaler(ID, -i), ...(i ? { sommeil: 450 } : {}), vfc: 50 + i, poulsRepos: 58, recuLe: 0 }));
    expect(forme(jours, [], p, ID)).toBeNull();
    expect(forme(jours, [], p, decaler(ID, -1))).not.toBeNull();
  });

  it('attend cinq jours complets avant de croire la montre', () => {
    const de = (jours: number) => besoins(p, 75, 2026, { kcal: 2900, jours })!.origine;
    expect(de(JOURS_MONTRE - 1)).toMatch(/^Repos/);
    expect(de(JOURS_MONTRE)).toMatch(/montre/);
  });

  it('monte la presse par crans de 5 kg', () => {
    expect(cran('leg-press', 120)).toBe(5);
    expect(cran('leg-press', 60)).toBe(2.5);
  });
});
