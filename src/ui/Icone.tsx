/**
 * Le jeu d'icônes — tracés Lucide (licence ISC) recopiés en ligne, sans
 * dépendance. Une seule famille, un seul trait, une seule boîte : c'est ce qui
 * empêche une interface de partir en patchwork.
 */

export type NomIcone =
  | 'accueil'
  | 'seances'
  | 'plus'
  | 'moins'
  | 'historique'
  | 'progres'
  | 'reglages'
  | 'chevron-droit'
  | 'chevron-gauche'
  | 'etoile'
  | 'coche'
  | 'lecture'
  | 'pause'
  | 'minuteur'
  | 'croix'
  | 'fleche-haut'
  | 'poignee'
  | 'corbeille'
  | 'recherche'
  | 'appareil'
  | 'corps'
  | 'jour'
  | 'haltere'
  | 'manger'
  | 'coach'
  | 'moi'
  | 'code-barres'
  | 'crayon'
  | 'fleche-bas'
  | 'montre'
  | 'partager';

/** Tracés à 24 × 24, trait uniquement, extrémités et jointures arrondies. */
const TRACES: Record<NomIcone, string> = {
  jour: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4',
  haltere: 'M6.5 6v12M3.5 9v6M17.5 6v12M20.5 9v6M6.5 12h11',
  manger: 'M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7',
  coach: 'M7.9 20A9 9 0 1 0 4 16.1L2 22z',
  moi: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  'code-barres': 'M4 6v12M8 6v12M11 6v12M15 6v12M18 6v12M20.5 6v12',
  crayon: 'M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5z',
  'fleche-bas': 'M12 5v14M19 12l-7 7-7-7',
  montre: 'M12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 10v2l1 1M16.1 7.7l-.8-4a2 2 0 0 0-2-1.7h-2.6a2 2 0 0 0-2 1.6l-.8 4.1M7.9 16.4l.8 4a2 2 0 0 0 2 1.6h2.7a2 2 0 0 0 2-1.6l.8-4.1',
  partager: 'M12 15V3M7 8l5-5 5 5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7',
  accueil: 'M3 10.2 12 3l9 7.2V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  seances: 'M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01',
  plus: 'M12 5v14M5 12h14',
  moins: 'M5 12h14',
  historique: 'M3 12a9 9 0 1 0 2.6-6.4M3 4v5h5M12 7.5V12l3 2',
  progres: 'M3 17l6-6 4 4 7.5-7.5M15 7.5h6v6',
  reglages:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 9 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 4.6 9a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z',
  'chevron-droit': 'M9 18l6-6-6-6',
  'chevron-gauche': 'M15 18l-6-6 6-6',
  etoile: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z',
  coche: 'M20 6L9 17l-5-5',
  lecture: 'M7 4.5v15l12-7.5z',
  pause: 'M9 4.5v15M15 4.5v15',
  minuteur: 'M10 2h4M12 14V9M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
  croix: 'M18 6L6 18M6 6l12 12',
  'fleche-haut': 'M12 19V5M5 12l7-7 7 7',
  poignee: 'M4 8h16M4 16h16',
  corbeille: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v5M14 11v5',
  recherche: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  appareil:
    'M14.5 4l1.5 2.5h3A1.5 1.5 0 0 1 20.5 8v10a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V8A1.5 1.5 0 0 1 5 6.5h3L9.5 4zM12 16.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  corps: 'M9.5 21v-6l-2-1.5V9a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v4.5L14.5 15v6M12 5.5a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5z',
};

/** L'étoile pleine sert à l'état « favorite ». */
const REMPLISSABLES: NomIcone[] = ['etoile', 'lecture', 'pause'];

interface Props {
  nom: NomIcone;
  taille?: number;
  /** Étoile pleine plutôt que contour. */
  pleine?: boolean;
  /** Une icône seule et porteuse de sens a besoin d'un nom accessible. */
  titre?: string;
}

export function Icone({ nom, taille = 24, pleine = false, titre }: Props) {
  const remplie = pleine && REMPLISSABLES.includes(nom);
  return (
    <svg
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill={remplie ? 'currentColor' : 'none'}
      stroke="currentColor"
      stroke-width="1.75"
      stroke-linecap="round"
      stroke-linejoin="round"
      role={titre ? 'img' : undefined}
      aria-label={titre}
      aria-hidden={titre ? undefined : 'true'}
      style={{ flex: 'none', display: 'block' }}
    >
      <path d={TRACES[nom]} />
    </svg>
  );
}
