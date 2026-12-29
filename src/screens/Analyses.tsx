import { useState } from 'preact/hooks';
import { retour } from '../app/routeur';
import { aujourdhui } from '../data/etat';
import { analyses, majAnalyses } from '../data/magasin';
import { dateLongue } from '../data/selection';
import { cleJour, midi, type Analyse } from '../data/suivi';
import { annoncer } from '../ui/Annonce';
import { Ecran } from '../ui/Ecran';
import { Feuille } from '../ui/Feuille';
import '../ui/blocs.css';

const ecrire = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 3 });
const lire = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(',', '.').replace(/\s/g, '')));
const hors = (a: Analyse) => (a.min !== undefined && a.valeur < a.min) || (a.max !== undefined && a.valeur > a.max);
const bornes = (a: Analyse) => (a.min !== undefined && a.max !== undefined ? `entre ${ecrire(a.min)} et ${ecrire(a.max)}` : a.min !== undefined ? `au moins ${ecrire(a.min)}` : a.max !== undefined ? `au plus ${ecrire(a.max)}` : null);

export function Analyses() {
  const [feuille, setFeuille] = useState<Partial<Analyse> | null>(null);
  const noms = [...new Set(analyses.value.map((a) => a.nom))];

  return (
    <Ecran titre="Prise de sang" sous="Recopie les bornes imprimées sur ta feuille : elles changent d'un labo à l'autre." onRetour={retour} pied={<button type="button" class="bouton bouton--vert bouton--plein" onClick={() => setFeuille({})}>Ajouter un résultat</button>}>
      {noms.length === 0 ? (
        <p class="texte">Rien pour l'instant. Tes résultats restent dans ce téléphone et ne partent jamais dans le résumé pour Claude.</p>
      ) : (
        <div class="pile">
          {noms.map((n) => {
            const l = analyses.value.filter((a) => a.nom === n);
            return (
              <div key={n} class="bloc bloc--lignes">
                {l.map((a, i) => (
                  <button key={a.id} type="button" class="ligne" onClick={() => setFeuille(a)}>
                    <span class="ligne__texte">
                      <span class="ligne__nom">{i === 0 ? n : dateLongue(new Date(a.date))}</span>
                      <span class="ligne__detail">{i === 0 && `${dateLongue(new Date(a.date))}. `}{hors(a) ? <span class="bas">Hors des bornes</span> : bornes(a) ? 'Dans les bornes' : 'Sans bornes notées'}{bornes(a) && ` : ${bornes(a)}`}</span>
                    </span>
                    <span class="ligne__valeur">{ecrire(a.valeur)}<span class="gris">{a.unite}</span></span>
                  </button>
                ))}
              </div>
            );
          })}
          <p class="gris">Une valeur hors des bornes n'est pas un diagnostic. Montre-la à ton médecin.</p>
        </div>
      )}
      {feuille && <Saisie a={feuille} onFermer={() => setFeuille(null)} />}
    </Ecran>
  );
}

function Saisie({ a, onFermer }: { a: Partial<Analyse>; onFermer: () => void }) {
  const t = (n?: number) => (n === undefined ? '' : String(n).replace('.', ','));
  const [nom, setNom] = useState(a.nom ?? '');
  const [valeur, setValeur] = useState(t(a.valeur));
  const [unite, setUnite] = useState(a.unite ?? '');
  const [min, setMin] = useState(t(a.min));
  const [max, setMax] = useState(t(a.max));
  const [jour, setJour] = useState(a.date ? cleJour(a.date) : aujourdhui.value);
  const [erreur, setErreur] = useState('');

  const enregistrer = async () => {
    const [v, lo, hi] = [lire(valeur), lire(min), lire(max)];
    if (!nom.trim()) return setErreur('Quel est le nom de l’analyse ?');
    if (v === undefined || !Number.isFinite(v) || v < 0) return setErreur('La valeur doit être un nombre.');
    if ([lo, hi].some((x) => x !== undefined && !Number.isFinite(x))) return setErreur('Les bornes doivent être des nombres.');
    if (lo !== undefined && hi !== undefined && lo > hi) return setErreur('La borne basse dépasse la borne haute.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || jour > aujourdhui.value) return setErreur('La date ne peut pas être dans le futur.');
    // Même analyse déjà notée sous une autre casse : on la range avec.
    const connu = analyses.value.find((x) => x.nom.toLowerCase() === nom.trim().toLowerCase())?.nom ?? nom.trim();
    const n: Analyse = { id: a.id ?? `a${Date.now()}`, nom: connu, valeur: v, unite: unite.trim(), date: midi(jour), ...(lo !== undefined ? { min: lo } : {}), ...(hi !== undefined ? { max: hi } : {}) };
    await majAnalyses([...analyses.value.filter((x) => x.id !== n.id), n]);
    onFermer();
  };
  const supprimer = async () => {
    const avant = analyses.value;
    await majAnalyses(avant.filter((x) => x.id !== a.id));
    annoncer(`${a.nom} supprimé`, () => void majAnalyses(avant));
    onFermer();
  };
  const champ = (nomChamp: string, v: string, set: (s: string) => void, chiffre = true, aide = '') => (
    <label class="champ"><span class="champ__nom">{nomChamp}</span><input class="champ__saisie" inputMode={chiffre ? 'decimal' : 'text'} placeholder={aide} value={v} maxLength={40} onInput={(e) => { setErreur(''); set((e.target as HTMLInputElement).value); }} /></label>
  );

  return (
    <Feuille titre={a.id ? a.nom! : 'Un résultat'} onFermer={onFermer} pied={<>{erreur && <p class="erreur" role="alert">{erreur}</p>}<button type="button" class="bouton bouton--vert bouton--plein" onClick={() => void enregistrer()}>Enregistrer</button>{a.id && <button type="button" class="bouton bouton--corail bouton--plein" onClick={() => void supprimer()}>Supprimer</button>}</>}>
      <div class="pile">
        {champ('Analyse', nom, setNom, false, 'Ferritine, vitamine D…')}
        <div class="deux">{champ('Valeur', valeur, setValeur)}{champ('Unité', unite, setUnite, false, 'µg/L')}</div>
        <div class="deux">{champ('Borne basse', min, setMin)}{champ('Borne haute', max, setMax)}</div>
        <label class="champ"><span class="champ__nom">Date de la prise de sang</span><input class="champ__saisie" type="date" max={aujourdhui.value} value={jour} onInput={(e) => setJour((e.target as HTMLInputElement).value)} /></label>
      </div>
    </Feuille>
  );
}
