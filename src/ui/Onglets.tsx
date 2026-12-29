import { Icone, type NomIcone } from './Icone';
import './onglets.css';

interface Props {
  actif: string;
  onOnglet: (vers: string) => void;
}

const ONGLETS: { vers: string; nom: string; icone: NomIcone }[] = [
  { vers: '/', nom: 'Jour', icone: 'jour' },
  { vers: '/seance', nom: 'Séance', icone: 'haltere' },
  { vers: '/manger', nom: 'Manger', icone: 'manger' },
  { vers: '/coach', nom: 'Coach', icone: 'coach' },
  { vers: '/moi', nom: 'Moi', icone: 'moi' },
];

/** La barre du bas : où j'en suis, quoi faire, ce que je mange, ce que ça change, moi. */
export function Onglets({ actif, onOnglet }: Props) {
  return (
    <nav class="onglets" aria-label="Navigation principale">
      {ONGLETS.map((o) => (
        <button
          key={o.vers}
          type="button"
          class="onglet"
          data-actif={actif === o.vers}
          aria-current={actif === o.vers ? 'page' : undefined}
          onClick={() => onOnglet(o.vers)}
        >
          <Icone nom={o.icone} taille={22} />
          <span class="onglet__nom">{o.nom}</span>
        </button>
      ))}
    </nav>
  );
}
