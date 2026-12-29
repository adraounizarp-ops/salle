import { useEffect, useState } from 'preact/hooks';
import { aller, retour } from '../app/routeur';
import { CourbeJour } from '../charts/CourbeJour';
import { energieDuJour, laForme, maintenant, stressDuJour, reveil } from '../data/etat';
import { motStress, moyenneStress } from '../data/stress';
import { minuteDuJour } from '../data/suivi';
import { Ecran } from '../ui/Ecran';
import { Feuille } from '../ui/Feuille';
import { Icone } from '../ui/Icone';
import '../ui/blocs.css';

export function Stress() {
  const [respirer, setRespirer] = useState(false);
  const s = stressDuJour.value;
  const e = energieDuJour.value;
  const debut = Math.floor(reveil.value / 60) * 60;
  const fin = Math.max(debut + 360, minuteDuJour(maintenant.value));
  const moy = moyenneStress(s);

  return (
    <Ecran titre="Stress et énergie" sous="Deux estimations faites avec ton pouls, pas des mesures médicales." onRetour={retour}>
      <div class="pile">
        <div class="bloc">
          {s.length > 0 ? (
            <>
              <CourbeJour titre="Stress" points={s.map((x) => ({ minute: x.minute, valeur: x.stress }))} ecrire={(v) => `${v}, ${motStress(v)}`} debut={debut} fin={fin} />
              <p class="texte espace">{moy === null ? 'Trop peu de relevés pour une moyenne : il en faut trois, à une demi-heure d’écart.' : <>Moyenne <strong>{moy}</strong>, {motStress(moy)}. Un café, un escalier ou un repas lourd font aussi monter la courbe.</>}</p>
            </>
          ) : (
            <>
              <h2 class="bloc__titre">Pas de pouls reçu aujourd'hui</h2>
              <p class="texte">Le stress se lit dans l'écart entre ton pouls de la journée et ton pouls au repos.</p>
              <button type="button" class="bouton bouton--vert bouton--plein espace" onClick={() => aller('/montre')}>Recevoir ma journée</button>
            </>
          )}
        </div>

        {laForme.value && e.length > 0 && (
          <div class="bloc">
            <CourbeJour titre="Énergie" points={e.map((x) => ({ minute: x.minute, valeur: x.energie }))} ecrire={(v) => `${v} sur 100`} debut={debut} fin={fin} />
            <p class="texte espace">Elle part de ta forme, {laForme.value.score}, au réveil. Chaque demi-heure coûte 1 à 3 points selon le stress, chaque série de musculation un demi-point, un sport un point toutes les 10 minutes.</p>
          </div>
        )}

        <div class="bloc bloc--lignes">
          <details>
            <summary class="ligne">
              <span class="ligne__texte"><span class="ligne__nom">Comment se calcule le stress</span></span>
              <Icone nom="chevron-droit" taille={18} />
            </summary>
            <p class="texte depliant__corps">Pour chaque demi-heure : pouls moins pouls au repos, divisé par ta réserve (pouls maximal estimé moins repos). 40 % de la réserve donne 100. Au-dessus, c'est du sport, et ce n'est pas compté.</p>
          </details>
          <button type="button" class="ligne" onClick={() => setRespirer(true)}>
            <span class="ligne__texte">
              <span class="ligne__nom">Respirer 3 minutes</span>
              <span class="ligne__detail">4 secondes pour inspirer, 6 pour souffler</span>
            </span>
            <Icone nom="chevron-droit" taille={18} />
          </button>
        </div>
      </div>

      {respirer && <Respirer onFermer={() => setRespirer(false)} />}
    </Ecran>
  );
}

/** Une consigne et un temps, rien de plus. */
function Respirer({ onFermer }: { onFermer: () => void }) {
  const [debut] = useState(() => Date.now());
  const [t, setT] = useState(0);
  useEffect(() => {
    const i = setInterval(() => setT((Date.now() - debut) / 1000), 100);
    return () => clearInterval(i);
  }, [debut]);
  const fini = t >= 180;
  const c = t % 10;
  const inspire = c < 4;
  const part = inspire ? c / 4 : 1 - (c - 4) / 6;

  return (
    <Feuille titre="Respirer" onFermer={onFermer} pied={<button type="button" class={`bouton bouton--plein ${fini ? 'bouton--vert' : 'bouton--fantome'}`} onClick={onFermer}>{fini ? 'Terminé' : 'Arrêter'}</button>}>
      <div class="pile">
        <p class="grand grand--moyen">{fini ? 'C’est fait' : inspire ? 'Inspire' : 'Souffle'}</p>
        <div class="barre barre--hero"><div class="barre__piste"><div class="barre__troncon" style={{ width: `${fini ? 100 : part * 100}%`, background: 'var(--vert)', transition: 'none' }} /></div></div>
        <p class="texte donnee">{fini ? '3 minutes' : `Encore ${Math.floor((180 - t) / 60)} min ${String(Math.floor((180 - t) % 60)).padStart(2, '0')}`}</p>
      </div>
    </Feuille>
  );
}
