import { useState } from 'preact/hooks';
import { allerOnglet } from '../app/routeur';
import { passages, progresser } from '../data/coach';
import { vientDeFinir } from '../data/etat';
import {
  enSecondes, formatCharge,
  formatNombre,
  nomRessenti,
  pluriel,
  produitTonnage,
  seriesDures,
} from '../data/metriques';
import { fiche, type Modele, type SeanceFaite } from '../data/modele';
import {
  dateLongue,
  densite,
  modeleDe,
  seriesSeance,
  tonnageExerciceFait,
  tonnageSeance,
} from '../data/selection';
import { BarreChargee } from '../ui/BarreChargee';
import { Chiffre } from '../ui/Chiffre';
import { Confirmation } from '../ui/Confirmation';
import { Ecran, Section } from '../ui/Ecran';
import { Icone } from '../ui/Icone';
import { Illustration } from '../ui/Illustration';
import '../ui/blocs.css';
import './historique-detail.css';

interface Props {
  seance: SeanceFaite;
  historique: SeanceFaite[];
  modeles: Modele[];
  onRetour: () => void;
  onRefaire: () => void;
  onSupprimer: () => void;
}

export function HistoriqueDetail({ seance, historique, modeles, onRetour, onRefaire, onSupprimer }: Props) {
  const [aConfirmer, setAConfirmer] = useState(false);

  const tonnage = tonnageSeance(seance);

  // La même séance, la fois d'avant.
  const precedente = historique
    .filter((s) => seance.modeleId !== null && !seance.version && !s.version && s.modeleId === seance.modeleId && s.date < seance.date)
    .sort((a, b) => b.date - a.date)[0];
  const reference = precedente ? tonnageSeance(precedente) : 0;

  const troncons = seance.exercices
    .map((e) => ({ id: e.slug, libelle: fiche(e.slug).nomFr, tonnage: tonnageExerciceFait(e) }))
    .filter((t) => t.tonnage > 0);

  // Ce que cette séance change : la charge de la prochaine fois, exercice par exercice.
  const modele = modeles.find((m) => m.id === seance.modeleId) ?? modeleDe(seance);
  const suite = seance.version === 'legere' ? [] : seance.exercices
    .filter((e) => passages(historique, e.slug).at(-1)?.date === seance.date)
    .map((e) => progresser(modele.lignes.find((l) => l.slug === e.slug) ?? modeleDe(seance).lignes.find((l) => l.slug === e.slug)!, historique));

  const fraiche = vientDeFinir.value === seance.id;
  const minutes = Math.max(1, Math.round(seance.dureeSec / 60));
  const series = seriesSeance(seance);

  return (
    <Ecran
      titre={seance.nom}
      sous={`${fraiche ? 'Enregistrée, ' : ''}${dateLongue(new Date(seance.date))}${seance.version ? `, version ${seance.version === 'legere' ? 'légère' : 'courte'}` : ''}`}
      onRetour={onRetour}
      pied={
        fraiche ? (
          <button type="button" class="bouton bouton--vert bouton--plein" onClick={() => { vientDeFinir.value = null; allerOnglet('/'); }}>
            Voir ma journée
          </button>
        ) : (
          <button type="button" class="bouton bouton--vert bouton--plein" onClick={onRefaire}>
            Refaire cette séance
          </button>
        )
      }
    >
      <div class="carte carte--hero">
        <Chiffre
          valeur={tonnage}
          ecart={reference ? tonnage - reference : undefined}
          reference="par rapport à la fois d'avant"
        />
        <div class="carte__barre">
          <BarreChargee
            troncons={troncons}
            reference={reference}
            libelleReference={precedente ? 'La fois d’avant' : undefined}
          />
        </div>
      </div>

      <ul class="stats stats--detail">
        <li class="stats__case">
          <span class="stats__valeur donnee">{minutes}</span>
          <span class="stats__nom">{pluriel(minutes, 'minute')}</span>
        </li>
        <li class="stats__case">
          <span class="stats__valeur donnee">{series}</span>
          <span class="stats__nom">{pluriel(series, 'série')} dures</span>
        </li>
        <li class="stats__case">
          <span class="stats__valeur donnee">{formatNombre(densite(seance))}</span>
          <span class="stats__nom">kg / minute</span>
        </li>
      </ul>

      {seance.version === 'legere' && <p class="texte note">Séance légère : elle entretient, mais elle ne compte pas dans ta progression.</p>}

      {suite.length > 0 && (
        <Section titre="La prochaine fois">
          <ul class="bloc bloc--lignes">
            {suite.map((l) => {
              const f = fiche(l.slug);
              return (
                <li key={l.slug}>
                  <div class="ligne">
                    <span class="ligne__texte">
                      <span class="ligne__nom">{f.nomFr}</span>
                      <span class="ligne__detail">{l.raison}</span>
                    </span>
                    <span class="ligne__valeur">{produitTonnage(f.type) ? `${formatCharge(l.charge)} kg` : `${l.vise} ${enSecondes(f.type) ? 's' : 'reps'}`}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {seance.note && (
        <aside class="note">
          <p class="champ__nom">Ta note</p>
          <p class="note__texte">{seance.note}</p>
        </aside>
      )}

      <Section titre={`${seance.exercices.length} ${pluriel(seance.exercices.length, 'exercice')}`}>
        <ul class="detail-exos">
          {seance.exercices.map((e) => {
            const f = fiche(e.slug);
            const t = tonnageExerciceFait(e);
            return (
              <li key={e.slug} class="detail-exo">
                <div class="detail-exo__tete">
                  <Illustration slug={f.slug} nom={f.nomFr} taille={36} />
                  <div class="detail-exo__nommage">
                    <p class="detail-exo__nom">{f.nomFr}</p>
                    <p class="detail-exo__meta">
                      {seriesDures(e.series)} {pluriel(seriesDures(e.series), 'série')}
                      {produitTonnage(f.type) ? ` · ${formatNombre(t)} kg` : ''}
                    </p>
                  </div>
                </div>

                <ol class="detail-series">
                  {e.series.map((s, j) => (
                    <li key={j} class="detail-serie" data-echauffement={s.echauffement}>
                      <span class="detail-serie__rang mono">
                        {s.echauffement
                          ? 'É'
                          : e.series.slice(0, j + 1).filter((x) => !x.echauffement).length}
                      </span>
                      <span class="detail-serie__valeurs mono">
                        {s.reps} × {formatCharge(s.charge)}
                        <span class="detail-serie__unite">{f.leste ? 'lest' : 'kg'}</span>
                      </span>
                      {s.rpe !== undefined && <span class="detail-serie__rpe">{nomRessenti(s.rpe)}</span>}
                      <span class="detail-serie__tonnage mono">
                        {s.echauffement || !produitTonnage(f.type)
                          ? '·'
                          : formatNombre(s.reps * s.charge)}
                      </span>
                    </li>
                  ))}
                </ol>
              </li>
            );
          })}
        </ul>
      </Section>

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
          titre="Supprimer cette séance ?"
          texte="Elle quitte l'historique, et les comparaisons de tonnage se recalculent sans elle."
          action="Supprimer de l'historique"
          icone="corbeille"
          onConfirmer={onSupprimer}
          onFermer={() => setAConfirmer(false)}
        />
      )}
    </Ecran>
  );
}
