import { useState } from 'preact/hooks';
import { retour } from '../app/routeur';
import { aujourdhui } from '../data/etat';
import { habitudes, journal, journalDu, majHabitudes, majJournal } from '../data/magasin';
import { dateLongue } from '../data/selection';
import { decaler, midi } from '../data/suivi';
import { Ecran, Section } from '../ui/Ecran';
import { Icone } from '../ui/Icone';
import { Effets } from './Sommeil';
import '../ui/blocs.css';
import './manger.css';

export function Journal() {
  const [jour, setJour] = useState(aujourdhui.value);
  const [ajout, setAjout] = useState('');
  const [modifier, setModifier] = useState(false);
  const auj = aujourdhui.value;
  const e = journalDu(jour);
  const cochees = e.habitudes ?? [];
  const remplis = journal.value.filter((x) => x.repondu).length;
  const nom = jour === auj ? 'Aujourd’hui' : jour === decaler(auj, -1) ? 'Hier' : dateLongue(new Date(midi(jour)));

  const basculer = (h: string) => void majJournal(jour, { repondu: true, habitudes: cochees.includes(h) ? cochees.filter((x) => x !== h) : [...cochees, h] });
  const ajouter = (ev: Event) => {
    ev.preventDefault();
    const h = ajout.trim();
    if (!h || habitudes.value.some((x) => x.toLowerCase() === h.toLowerCase())) return;
    void majHabitudes([...habitudes.value, h]);
    setAjout('');
  };

  return (
    <Ecran
      titre={nom}
      sous="Journal : touche ce qui est arrivé."
      onRetour={retour}
      action={
        <div class="jours">
          <button type="button" class="bouton-rond" onClick={() => setJour(decaler(jour, -1))} aria-label="Jour d'avant"><Icone nom="chevron-gauche" taille={20} /></button>
          <button type="button" class="bouton-rond" disabled={jour >= auj} onClick={() => setJour(decaler(jour, 1))} aria-label="Jour d'après"><Icone nom="chevron-droit" taille={20} /></button>
        </div>
      }
    >
      <ul class="bloc bloc--lignes">
        {habitudes.value.map((h) => (
          <li key={h}>
            {modifier ? (
              <div class="ligne">
                <span class="ligne__texte">{h}</span>
                <button type="button" class="apres__retirer pressable" onClick={() => void majHabitudes(habitudes.value.filter((x) => x !== h))} aria-label={`Retirer ${h}`}><Icone nom="croix" taille={18} /></button>
              </div>
            ) : (
              <button type="button" class="ligne" aria-pressed={cochees.includes(h)} onClick={() => basculer(h)}>
                <span class="ligne__texte"><span class="ligne__nom">{h}</span></span>
                <span class="case" data-cochee={cochees.includes(h)}>{cochees.includes(h) && <Icone nom="coche" taille={16} />}</span>
              </button>
            )}
          </li>
        ))}
        {!modifier && <li>
          <button type="button" class="ligne" aria-pressed={Boolean(e.repondu && !cochees.length)} onClick={() => void majJournal(jour, { repondu: true, habitudes: [] })}>
            <span class="ligne__texte"><span class="ligne__nom">Rien de tout ça</span></span>
            <span class="case" data-cochee={Boolean(e.repondu && !cochees.length)}>{e.repondu && !cochees.length && <Icone nom="coche" taille={16} />}</span>
          </button>
        </li>}
      </ul>

      {modifier ? (
        <form class="pile espace" onSubmit={ajouter}>
          <label class="champ"><span class="champ__nom">Nouvelle habitude</span><input class="champ__saisie" value={ajout} maxLength={40} onInput={(ev) => setAjout((ev.target as HTMLInputElement).value)} /></label>
          <div class="deux">
            <button type="submit" class="bouton bouton--fantome" disabled={!ajout.trim()}>Ajouter</button>
            <button type="button" class="bouton bouton--vert" onClick={() => setModifier(false)}>Terminé</button>
          </div>
        </form>
      ) : (
        <button type="button" class="lien" onClick={() => setModifier(true)}>Modifier la liste</button>
      )}

      <Section titre="Ce que ça change sur tes nuits">
        <Effets sansLien />
        <p class="gris espace">{remplis} {remplis > 1 ? 'soirs remplis' : 'soir rempli'} jusqu'ici.</p>
      </Section>
    </Ecran>
  );
}
