import { useState } from 'preact/hooks';
import { proposition } from '../data/etat';
import { effort, enSecondes, formatCharge, formatNombre, pluriel, produitTonnage } from '../data/metriques';
import { fiche, type Modele, type SeanceFaite } from '../data/modele';
import { derniereDe, ilYA, nombreDe, datesTonnage, serieTonnage, tonnageSeance } from '../data/selection';
import { Courbe } from '../charts/Courbe';
import { Confirmation } from '../ui/Confirmation';
import { Ecran, Section } from '../ui/Ecran';
import { Icone } from '../ui/Icone';
import { Illustration } from '../ui/Illustration';
import './seance-detail.css';

interface Props {
  modele: Modele;
  historique: SeanceFaite[];
  onRetour: () => void;
  onFavorite: () => void;
  onModifier: () => void;
  onDemarrer: () => void;
  onSupprimer: () => void;
}

const moyenneMobile = (v: number[], n: number) =>
  v.map((_, i) => {
    const t = v.slice(Math.max(0, i - n + 1), i + 1);
    return t.reduce((s, x) => s + x, 0) / t.length;
  });

export function SeanceDetail({
  modele,
  historique,
  onRetour,
  onFavorite,
  onModifier,
  onDemarrer,
  onSupprimer,
}: Props) {
  const [aConfirmer, setAConfirmer] = useState(false);

  const derniere = derniereDe(historique, modele.id);
  const fois = nombreDe(historique, modele.id);
  const tonnages = serieTonnage(historique, modele.id);
  const dates = datesTonnage(historique, modele.id);

  // Ce que « Commencer » va lancer : les charges du coach, pas celles notées à la création.
  const p = proposition('prevue', modele);

  return (
    <Ecran
      titre={modele.nom}
      onRetour={onRetour}
      action={
        <button
          type="button"
          class="bouton-rond"
          data-actif={modele.favorite}
          onClick={onFavorite}
          aria-pressed={modele.favorite}
          aria-label={modele.favorite ? 'Retirer des favorites' : 'Mettre en favorite'}
        >
          <Icone nom="etoile" taille={20} pleine={modele.favorite} />
        </button>
      }
      pied={
        <div class="detail__actions">
          <button type="button" class="bouton bouton--fantome" onClick={onModifier}>
            Modifier
          </button>
          <button type="button" class="bouton bouton--vert bouton--plein" onClick={onDemarrer}>
            Commencer
          </button>
        </div>
      }
    >
      {fois > 0 && derniere && <ul class="stats">
        <li class="stats__case">
          <span class="stats__valeur donnee">{fois}</span>
          <span class="stats__nom">{pluriel(fois, 'fois réalisée', 'fois réalisées')}</span>
        </li>
        <li class="stats__case">
          <span class="stats__valeur donnee">{formatNombre(tonnageSeance(derniere))}</span>
          <span class="stats__nom">kg la dernière fois</span>
        </li>
        <li class="stats__case">
          <span class="stats__valeur donnee">{p?.minutes ?? 0}</span>
          <span class="stats__nom">min environ</span>
        </li>
      </ul>}

      <p class="detail__quand">{derniere ? `Faite ${ilYA(derniere.date)}. ${derniere.version === 'legere' ? 'En version légère : elle ne compte pas dans ta progression.' : 'Les charges tiennent compte de ce jour-là.'}` : p?.lignes.some((l) => l.avant !== null) ? 'Jamais faite. Les charges viennent de tes autres séances.' : 'Jamais faite. Tu trouveras tes charges à la première séance.'}</p>

      <Section
        titre={`${modele.lignes.length} ${pluriel(modele.lignes.length, 'exercice')}`}
        suffixe={
          p && p.tonnage > 0 ? <span class="section__compte donnee">{formatNombre(p.tonnage)} kg prévus</span> : undefined
        }
      >
        <ol class="bloc bloc--lignes exos">
          {(p?.lignes ?? []).map((l, i) => {
            const f = fiche(l.slug);
            const [bas, haut] = modele.lignes[i].reps;
            return (
              <li key={l.slug} class="exo">
                <span class="exo__rang donnee">{i + 1}</span>
                <Illustration slug={f.slug} nom={f.nomFr} taille={40} />
                <span class="exo__nommage">
                  <span class="exo__nom">{f.nomFr}</span>
                  <span class="exo__sous">
                    {enSecondes(f.type) ? f.materiel : bas === haut ? `${bas} répétitions` : `De ${bas} à ${haut} répétitions`}
                  </span>
                </span>
                <span class="exo__cible">
                  <span class="exo__series donnee">
                    {enSecondes(f.type) ? `${l.series} × ${effort(f.type, l.vise)}` : `${l.series} × ${l.vise}`}
                  </span>
                  <span class="exo__charge donnee">
                    {produitTonnage(f.type) ? (l.charge > 0 ? `${formatCharge(l.charge)} kg` : 'à trouver') : ''}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      </Section>

      {tonnages.length >= 3 && (
        <Section titre="Évolution du tonnage">
          <div class="carte">
            <Courbe
              titre={`${tonnages.length} fois`}
              points={tonnages.map((v, i) => ({ etiquette: dates[i], valeur: v }))}
              tendance={moyenneMobile(tonnages, 3)}
            />
          </div>
        </Section>
      )}

      {/* Même place et même formulation qu'au détail d'une séance passée : la
          suppression n'a pas à se chercher dans l'éditeur. */}
      <Section>
        <button
          type="button"
          class="bouton bouton--corail bouton--plein"
          onClick={() => setAConfirmer(true)}
        >
          <Icone nom="corbeille" taille={16} />
          Supprimer cette séance
        </button>
      </Section>

      {aConfirmer && (
        <Confirmation
          titre={`Supprimer « ${modele.nom} » ?`}
          texte="Elle disparaît de tes séances. Ce que tu as déjà fait reste dans l'historique."
          action="Supprimer la séance"
          icone="corbeille"
          onConfirmer={onSupprimer}
          onFermer={() => setAConfirmer(false)}
        />
      )}
    </Ecran>
  );
}
