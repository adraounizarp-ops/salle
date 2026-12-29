import { signal } from '@preact/signals';
import { fiche } from '../data/modele';
import { Feuille } from './Feuille';
import { Illustration } from './Illustration';
import './illustration.css';

/** L'exercice dont on regarde le mouvement en grand. */
const vu = signal<string | null>(null);

/** Le dessin d'une ligne : le toucher l'ouvre en grand. Un sport n'a pas de dessin, il reste une icône. */
export function Dessin({ slug, taille, anime }: { slug: string; taille: number; anime?: boolean }) {
  const f = fiche(slug);
  const dessin = <Illustration slug={slug} nom={f.nomFr} taille={taille} anime={anime} />;
  if (f.materiel === 'Sport') return dessin;
  return <button type="button" class="dessin pressable" aria-label={`Voir le mouvement : ${f.nomFr}`} onClick={() => (vu.value = slug)}>{dessin}</button>;
}

/** Posée une seule fois, dans la coquille. */
export function Mouvement() {
  if (!vu.value) return null;
  const f = fiche(vu.value);
  return (
    <Feuille titre={f.nomFr} sous={[f.muscle, ...f.secondaires.slice(0, 3).map((m) => m.toLowerCase())].join(', ')} onFermer={() => (vu.value = null)}>
      <div class="mouvement"><Illustration slug={f.slug} nom={f.nomFr} anime taille={300} /></div>
    </Feuille>
  );
}
