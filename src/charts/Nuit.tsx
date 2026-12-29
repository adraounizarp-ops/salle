import { heures, horloge, minuteDuJour, type Phase, type SegmentSommeil } from '../data/suivi';
import './graphiques.css';

const LIGNES: { phase: Phase; nom: string; couleur: string }[] = [
  { phase: 'eveil', nom: 'Éveil', couleur: 'var(--gris-sourd)' },
  { phase: 'paradoxal', nom: 'Paradoxal', couleur: 'var(--vert-1)' },
  { phase: 'leger', nom: 'Léger', couleur: 'var(--vert-3)' },
  { phase: 'profond', nom: 'Profond', couleur: 'var(--vert-5)' },
];
const L = 320, RANG = 26;

/** La nuit, phase par phase : une ligne par phase, le temps de gauche à droite. */
export function Nuit({ segments }: { segments: SegmentSommeil[] }) {
  // Une montre ancienne ne donne pas les phases : une seule ligne « Sommeil ».
  const lignes = segments.some((s) => s.phase === 'sommeil') ? [LIGNES[0], { phase: 'sommeil' as Phase, nom: 'Sommeil', couleur: 'var(--vert-3)' }] : LIGNES;
  const debut = Math.min(...segments.map((s) => s.debut));
  const fin = Math.max(...segments.map((s) => s.fin));
  const x = (t: number) => ((t - debut) / (fin - debut)) * L;
  const total = (p: Phase) => segments.filter((s) => s.phase === p).reduce((t, s) => t + (s.fin - s.debut) / 60_000, 0);
  const H = lignes.length * RANG;

  return (
    <figure class="graphique">
      <svg viewBox={`0 0 ${L} ${H}`} role="img" aria-label={`Nuit de ${horloge(minuteDuJour(debut))} à ${horloge(minuteDuJour(fin))}`}>
        {lignes.map((l, k) => <line key={l.phase} class="graphique__grille" x1={0} x2={L} y1={k * RANG + RANG / 2} y2={k * RANG + RANG / 2} />)}
        {segments.map((s, k) => {
          const r = lignes.findIndex((l) => l.phase === s.phase);
          return r < 0 ? null : <rect key={k} x={x(s.debut)} y={r * RANG + 5} width={Math.max(1.5, x(s.fin) - x(s.debut) - 1)} height={RANG - 10} rx={3} fill={lignes[r].couleur} />;
        })}
      </svg>
      <div class="graphique__bornes donnee"><span>{horloge(minuteDuJour(debut))}</span><span>{horloge(minuteDuJour(fin))}</span></div>
      <ul class="phases">
        {lignes.map((l) => (
          <li key={l.phase}>
            <span class="puce" style={{ background: l.couleur }} />
            <span>{l.nom}</span>
            <strong class="donnee">{heures(total(l.phase))}</strong>
          </li>
        ))}
      </ul>
    </figure>
  );
}
