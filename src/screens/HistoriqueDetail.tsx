import { useState } from 'preact/hooks';
import { allerOnglet } from '../app/routeur';
import { passages, progresser } from '../data/coach';
import { vientDeFinir } from '../data/etat';
import { enregistrerSeance } from '../data/magasin';
import {
  decrireSerie, douteuse, effort,
  formatCharge,
  formatNombre,
  nomRessenti,
  pluriel,
  produitTonnage,
  seriesDures,
  type Serie,
} from '../data/metriques';
import { fiche, type Modele, type SeanceFaite, nommerMuscles } from '../data/modele';
import {
  dateLongue,
  modeleDe,
  seriesSeance,
  tonnageExerciceFait,
  tonnageSeance,
  estSport,
} from '../data/selection';
import { BarreChargee } from '../ui/BarreChargee';
import { Chiffre } from '../ui/Chiffre';
import { Confirmation } from '../ui/Confirmation';
import { annoncer } from '../ui/Annonce';
import { Ecran, Section } from '../ui/Ecran';
import { Feuille } from '../ui/Feuille';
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
  const [aCorriger, setACorriger] = useState<[number, number] | null>(null);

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
  // Une séance libre suit la fourchette de tes modèles, sinon le bilan et l'onglet Séance se contrediraient.
  const modele = modeles.find((m) => m.id === seance.modeleId) ?? { ...modeleDe(seance), lignes: modeles.flatMap((m) => m.lignes) };
  const suite = seance.version === 'legere' || estSport(seance) ? [] : seance.exercices
    .filter((e) => passages(historique, e.slug).at(-1)?.date === seance.date)
    .map((e) => progresser(modele.lignes.find((l) => l.slug === e.slug) ?? modeleDe(seance).lignes.find((l) => l.slug === e.slug)!, historique));

  const fraiche = vientDeFinir.value === seance.id;
  const sport = estSport(seance);
  const minutes = Math.max(1, Math.round(seance.dureeSec / 60));
  const series = seriesSeance(seance);
  // Moins de kilos parce que la charge a monté : ce n'est pas un recul, il faut le dire.
  const max = (e: { series: Serie[] }) => Math.max(0, ...e.series.filter((s) => !s.echauffement).map((s) => s.charge));
  const alourdis = precedente ? seance.exercices.filter((e) => { const a = precedente.exercices.find((x) => x.slug === e.slug); return a && max(e) > max(a); }).length : 0;

  return (
    <Ecran
      titre={seance.nom}
      sous={`${fraiche ? 'Enregistrée, ' : ''}${dateLongue(new Date(seance.date))}, ${minutes}\u00a0min${sport ? '' : `, ${series} ${pluriel(series, 'série')}`}${seance.version ? `, version ${seance.version === 'legere' ? 'légère' : 'courte'}` : ''}`}
      onRetour={onRetour}
      pied={
        fraiche ? (
          <button type="button" class="bouton bouton--vert bouton--plein" onClick={() => { vientDeFinir.value = null; allerOnglet('/'); }}>
            Voir ma journée
          </button>
        ) : sport ? undefined : (
          <button type="button" class="bouton bouton--vert bouton--plein" onClick={onRefaire}>
            Refaire cette séance
          </button>
        )
      }
    >
      {tonnage > 0 && <div class="carte carte--hero">
        <Chiffre
          valeur={tonnage}
          ecart={reference ? Math.round(tonnage) - Math.round(reference) : undefined}
          neutre={(alourdis > 0 && tonnage < reference) || Math.abs(tonnage - reference) < reference * 0.02}
          reference="par rapport à la fois d'avant"
        />
        <div class="carte__barre">
          <BarreChargee
            troncons={troncons}
            reference={reference}
            libelleReference={precedente ? 'La fois d’avant' : undefined}
            echelle={Math.max(tonnage, reference)}
          />
        </div>
        {alourdis > 0 && tonnage < reference && <p class="gris espace">Plus lourd sur {alourdis} {pluriel(alourdis, 'exercice')}, donc moins de répétitions : ce total plus bas est normal.</p>}
      </div>}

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
                    <span class="ligne__valeur">{produitTonnage(f.type) ? `${formatCharge(l.charge)} kg` : effort(f.type, l.vise)}<span class="gris">{produitTonnage(f.type) ? `${l.series} × ${l.vise}` : `${l.series} ${pluriel(l.series, 'série')}`}</span></span>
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

      <Section titre={sport ? undefined : `${seance.exercices.length} ${pluriel(seance.exercices.length, 'exercice')}`}>
        <ul class="detail-exos">
          {seance.exercices.map((e, iE) => {
            const f = fiche(e.slug);
            const t = tonnageExerciceFait(e);
            return (
              <li key={`${e.slug}-${iE}`} class="detail-exo">
                <div class="detail-exo__tete">
                  <Illustration slug={f.slug} nom={f.nomFr} taille={36} />
                  <div class="detail-exo__nommage">
                    <p class="detail-exo__nom">{f.nomFr}</p>
                    <p class="detail-exo__meta">
                      {sport ? (nommerMuscles(e.slug) ? `Compte dans la fatigue de ${nommerMuscles(e.slug)}, pas dans tes séries` : 'Compte dans tes calories, pas dans tes séries') : `${seriesDures(e.series)} ${pluriel(seriesDures(e.series), 'série')}`}
                      {produitTonnage(f.type) ? `, ${formatNombre(t)} kg` : ''}
                    </p>
                  </div>
                </div>

                <ol class="detail-series">
                  {e.series.map((s, j) => (
                    <li key={j}>
                      <button type="button" class="detail-serie" data-echauffement={s.echauffement} onClick={() => setACorriger([iE, j])} aria-label={`Corriger la série ${j + 1} : ${decrireSerie(s, f.type)}`}>
                      <span class="detail-serie__rang donnee">
                        {s.echauffement
                          ? 'É'
                          : e.series.slice(0, j + 1).filter((x) => !x.echauffement).length}
                      </span>
                      <span class="detail-serie__valeurs donnee">{decrireSerie(s, f.type)}{f.leste && s.charge > 0 && ' de lest'}</span>
                      {s.rpe !== undefined && <span class="detail-serie__rpe">{nomRessenti(s.rpe)}</span>}
                      <Icone nom="crayon" taille={14} />
                      </button>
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

      {aCorriger && seance.exercices[aCorriger[0]]?.series[aCorriger[1]] && <Correction seance={seance} place={aCorriger} onFermer={() => setACorriger(null)} />}

      {aConfirmer && (
        <Confirmation
          titre="Supprimer cette séance ?"
          texte="Tes progrès et tes prochaines charges se recalculent sans elle."
          action="Supprimer de l'historique"
          icone="corbeille"
          onConfirmer={onSupprimer}
          onFermer={() => setAConfirmer(false)}
        />
      )}
    </Ecran>
  );
}

/** Un chiffre faux dans l'historique fausse toutes les charges d'après : il doit pouvoir se corriger. */
function Correction({ seance, place: [iE, iS], onFermer }: { seance: SeanceFaite; place: [number, number]; onFermer: () => void }) {
  const e = seance.exercices[iE];
  const s = e.series[iS];
  const f = fiche(e.slug);
  const facteur = f.type === 'distance_duree' ? 60 : 1;
  const [reps, setReps] = useState(formatCharge(s.reps / facteur));
  const [charge, setCharge] = useState(formatCharge(s.charge));
  const [rpe, setRpe] = useState(s.rpe);
  const [erreur, setErreur] = useState('');
  const nombre = (t: string) => (t.trim() === '' ? NaN : Number(t.replace(',', '.')));

  const ecrire = async (series: Serie[]) => {
    const avant = seance;
    const exercices = seance.exercices.map((x, i) => (i === iE ? { ...x, series } : x)).filter((x) => x.series.length > 0);
    await enregistrerSeance({ ...seance, exercices });
    annoncer(series.length < e.series.length ? 'Série retirée' : 'Série corrigée', () => void enregistrerSeance(avant));
    onFermer();
  };
  const enregistrer = () => {
    const r = nombre(reps) * facteur;
    const c = produitTonnage(f.type) ? nombre(charge) : 0;
    if (!Number.isInteger(r) || r < 0) return setErreur(facteur === 60 ? 'Vérifie la durée.' : 'Un nombre entier de répétitions.');
    if (!Number.isFinite(c) || c < 0) return setErreur('Vérifie la charge.');
    if (douteuse(f.type, r, c)) return setErreur(`${decrireSerie({ ...s, reps: r, charge: c }, f.type)}, c'est trop pour être vrai.`);
    void ecrire(e.series.map((x, i) => (i === iS ? { ...x, reps: r, charge: c, ...(rpe !== undefined ? { rpe } : {}) } : x)));
  };
  const champ = (nom: string, v: string, set: (t: string) => void) => (
    <label class="champ"><span class="champ__nom">{nom}</span><input class="champ__saisie donnee" inputMode="decimal" value={v} onFocus={(x) => (x.target as HTMLInputElement).select()} onInput={(x) => { setErreur(''); set((x.target as HTMLInputElement).value); }} /></label>
  );
  const seule = seance.exercices.length === 1 && e.series.length === 1;

  return (
    <Feuille titre={f.nomFr} sous={`Série ${iS + 1}`} onFermer={onFermer} pied={<>{erreur && <p class="erreur" role="alert">{erreur}</p>}<button type="button" class="bouton bouton--vert bouton--plein" onClick={enregistrer}>Corriger</button>{!seule && <button type="button" class="bouton bouton--corail bouton--plein" onClick={() => void ecrire(e.series.filter((_, i) => i !== iS))}>Retirer cette série</button>}</>}>
      <div class="pile">
        <div class={produitTonnage(f.type) ? 'deux' : undefined}>
          {champ(f.type === 'distance_duree' ? 'Minutes' : f.type === 'duree' ? 'Secondes' : 'Répétitions', reps, setReps)}
          {produitTonnage(f.type) && champ(f.leste ? 'Lest, kg' : 'Charge, kg', charge, setCharge)}
        </div>
        {!s.echauffement && (
          <div class="champ">
            <span class="champ__nom">Ressenti</span>
            <div class="doses">{([[7, 'Facile'], [8.5, 'Juste'], [10, 'À fond']] as [number, string][]).map(([v, nom]) => <button key={v} type="button" class="filtre" data-actif={rpe !== undefined && nomRessenti(rpe) === nom} onClick={() => setRpe(v)}>{nom}</button>)}</div>
          </div>
        )}
      </div>
    </Feuille>
  );
}
