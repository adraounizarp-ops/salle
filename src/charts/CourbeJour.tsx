import { useState } from 'preact/hooks';
import { borner, horloge } from '../data/suivi';
import './graphiques.css';

interface Props {
  titre: string;
  points: { minute: number; valeur: number }[];
  /** Un mot sur la valeur lue : « calme », « 62 sur 100 ». */
  ecrire: (v: number) => string;
  debut: number;
  fin: number;
}

const L = 320, H = 150, BAS = 20, HAUT = 8, GAUCHE = 26;

/** Une journée, de 0 à 100. On glisse le doigt pour lire une heure. */
export function CourbeJour({ titre, points, ecrire, debut, fin }: Props) {
  const [choisi, setChoisi] = useState<number | null>(null);
  const x = (m: number) => GAUCHE + ((m - debut) / Math.max(60, fin - debut)) * (L - GAUCHE - 6);
  const y = (v: number) => HAUT + (1 - v / 100) * (H - BAS - HAUT);
  const i = borner(choisi ?? points.length - 1, 0, points.length - 1);
  const p = points[i];

  // Un trou de plus d'une heure n'est pas relié : on ne dessine pas ce qu'on n'a pas mesuré.
  const trace = points.map((q, k) => `${k === 0 || q.minute - points[k - 1].minute > 60 ? 'M' : 'L'}${x(q.minute)},${y(q.valeur)}`).join('');
  const lire = (e: PointerEvent & { currentTarget: SVGSVGElement }) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * L;
    let plus = 0;
    points.forEach((q, k) => { if (Math.abs(x(q.minute) - px) < Math.abs(x(points[plus].minute) - px)) plus = k; });
    setChoisi(plus);
  };
  const etiquettes: number[] = [];
  for (let m = Math.ceil(debut / 180) * 180; m <= fin; m += 180) etiquettes.push(m);

  return (
    <figure class="graphique">
      <figcaption class="graphique__tete">
        <span class="bloc__titre">{titre}</span>
        {p && <span class="graphique__lu donnee">{horloge(p.minute)} : {ecrire(p.valeur)}</span>}
      </figcaption>
      <svg viewBox={`0 0 ${L} ${H}`} class="graphique__glisse" role="img" aria-label={`${titre}. ${p ? `À ${horloge(p.minute)} : ${ecrire(p.valeur)}.` : ''}`} onPointerDown={lire} onPointerMove={lire}>
        {[0, 50, 100].map((v) => (
          <g key={v}>
            <line class="graphique__grille" x1={GAUCHE} x2={L} y1={y(v)} y2={y(v)} />
            <text class="graphique__axe" x={GAUCHE - 6} y={y(v) + 3.5} text-anchor="end">{v}</text>
          </g>
        ))}
        {etiquettes.map((m) => <text key={m} class="graphique__axe" x={x(m)} y={H - 5} text-anchor={x(m) > L - 14 ? 'end' : 'middle'}>{Math.floor(m / 60)} h</text>)}
        <path class="graphique__trace" d={trace} />
        {p && <circle class="graphique__point" cx={x(p.minute)} cy={y(p.valeur)} r={5} />}
      </svg>
    </figure>
  );
}
