import { signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import './blocs.css';

const courante = signal<{ texte: string; annuler?: () => void } | null>(null);

/** Dit que c'est noté, et laisse quelques secondes pour revenir en arrière. */
export const annoncer = (texte: string, annuler?: () => void) => {
  courante.value = { texte, annuler };
};

export function Annonce() {
  const a = courante.value;
  useEffect(() => {
    if (!a) return;
    const t = setTimeout(() => { if (courante.value === a) courante.value = null; }, a.annuler ? 4500 : 2200);
    return () => clearTimeout(t);
  }, [a]);
  if (!a) return null;
  return (
    <div class="annonce" role="status">
      <span>{a.texte}</span>
      {a.annuler && (
        <button type="button" onClick={() => { a.annuler!(); courante.value = null; }}>
          Annuler
        </button>
      )}
    </div>
  );
}
