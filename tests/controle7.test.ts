import { describe, expect, it } from 'vitest';
import { proteinesPossibles, surLePot } from '../src/data/nutrition';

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
});
