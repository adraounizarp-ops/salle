import { useState } from 'preact/hooks';
import { enSecondes, formatCharge, formatNombre, pluriel, produitTonnage } from '../data/metriques';
import type { Proposition, Version } from '../data/coach';
import { choixDuCoach, modeleChoisi, modeleRegarde, proposition, seancesDuJour, versionConseillee } from '../data/etat';
import { enCours, modeles } from '../data/magasin';
import { fiche } from '../data/modele';
import { BarreChargee } from '../ui/BarreChargee';
import { Ecran, Section } from '../ui/Ecran';
import { Icone } from '../ui/Icone';
import { Illustration } from '../ui/Illustration';
import { Segmente } from '../ui/Segmente';
import '../ui/blocs.css';
import './seance-proposee.css';

interface Props {
  onDemarrer: (p: Proposition) => void;
  onReprendre: () => void;
  onLibre: () => void;
  onApresCoup: () => void;
  onGerer: () => void;
}

/** L'onglet Séance : une séance prête, ses raisons, et de quoi en prendre une autre. */
export function SeanceProposee({ onDemarrer, onReprendre, onLibre, onApresCoup, onGerer }: Props) {
  const [version, setVersion] = useState<Version>(versionConseillee.value);
  const p = proposition(version);
  const courante = enCours.value;
  const autres = modeles.value.filter((m) => m.id !== modeleRegarde.value?.id && m.lignes.length > 0);

  if (!p) {
    return (
      <Ecran titre="Séance" sous="Tu n'as encore aucune séance.">
        <div class="pile">
          <button type="button" class="bouton bouton--vert bouton--plein" onClick={onGerer}>Créer une séance</button>
          <button type="button" class="bouton bouton--fantome bouton--plein" onClick={onLibre}>Commencer une séance libre</button>
        </div>
      </Ecran>
    );
  }

  const ici = choixDuCoach.value?.modele.id === p.modele.id;
  const faite = seancesDuJour.value.at(-1);

  return (
    <Ecran
      titre={p.modele.nom}
      sous={`${ici ? (faite ? 'Conseillée la prochaine fois' : 'Conseillée aujourd’hui') : 'Ton choix'}, environ ${p.minutes} min`}
      pied={
        courante ? (
          <button type="button" class="bouton bouton--vert bouton--plein" onClick={onReprendre}>
            Reprendre « {courante.nom} »
          </button>
        ) : (
          <button type="button" class="bouton bouton--vert bouton--plein" onClick={() => onDemarrer(p)}>
            Commencer
          </button>
        )
      }
    >
      <div class="pile">
        <Segmente<Version>
          etiquette="Version de la séance"
          options={[{ id: 'prevue', nom: 'Prévue' }, { id: 'courte', nom: 'Courte' }, { id: 'legere', nom: 'Légère' }]}
          valeur={version}
          onChange={setVersion}
        />

        <p class="texte">{faite && `Tu as déjà fait ${faite.nom} aujourd’hui. `}{p.raison}</p>

        <ul class="bloc bloc--lignes">
          {p.lignes.map((l) => {
            const f = fiche(l.slug);
            const enCharge = produitTonnage(f.type);
            return (
              <li key={l.slug}>
                <div class="ligne">
                  <Illustration slug={l.slug} nom={f.nomFr} taille={44} />
                  <span class="ligne__texte">
                    <span class="ligne__nom">{f.nomFr}</span>
                    <span class="ligne__detail">{l.sens === 'neuf' ? f.muscle : l.raison}</span>
                  </span>
                  <span class="ligne__valeur">
                    {enCharge ? (l.charge > 0 ? `${formatCharge(l.charge)} kg` : 'à trouver') : `${l.vise} ${enSecondes(f.type) ? 's' : 'reps'}`}
                    <span class="gris">{enCharge ? `${l.series} × ${l.vise}` : `${l.series} ${pluriel(l.series, 'série')}`}</span>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        {p.tonnage > 0 && (
          <div class="bloc">
            <div class="bloc__tete">
              <h2 class="bloc__titre">Tonnage prévu</h2>
              <span class="ligne__valeur">{formatNombre(p.tonnage)} kg</span>
            </div>
            <BarreChargee
              troncons={p.lignes.filter((l) => produitTonnage(fiche(l.slug).type) && l.charge > 0).map((l) => ({ id: l.slug, libelle: fiche(l.slug).nomFr, tonnage: l.series * l.vise * l.charge }))}
              reference={version === 'prevue' ? p.reference : 0}
              libelleReference="La dernière fois"
            />
          </div>
        )}
      </div>

      <Section titre="Autre chose">
        <ul class="bloc bloc--lignes">
          {autres.map((m) => {
            const x = proposition('prevue', m)!;
            return (
              <li key={m.id}>
                <button type="button" class="ligne" onClick={() => { modeleChoisi.value = m.id; document.querySelector('.ecran__defile')?.scrollTo({ top: 0 }); }}>
                  <span class="ligne__texte">
                    <span class="ligne__nom">{m.nom}</span>
                    <span class="ligne__detail">{m.lignes.length} {pluriel(m.lignes.length, 'exercice')}, {x.minutes} min</span>
                  </span>
                  <Icone nom="chevron-droit" taille={18} />
                </button>
              </li>
            );
          })}
          {!courante && (
            <li>
              <button type="button" class="ligne" onClick={onLibre}>
                <span class="ligne__texte">
                  <span class="ligne__nom">Séance libre</span>
                  <span class="ligne__detail">Tu choisis les exercices en route</span>
                </span>
                <Icone nom="chevron-droit" taille={18} />
              </button>
            </li>
          )}
          <li>
            <button type="button" class="ligne" onClick={onApresCoup}>
              <span class="ligne__texte">
                <span class="ligne__nom">Noter une séance déjà faite</span>
                <span class="ligne__detail">Tout d'un coup, sans chrono</span>
              </span>
              <Icone nom="chevron-droit" taille={18} />
            </button>
          </li>
          <li>
            <button type="button" class="ligne" onClick={onGerer}>
              <span class="ligne__texte">
                <span class="ligne__nom">Mes séances</span>
                <span class="ligne__detail">Créer, modifier, mettre en favori</span>
              </span>
              <Icone nom="chevron-droit" taille={18} />
            </button>
          </li>
        </ul>
      </Section>
    </Ecran>
  );
}
