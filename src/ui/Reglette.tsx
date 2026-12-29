import { useState } from 'preact/hooks';
import { formatCharge } from '../data/metriques';
import { Icone } from './Icone';
import './reglette.css';

interface Props {
  nom: string;
  valeur: number;
  pas: number;
  min: number;
  max: number;
  unite?: string;
  /** Précision à droite du nom, par exemple le plancher d'une fourchette. */
  suffixeValeur?: string;
  onChange: (v: number) => void;
}

/**
 * Un réglage par incréments, et le nombre se tape aussi : de 20 à 80 kg, vingt-quatre
 * appuis sur « + » ne sont pas un réglage.
 */
export function Reglette({ nom, valeur, pas, min, max, unite, suffixeValeur, onChange }: Props) {
  const [texte, setTexte] = useState<string | null>(null);
  const poser = () => {
    const n = Number((texte ?? '').replace(',', '.'));
    if (texte !== null && texte.trim() !== '' && Number.isFinite(n)) onChange(borne(Number.isInteger(pas) && Number.isInteger(min) && !unite?.startsWith('kg') ? Math.round(n) : n));
    setTexte(null);
  };
  const borne = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100));

  return (
    <div class="reglette">
      <div class="reglette__nommage">
        <span class="reglette__nom">{nom}</span>
        {suffixeValeur && <span class="reglette__suffixe">{suffixeValeur}</span>}
      </div>

      <div class="reglette__commandes">
        <button
          type="button"
          class="reglette__pas"
          disabled={valeur <= min}
          onClick={() => onChange(borne(valeur - pas))}
          aria-label={`Diminuer ${nom}`}
        >
          <Icone nom="moins" taille={18} />
        </button>

        <label class="reglette__valeur donnee">
          <input
            class="reglette__saisie"
            inputMode="decimal"
            aria-label={nom}
            size={Math.max(2, (texte ?? formatCharge(valeur)).length)}
            value={texte ?? formatCharge(valeur)}
            onFocus={(e) => (e.target as HTMLInputElement).select()}
            onInput={(e) => setTexte((e.target as HTMLInputElement).value)}
            onBlur={poser}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          />
          {unite && <span class="reglette__unite">{unite}</span>}
        </label>

        <button
          type="button"
          class="reglette__pas"
          disabled={valeur >= max}
          onClick={() => onChange(borne(valeur + pas))}
          aria-label={`Augmenter ${nom}`}
        >
          <Icone nom="plus" taille={18} />
        </button>
      </div>
    </div>
  );
}
