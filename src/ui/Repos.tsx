import { useEffect, useRef, useState } from 'preact/hooks';
import { bipFinDeRepos } from '../app/son';
import { formatDuree } from '../data/metriques';
import './repos.css';

interface Props {
  /** Heure de fin : elle survit au rechargement de la page. */
  fin: number;
  total: number;
  /** Ce qui vient après, en toutes lettres : « Série 3 : 8 × 62,5 kg ». */
  prochaine: string;
  /** Le son peut gêner en salle, ou faire doublon avec un casque. */
  avecSon: boolean;
  /** En bandeau, le temps continue pendant qu'on corrige une série. */
  reduit: boolean;
  onReduire: (reduit: boolean) => void;
  onProlonger: (fin: number) => void;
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
export function Repos({ fin, total, prochaine, avecSon, reduit, onReduire, onProlonger, onFini }: Props) {
  const [restant, setRestant] = useState(() => Math.max(0, Math.ceil((fin - Date.now()) / 1000)));
  const sorti = useRef(false);
  const suite = useRef(onFini);
  suite.current = onFini;

  useEffect(() => {
    const battre = () => {
      const r = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
      setRestant(r);
      if (r === 0 && !sorti.current) {
        sorti.current = true;
        // Retrouvé longtemps après la fin, il se tait : la sonnerie n'apprendrait plus rien.
        if (avecSon && Date.now() - fin < 5000) bipFinDeRepos();
        suite.current();
      }
    };
    battre();
    const t = setInterval(battre, 250);
    document.addEventListener('visibilitychange', battre);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', battre);
    };
  }, [fin, avecSon]);

  const duree = Math.max(total, restant);

  if (reduit) {
    return (
      <button type="button" class="repos-bandeau" onClick={() => onReduire(false)}>
        <span>Repos</span>
        <strong class="donnee">{formatDuree(restant)}</strong>
        <span class="repos-bandeau__piste" aria-hidden="true"><span style={{ width: `${(restant / duree) * 100}%` }} /></span>
      </button>
    );
  }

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
          <button type="button" class="bouton bouton--fantome" onClick={() => onProlonger(fin - 30_000)}>− 30 s</button>
          <button type="button" class="bouton bouton--fantome" onClick={() => onProlonger(fin + 30_000)}>+ 30 s</button>
        </div>
        <button type="button" class="bouton bouton--vert bouton--plein" onClick={onFini}>Reprendre maintenant</button>
        <button type="button" class="lien" onClick={() => onReduire(true)}>Corriger la série que je viens de faire</button>
      </div>
    </div>
  );
}
