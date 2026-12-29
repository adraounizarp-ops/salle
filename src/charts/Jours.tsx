import { useState } from 'preact/hooks';
import { dateLongue } from '../data/selection';
import { midi } from '../data/suivi';
import './graphiques.css';

interface Props {
  titre: string;
  /** Un jour sans donnée reste vide : il ne vaut pas zéro. */
  points: { id: string; valeur: number | null }[];
  ecrire: (v: number) => string;
  max: number;
  /** Le repère blanc : ton besoin, ton habitude. */
  reference?: number | null;
  libelleReference?: string;
}

const L = 320, H = 132, BAS = 20, HAUT = 8;
const INITIALES = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

/** Une barre par jour. On touche une barre pour lire sa valeur. */
export function Jours({ titre, points, ecrire, max, reference, libelleReference }: Props) {
  const dernier = points.map((p) => p.valeur !== null).lastIndexOf(true);
  const [choisi, setChoisi] = useState<number | null>(null);
  const i = choisi ?? dernier;
  const pas = L / points.length;
  const y = (v: number) => HAUT + (1 - Math.min(1, v / max)) * (H - BAS - HAUT);
  const p = points[i];

  return (
    <figure class="graphique">
      <figcaption class="graphique__tete">
        <span class="bloc__titre">{titre}</span>
        {p && <span class="graphique__lu donnee">{dateLongue(new Date(midi(p.id)))} : {p.valeur === null ? 'rien reçu' : ecrire(p.valeur)}</span>}
      </figcaption>
      <svg
        viewBox={`0 0 ${L} ${H}`}
        role="img"
        aria-label={`${titre}, ${points.length} jours. ${p && p.valeur !== null ? `Dernier : ${ecrire(p.valeur)}.` : ''}`}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setChoisi(Math.max(0, Math.min(points.length - 1, Math.floor(((e.clientX - r.left) / r.width) * points.length))));
        }}
      >
        {points.map((q, k) => (
          <g key={q.id}>
            <rect class="graphique__zone" x={k * pas} y={0} width={pas} height={H} />
            {q.valeur === null
              ? <rect class="graphique__vide" x={k * pas + pas * 0.2} y={H - BAS - 2} width={pas * 0.6} height={2} />
              : <path class="graphique__barre" data-choisi={k === i} data-bas={k === i && reference && q.valeur < reference * 0.85 ? 'true' : undefined} d={barre(k * pas + pas * 0.2, y(q.valeur), pas * 0.6, H - BAS)} />}
            <text class="graphique__axe" data-choisi={k === i} x={(k + 0.5) * pas} y={H - 5} text-anchor="middle">{INITIALES[new Date(midi(q.id)).getDay()]}</text>
          </g>
        ))}
        {reference ? <line class="graphique__repere" x1={0} x2={L} y1={y(reference)} y2={y(reference)} /> : null}
      </svg>
      {reference && libelleReference ? <p class="graphique__legende"><span /> {libelleReference} : {ecrire(reference)}</p> : null}
    </figure>
  );
}

/** Une colonne au sommet arrondi, posée sur la ligne de base. */
function barre(x: number, haut: number, l: number, bas: number): string {
  const r = Math.min(3, l / 2, Math.max(0, bas - haut));
  return `M${x},${bas}V${haut + r}Q${x},${haut} ${x + r},${haut}H${x + l - r}Q${x + l},${haut} ${x + l},${haut + r}V${bas}Z`;
}
