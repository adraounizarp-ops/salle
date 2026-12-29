import { useEffect, useRef, useState } from 'preact/hooks';
import { bipFinDeRepos } from '../app/son';
import { formatDuree } from '../data/metriques';
import './repos.css';

interface Props {
  total: number;
  /** Ce qui vient après, en toutes lettres : « Série 3 : 8 × 62,5 kg ». */
  prochaine: string;
  /** Le son peut gêner en salle, ou faire doublon avec un casque. */
  avecSon: boolean;
  onFini: () => void;
}

const RAYON = 86;
const CIRCONFERENCE = 2 * Math.PI * RAYON;

/**
 * Le repos. Plein écran, lisible à bout de bras, posé sur un banc.
 *
 * Le temps restant vient d'un horodatage et non d'un compteur : si l'app passe
 * en arrière-plan, on retrouve le bon chiffre au retour. À zéro il sonne et
 * s'efface tout seul : la série suivante est déjà là, sans geste de plus.
 */
export function Repos({ total, prochaine, avecSon, onFini }: Props) {
  const [fin, setFin] = useState(() => Date.now() + total * 1000);
  const [restant, setRestant] = useState(total);
  const sorti = useRef(false);

  useEffect(() => {
    const battre = () => {
      const r = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
      setRestant(r);
      if (r === 0 && !sorti.current) {
        sorti.current = true;
        if (avecSon) bipFinDeRepos();
        onFini();
      }
    };
    battre();
    const t = setInterval(battre, 250);
    document.addEventListener('visibilitychange', battre);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', battre);
    };
  }, [fin, avecSon, onFini]);

  const duree = Math.max(total, restant);

  return (
    <div class="repos" role="dialog" aria-label="Repos entre deux séries">
      <div class="repos__contenu">
        <p class="repos__titre">Repos</p>

        <div class="repos__anneau">
          <svg viewBox="0 0 200 200" aria-hidden="true">
            <circle class="repos__piste" cx="100" cy="100" r={RAYON} />
            <circle class="repos__arc" cx="100" cy="100" r={RAYON} stroke-dasharray={CIRCONFERENCE} stroke-dashoffset={CIRCONFERENCE * (1 - restant / duree)} />
          </svg>
          <span class="repos__temps donnee" role="timer">{formatDuree(restant)}</span>
        </div>

        <p class="repos__prochaine">
          Ensuite <strong>{prochaine}</strong>
        </p>

        <div class="repos__boutons">
          <button type="button" class="bouton bouton--fantome" onClick={() => setFin((f) => f + 30_000)}>
            + 30 s
          </button>
          <button type="button" class="bouton bouton--vert" onClick={onFini}>
            Reprendre
          </button>
        </div>
      </div>
    </div>
  );
}
