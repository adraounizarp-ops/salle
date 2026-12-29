import { dureePrevue } from '../data/coach';
import { historique } from '../data/magasin';
import { pluriel } from '../data/metriques';
import type { Modele } from '../data/modele';
import { ilYA } from '../data/selection';
import { Icone } from './Icone';
import './blocs.css';
import './carte-seance.css';

interface Props {
  modele: Modele;
  derniereDate?: number;
  onOuvrir: () => void;
  onFavorite: () => void;
}

/** Une séance dans la liste : son nom, sa taille, la dernière fois. L'étoile a sa propre cible. */
export function LigneModele({ modele, derniereDate, onOuvrir, onFavorite }: Props) {
  const n = modele.lignes.length;
  return (
    <li class="ligne-modele">
      <button type="button" class="ligne" onClick={onOuvrir}>
        <span class="ligne__texte">
          <span class="ligne__nom">{modele.nom}</span>
          <span class="ligne__detail">
            {n} {pluriel(n, 'exercice')}, {dureePrevue(modele, historique.value)} min. {derniereDate ? `Faite ${ilYA(derniereDate)}` : 'Jamais faite'}
          </span>
        </span>
      </button>
      <button type="button" class="ligne-modele__etoile" data-active={modele.favorite} onClick={onFavorite} aria-label={`${modele.favorite ? 'Retirer' : 'Mettre'} ${modele.nom} ${modele.favorite ? 'des favorites' : 'en favorite'}`} aria-pressed={modele.favorite}>
        <Icone nom="etoile" taille={18} pleine={modele.favorite} />
      </button>
    </li>
  );
}
