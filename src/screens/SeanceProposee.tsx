import { useState } from 'preact/hooks';
import { effort, formatCharge, formatNombre, pluriel, produitTonnage, tonnageExercice } from '../data/metriques';
import type { Proposition, Version } from '../data/coach';
import { proposables } from '../data/programme';
import { avis, choixDuCoach, modeleChoisi, modeleRegarde, monCoucher, profilActif, proposition, seancesDuJour, versionConseillee } from '../data/etat';
import { abandonner, enCours, modeles } from '../data/magasin';
import { fiche } from '../data/modele';
import { horloge } from '../data/suivi';
import { BarreChargee } from '../ui/BarreChargee';
import { Confirmation } from '../ui/Confirmation';
import { Ecran, Section } from '../ui/Ecran';
import { FeuilleSport } from '../ui/FeuilleSport';
import { Icone } from '../ui/Icone';
import { Illustration } from '../ui/Illustration';
import { Dessin } from '../ui/Mouvement';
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
  const [aAbandonner, setAAbandonner] = useState(false);
  const [sport, setSport] = useState(false);
  const p = proposition(version);
  const conseil = avis.value;
  const courante = enCours.value;
  // Ce que ton matériel permet d'abord, le reste ensuite.
  const faisables = new Set(proposables(modeles.value, profilActif.value).map((m) => m.id));
  const autres = modeles.value.filter((m) => m.id !== modeleRegarde.value?.id && m.lignes.length > 0).sort((a, b) => Number(faisables.has(b.id)) - Number(faisables.has(a.id)));

  // Une séance entamée passe avant tout conseil : on la reprend, ou on la ferme.
  if (courante) {
    // L'échauffement ne compte pas, comme dans le bilan.
    const series = courante.exercices.flatMap((e) => e.series).filter((s) => !s.echauffement);
    const faites = series.filter((s) => s.faite).length;
    const kg = courante.exercices.reduce((t, e) => t + tonnageExercice(e.series, fiche(e.slug).type, true), 0);
    return (
      <Ecran titre={courante.nom} sous={`En cours, commencée à ${horloge(new Date(courante.debut).getHours() * 60 + new Date(courante.debut).getMinutes())}`} pied={<button type="button" class="bouton bouton--vert bouton--plein" onClick={onReprendre}>Reprendre</button>}>
        <div class="pile">
          <p class="texte">{faites} {pluriel(faites, 'série faite', 'séries faites')} sur {series.length}{kg > 0 && `, ${formatNombre(kg)} kg`}.</p>
          <ul class="bloc bloc--lignes">
            {courante.exercices.map((e, i) => {
              const dures = e.series.filter((s) => !s.echauffement);
              const n = dures.filter((s) => s.faite).length;
              return (
                <li key={`${e.slug}-${i}`}>
                  <div class="ligne">
                    <Illustration slug={e.slug} nom={fiche(e.slug).nomFr} taille={44} />
                    <span class="ligne__texte"><span class="ligne__nom">{fiche(e.slug).nomFr}</span></span>
                    <span class="ligne__valeur">{n} / {dures.length}<span class="gris">{pluriel(dures.length, 'série')}</span></span>
                  </div>
                </li>
              );
            })}
          </ul>
          <button type="button" class="bouton bouton--fantome bouton--plein" onClick={() => setSport(true)}>Noter un sport</button>
          <button type="button" class="bouton bouton--corail bouton--plein" onClick={() => (faites ? setAAbandonner(true) : void abandonner())}>Abandonner cette séance</button>
        </div>
        {aAbandonner && (
          <Confirmation
            titre="Abandonner cette séance ?"
            texte={`${faites} ${pluriel(faites, 'série faite sera perdue', 'séries faites seront perdues')}. Pour ${faites > 1 ? 'les' : 'la'} garder, reprends la séance puis touche « Terminer ».`}
            action="Abandonner la séance"
            onConfirmer={() => { setAAbandonner(false); void abandonner(); }}
            onFermer={() => setAAbandonner(false)}
          />
        )}
        {sport && <FeuilleSport onFermer={() => setSport(false)} />}
      </Ecran>
    );
  }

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
      sous={`${ici ? (faite ? 'Conseillée la prochaine fois' : conseil === 'seance' ? 'Conseillée aujourd’hui' : 'Conseillée demain') : 'Ton choix'}, environ ${p.minutes} min`}
      pied={
        <button type="button" class={`bouton ${conseil === 'repos' ? 'bouton--fantome' : 'bouton--vert'} bouton--plein`} onClick={() => onDemarrer(p)}>
          {conseil === 'repos' ? 'Commencer quand même' : 'Commencer'}
        </button>
      }
    >
      <div class="pile">
        <Segmente<Version>
          etiquette="Version de la séance"
          options={[{ id: 'prevue', nom: 'Prévue' }, { id: 'courte', nom: 'Courte' }, { id: 'legere', nom: 'Légère' }]}
          valeur={version}
          onChange={setVersion}
        />

        <p class="texte">{faite && faite.modeleId !== p.modele.id && `${faite.nom}, c’est fait pour aujourd’hui. Celle-ci est la suivante. `}{!faite && conseil === 'repos' && 'Aujourd’hui, le repos passe avant. '}{!faite && conseil === 'tard' && `Commencée maintenant, elle finirait trop près de ton coucher, à ${horloge(monCoucher.value.coucher)}. `}{p.raison}</p>

        <ul class="bloc bloc--lignes">
          {p.lignes.map((l) => {
            const f = fiche(l.slug);
            const enCharge = produitTonnage(f.type);
            return (
              <li key={l.slug}>
                <div class="ligne">
                  <Dessin slug={l.slug} taille={52} />
                  <span class="ligne__texte">
                    <span class="ligne__nom">{f.nomFr}</span>
                    <span class="ligne__detail">{l.sens === 'neuf' ? f.muscle : l.raison}</span>
                  </span>
                  <span class="ligne__valeur">
                    {enCharge ? (l.charge > 0 ? `${formatCharge(l.charge)} kg` : 'à noter') : effort(f.type, l.vise)}
                    <span class="gris">{enCharge ? `${l.series} × ${l.vise}` : `${l.series} ${pluriel(l.series, 'série')}`}</span>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        {p.tonnage > 0 && p.lignes.every((l) => !produitTonnage(fiche(l.slug).type) || l.charge > 0) && (
          <div class="bloc">
            <div class="bloc__tete">
              <h2 class="bloc__titre">Tonnage prévu, par exercice</h2>
              <span class="ligne__valeur">{formatNombre(p.tonnage)} kg</span>
            </div>
            <BarreChargee
              troncons={p.lignes.filter((l) => produitTonnage(fiche(l.slug).type) && l.charge > 0).map((l) => ({ id: l.slug, libelle: fiche(l.slug).nomFr, tonnage: l.series * l.vise * l.charge }))}
              reference={version === 'prevue' ? p.reference : 0}
              libelleReference="La dernière fois"
              echelle={Math.max(p.tonnage, version === 'prevue' ? p.reference : 0)}
            />
            {version === 'prevue' && p.tonnage < p.reference && p.lignes.some((l) => l.sens === 'monte') && (
              <p class="gris espace">Moins de kilos que la dernière fois, et c'est voulu : la charge monte, donc les répétitions baissent.</p>
            )}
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
          <li>
            <button type="button" class="ligne" onClick={onLibre}>
              <span class="ligne__texte">
                <span class="ligne__nom">Séance libre</span>
                <span class="ligne__detail">Tu choisis les exercices en route</span>
              </span>
              <Icone nom="chevron-droit" taille={18} />
            </button>
          </li>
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
            <button type="button" class="ligne" onClick={() => setSport(true)}>
              <span class="ligne__texte">
                <span class="ligne__nom">Noter un sport</span>
                <span class="ligne__detail">Badminton, course, vélo : une durée suffit</span>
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

      {sport && <FeuilleSport onFermer={() => setSport(false)} />}
    </Ecran>
  );
}
