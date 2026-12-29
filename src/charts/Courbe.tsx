import { useState } from 'preact/hooks';
import { formatCharge, formatNombre } from '../data/metriques';
import './courbe.css';

export interface Point {
  etiquette: string;
  valeur: number;
}

interface Props {
  titre: string;
  points: Point[];
  /** Moyenne mobile, tracée en retrait : la tendance sous le bruit. */
  tendance?: number[];
  unite?: string;
  /** Ce que la courbe mesure, pour la légende. */
  serie?: string;
  /** Ce sur quoi porte la moyenne mobile : « séances », « relevés »… */
  pas?: string;
  /**
   * Garder la décimale. Un tonnage s'arrondit au kilo sans rien perdre ; un
   * poids de corps arrondi à 78 kg efface précisément ce qu'on vient regarder.
   */
  decimale?: boolean;
}

const L = 320;
const H = 150;
const MARGE = { haut: 14, bas: 22, gauche: 40, droite: 50 };

/** Deux à quatre graduations rondes entre deux valeurs. */
function graduations(bas: number, haut: number): number[] {
  const brut = (haut - bas) / 4 || 1;
  const p = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((k) => k * p).find((x) => x >= brut)!;
  const l: number[] = [];
  for (let v = Math.ceil(bas / pas) * pas; v <= haut; v += pas) l.push(Math.round(v * 100) / 100);
  return l;
}

/**
 * Courbe d'évolution. Un seul axe des ordonnées — jamais deux échelles sur un
 * même graphique. Le dernier point est étiqueté directement : c'est le chiffre
 * qu'on vient chercher, il ne doit pas demander un survol.
 */
export function Courbe({
  titre,
  points,
  tendance,
  unite = 'kg',
  serie = 'Tonnage',
  pas = 'séances',
  decimale = false,
}: Props) {
  const [survol, setSurvol] = useState<number | null>(null);
  const ecrire = decimale ? formatCharge : formatNombre;

  const valeurs = points.map((p) => p.valeur);
  const bas = Math.min(...valeurs) * 0.94;
  const haut = Math.max(...valeurs) * 1.04;

  const x = (i: number) =>
    MARGE.gauche + (i / Math.max(1, points.length - 1)) * (L - MARGE.gauche - MARGE.droite);
  const y = (v: number) => MARGE.haut + (1 - (v - bas) / (haut - bas)) * (H - MARGE.haut - MARGE.bas);

  const chemin = (vs: number[]) => vs.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(v)}`).join(' ');

  const dernier = points.length - 1;
  const actif = survol ?? dernier;

  return (
    <figure class="courbe">
      <figcaption class="courbe__tete">
        <h3 class="courbe__titre">{titre}</h3>
        <ul class="courbe__legende">
          <li>
            <span class="courbe__puce" style={{ background: 'var(--serie-1)' }} /> {serie}
          </li>
          {tendance && (
            <li>
              <span class="courbe__puce courbe__puce--tendance" /> Moyenne 3 {pas}
            </li>
          )}
        </ul>
      </figcaption>

      <svg
        viewBox={`0 0 ${L} ${H}`}
        class="courbe__toile"
        role="img"
        aria-label={`${titre} : de ${ecrire(valeurs[0])} à ${ecrire(valeurs[dernier])} ${unite}`}
        onPointerLeave={() => setSurvol(null)}
        onPointerMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * L;
          let plus = 0;
          points.forEach((_, i) => {
            if (Math.abs(x(i) - px) < Math.abs(x(plus) - px)) plus = i;
          });
          setSurvol(plus);
        }}
      >
        {graduations(bas, haut).map((v) => (
          <g key={v}>
            <line class="courbe__grille" x1={MARGE.gauche} x2={L - MARGE.droite} y1={y(v)} y2={y(v)} />
            <text class="courbe__abscisse" x={MARGE.gauche - 6} y={y(v) + 3} text-anchor="end">{ecrire(v)}</text>
          </g>
        ))}
        <line class="courbe__base" x1={MARGE.gauche} x2={L - MARGE.droite} y1={H - MARGE.bas} y2={H - MARGE.bas} />

        {tendance && <path class="courbe__tendance" d={chemin(tendance)} />}
        <path class="courbe__trace" d={chemin(valeurs)} />

        <line class="courbe__reticule" x1={x(actif)} x2={x(actif)} y1={MARGE.haut - 6} y2={H - MARGE.bas} />
        <circle class="courbe__point" cx={x(actif)} cy={y(valeurs[actif])} r="5" />

        <text class="courbe__valeur donnee" x={L - MARGE.droite + 8} y={y(valeurs[actif]) + 4}>
          {ecrire(valeurs[actif])}
        </text>

        {/* La première étiquette reste visible : sans elle, on lit « où j'en
            suis » sans savoir « depuis quand ». */}
        {actif !== 0 && (
          <text class="courbe__abscisse courbe__abscisse--depart" x={MARGE.gauche} y={H - 6}>
            {points[0].etiquette}
          </text>
        )}
        <text class="courbe__abscisse" x={x(actif)} y={H - 6} text-anchor="middle">
          {points[actif].etiquette}
        </text>
      </svg>
    </figure>
  );
}
