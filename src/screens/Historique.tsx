import { formatNombre, pluriel } from '../data/metriques';
import type { SeanceFaite } from '../data/modele';
import {
  grilleDuMois,
  nomJourCourt,
  nomMois,
  nomMoisCourt,
  estSport,
  seriesSeance,
  tonnageSeance,
} from '../data/selection';
import { BandeH } from '../ui/BandeH';
import { Ecran, Section } from '../ui/Ecran';
import { GrilleMois } from '../ui/GrillePoints';
import { Icone } from '../ui/Icone';
import './historique.css';

interface Props {
  historique: SeanceFaite[];
  onOuvrir: (s: SeanceFaite) => void;
  onDemarrer: () => void;
  onRetour: () => void;
}

/** Les séances groupées par mois, du plus récent au plus ancien. */
function parMois(historique: readonly SeanceFaite[]) {
  const groupes = new Map<string, { annee: number; mois: number; seances: SeanceFaite[] }>();

  for (const s of [...historique].sort((a, b) => b.date - a.date)) {
    const d = new Date(s.date);
    const cle = `${d.getFullYear()}-${d.getMonth()}`;
    const g = groupes.get(cle) ?? { annee: d.getFullYear(), mois: d.getMonth(), seances: [] };
    g.seances.push(s);
    groupes.set(cle, g);
  }
  return [...groupes.values()];
}

/** L'écart avec l'exécution précédente du même modèle, en proportion. Sous 5 %, c'est du bruit : on se tait. */
const BRUIT = 0.05;

function ecartAvecPrecedente(historique: readonly SeanceFaite[], s: SeanceFaite): number | null {
  if (s.version || s.modeleId === null) return null;
  const memes = historique
    .filter((x) => !x.version && x.modeleId === s.modeleId && x.date < s.date)
    .sort((a, b) => b.date - a.date);
  if (memes.length === 0) return null;
  const avant = tonnageSeance(memes[0]);
  return avant > 0 ? tonnageSeance(s) / avant - 1 : null;
}

/** Un badminton n'est pas une séance de muscu : le Coach ne le compte pas, l'historique le dit à part. */
const compter = (l: readonly SeanceFaite[]) => {
  const sports = l.filter(estSport).length, n = l.length - sports;
  return [n || !sports ? `${n} ${pluriel(n, 'séance')}` : '', sports ? `${sports} ${pluriel(sports, 'sport')}` : ''].filter(Boolean).join(', ');
};

export function Historique({ historique, onOuvrir, onDemarrer, onRetour }: Props) {
  if (historique.length === 0) {
    return (
      <Ecran titre="Historique" onRetour={onRetour}>
        <div class="vide">
          <p class="vide__titre">Aucune séance enregistrée</p>
          <p class="vide__texte">
            Tout ce que tu termines atterrit ici, série par série, et sert de référence à la fois
            suivante.
          </p>
          <button type="button" class="bouton bouton--vert" onClick={onDemarrer}>
            <Icone nom="lecture" taille={16} pleine />
            Démarrer une séance
          </button>
        </div>
      </Ecran>
    );
  }

  const groupes = parMois(historique);
  // Les quatre derniers mois en bandeau, du plus ancien au plus récent.
  const bandeau = groupes.slice(0, 4).reverse();

  // Le mois courant est au bout à droite : c'est lui qu'on vient regarder, pas
  // celui d'il y a trois mois. D'où `aLaFin` sur la bande.

  return (
    <Ecran
      onRetour={onRetour}
      titre="Historique"
      sous={compter(historique)}
    >
      <Section plein>
        <BandeH class="bandeau-mois" aLaFin>
          {bandeau.map((g) => (
            <div key={`${g.annee}-${g.mois}`} class="bandeau-mois__case">
              <p class="etiquette">{nomMoisCourt(g.mois)}</p>
              <GrilleMois compact cases={grilleDuMois(historique, g.annee, g.mois)} />
              <p class="bandeau-mois__compte donnee">{g.seances.length}</p>
            </div>
          ))}
        </BandeH>
      </Section>

      {groupes.map((g) => {
        return (
          <Section
            key={`${g.annee}-${g.mois}`}
            titre={`${nomMois(g.mois)[0].toUpperCase()}${nomMois(g.mois).slice(1)}${g.annee === new Date().getFullYear() ? '' : ` ${g.annee}`}`}
            suffixe={
              <span class="section__compte donnee">
                {compter(g.seances)}
              </span>
            }
          >
            <ul class="bloc bloc--lignes">
              {g.seances.map((s) => {
                const d = new Date(s.date);
                const ecart = ecartAvecPrecedente(historique, s);
                return (
                  <li key={s.id}>
                    <button type="button" class="ligne" onClick={() => onOuvrir(s)}>
                      <span class="hist-ligne__date">
                        <span class="hist-ligne__jour donnee">{d.getDate()}</span>
                        <span class="hist-ligne__sem">{nomJourCourt(d)}</span>
                      </span>

                      <span class="ligne__texte">
                        <span class="ligne__nom">{s.nom}</span>
                        <span class="ligne__detail">
                          {estSport(s) ? 'Sport' : `${seriesSeance(s)} ${pluriel(seriesSeance(s), 'série')}, ${Math.max(1, Math.round(s.dureeSec / 60))} min${s.version ? `, ${s.version === 'legere' ? 'légère' : 'courte'}` : ''}`}
                        </span>
                      </span>

                      <span class="ligne__valeur">
                        {estSport(s) ? `${Math.round(s.dureeSec / 60)} min` : `${formatNombre(tonnageSeance(s))} kg`}
                        {ecart !== null && Math.abs(ecart) >= BRUIT && (
                          <span class={ecart > 0 ? 'hist-ecart haut' : 'hist-ecart gris'}>{ecart > 0 ? '+' : '−'} {Math.round(Math.abs(ecart) * 100)} %</span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Section>
        );
      })}
    </Ecran>
  );
}
