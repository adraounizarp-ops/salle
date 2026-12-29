import { useEffect, useState } from 'preact/hooks';
import { cran, passages } from '../data/coach';
import { ligneNeuve } from '../data/magasin';
import { effort, enSecondes, formatCharge, pasEffort, pluriel, produitTonnage } from '../data/metriques';
import { fiche, type FicheExercice, type LigneModele, type Modele, type SeanceFaite } from '../data/modele';
import { exercicesConnus } from '../data/selection';
import { ChoixExercice } from '../ui/ChoixExercice';
import { Confirmation } from '../ui/Confirmation';
import { Ecran, Section } from '../ui/Ecran';
import { Feuille } from '../ui/Feuille';
import { Icone } from '../ui/Icone';
import { Illustration } from '../ui/Illustration';
import { Reglette } from '../ui/Reglette';
import './seance-editeur.css';

interface Props {
  modele: Modele;
  historique: SeanceFaite[];
  /** Tous les modèles : le sélecteur y puise le répertoire déjà pratiqué. */
  modeles: Modele[];
  /** true quand on part d'une séance vide. */
  nouvelle?: boolean;
  onAnnuler: () => void;
  onEnregistrer: (m: Modele) => void;
  /** Absent sur une séance qu'on vient de créer : il n'y a rien à supprimer. */
  onSupprimer?: () => void;
}

function lireBrouillon(cle: string): { nom: string; lignes: LigneModele[] } | null {
  try {
    const x = JSON.parse(localStorage.getItem(cle) ?? 'null');
    return x && typeof x.nom === 'string' && Array.isArray(x.lignes) ? x : null;
  } catch { return null; }
}

export function SeanceEditeur({
  modele,
  historique,
  modeles,
  nouvelle,
  onAnnuler,
  onEnregistrer,
  onSupprimer,
}: Props) {
  const cle = `salle-brouillon-${nouvelle ? 'nouvelle' : modele.id}`;
  const [depuis] = useState(() => lireBrouillon(cle));
  const [nom, setNom] = useState(depuis?.nom ?? modele.nom);
  const [lignes, setLignes] = useState<LigneModele[]>(depuis?.lignes ?? modele.lignes.map((l) => ({ ...l })));
  const [choix, setChoix] = useState(false);
  const [aSupprimer, setASupprimer] = useState(false);
  const [regle, setRegle] = useState<number | null>(null);

  const [aQuitter, setAQuitter] = useState(false);
  const change = nom.trim() !== modele.nom || JSON.stringify(lignes) !== JSON.stringify(modele.lignes);
  // Appli fermée ou page rechargée : on retrouve la séance là où on l'a laissée.
  useEffect(() => {
    try { if (change) localStorage.setItem(cle, JSON.stringify({ nom, lignes })); else localStorage.removeItem(cle); } catch { /* stockage plein : le brouillon ne survivra pas, rien d'autre */ }
  }, [nom, lignes]);
  const oublier = () => { try { localStorage.removeItem(cle); } catch { /* sans effet */ } };
  const doublon = modeles.some((m) => m.id !== modele.id && m.nom.trim().toLowerCase() === nom.trim().toLowerCase());
  /** Charge de la dernière fois : le modèle n'a pas à redemander ce que l'historique sait. */
  const derniereCharge = (slug: string) => Math.max(0, ...(passages(historique, slug).at(-1)?.series.map((s) => s.charge) ?? []));

  const majLigne = (i: number, modif: Partial<LigneModele>) =>
    setLignes((ls) => ls.map((l, j) => (i === j ? { ...l, ...modif } : l)));

  const deplacer = (i: number, pas: -1 | 1) =>
    setLignes((ls) => {
      const j = i + pas;
      if (j < 0 || j >= ls.length) return ls;
      const copie = [...ls];
      [copie[i], copie[j]] = [copie[j], copie[i]];
      return copie;
    });

  /** Le choix reste ouvert : on compose une séance entière d'affilée, un second appui retire. */
  const basculer = (f: FicheExercice) =>
    setLignes((ls) => {
      if (ls.some((l) => l.slug === f.slug)) return ls.filter((l) => l.slug !== f.slug);
      const connue = modeles.flatMap((m) => m.lignes).find((l) => l.slug === f.slug);
      return [...ls, { ...(connue ?? ligneNeuve(f.slug)), charge: derniereCharge(f.slug) || connue?.charge || 0 }];
    });

  const retirer = (i: number) => {
    setLignes((ls) => ls.filter((_, j) => j !== i));
    setRegle(null);
  };

  const valide = nom.trim().length > 0 && lignes.length > 0 && !doublon;

  return (
    <>
      <Ecran
        titre={nouvelle ? 'Nouvelle séance' : 'Modifier'}
        onRetour={() => (change ? setAQuitter(true) : onAnnuler())}
        pied={
          <div class="editeur__pied">
            <button
              type="button"
              class="bouton bouton--vert bouton--plein"
              disabled={!valide}
              onClick={() => { oublier(); onEnregistrer({ ...modele, nom: nom.trim(), lignes }); }}
            >
              Enregistrer
            </button>
          </div>
        }
      >
        <label class="champ">
          <span class="etiquette">Nom de la séance</span>
          <input
            class="champ__saisie"
            value={nom}
            placeholder="Push A"
            maxLength={40}
            onInput={(e) => setNom((e.target as HTMLInputElement).value)}
          />
        </label>
        {doublon && <p class="erreur" role="alert">Tu as déjà une séance à ce nom.</p>}

        <Section titre={lignes.length ? `${lignes.length} ${pluriel(lignes.length, 'exercice')}` : undefined}>
          {lignes.length > 0 && (
            <ol class="bloc bloc--lignes">
              {lignes.map((l, i) => {
                const f = fiche(l.slug);
                return (
                  <li key={`${l.slug}-${i}`}>
                    <button type="button" class="ligne" onClick={() => setRegle(i)}>
                      <span class="edit-ligne__rang donnee">{i + 1}</span>
                      <Illustration slug={f.slug} nom={f.nomFr} taille={38} />
                      <span class="ligne__texte">
                        <span class="ligne__nom">{f.nomFr}</span>
                        <span class="ligne__detail">
                          {l.series} {pluriel(l.series, 'série')} de {l.reps[0] === l.reps[1] ? '' : `${enSecondes(f.type) ? effort(f.type, l.reps[0]) : l.reps[0]} à `}{effort(f.type, l.reps[1])}
                          {produitTonnage(f.type) && l.charge > 0 ? `, départ à\u00a0${formatCharge(l.charge)}\u00a0kg` : ''}
                        </span>
                      </span>
                      <Icone nom="chevron-droit" taille={18} />
                    </button>
                  </li>
                );
              })}
            </ol>
          )}

          <button type="button" class="bouton bouton--fantome bouton--plein espace" onClick={() => setChoix(true)}>
            <Icone nom="plus" taille={18} />
            Ajouter un exercice
          </button>
        </Section>

        {onSupprimer && (
          <Section>
            <button
              type="button"
              class="bouton bouton--corail bouton--plein"
              onClick={() => setASupprimer(true)}
            >
              <Icone nom="corbeille" taille={16} />
              Supprimer la séance
            </button>
          </Section>
        )}
      </Ecran>

      {aSupprimer && onSupprimer && (
        <Confirmation
          titre={`Supprimer « ${modele.nom} » ?`}
          texte="Elle disparaît de tes séances. Ce que tu as déjà fait reste dans l'historique."
          action="Supprimer la séance"
          icone="corbeille"
          onConfirmer={() => { oublier(); onSupprimer?.(); }}
          onFermer={() => setASupprimer(false)}
        />
      )}

      {aQuitter && (
        <Confirmation
          titre="Quitter sans enregistrer ?"
          texte="Tes changements sur cette séance seront perdus."
          action="Quitter"
          onConfirmer={() => { oublier(); onAnnuler(); }}
          onFermer={() => setAQuitter(false)}
        />
      )}

      {choix && (
        <ChoixExercice
          fermer={lignes.length ? `Terminé (${lignes.length})` : 'Fermer'}
          dejaLa={lignes.map((l) => l.slug)}
          connus={exercicesConnus(historique, modeles)}
          onChoisir={basculer}
          onFermer={() => setChoix(false)}
        />
      )}

      {regle !== null && lignes[regle] && (
        <ReglageExercice
          ligne={lignes[regle]}
          index={regle}
          total={lignes.length}
          onModifier={(m) => majLigne(regle, m)}
          onDeplacer={(pas) => {
            deplacer(regle, pas);
            setRegle(regle + pas);
          }}
          onRetirer={() => retirer(regle)}
          onFermer={() => setRegle(null)}
        />
      )}
    </>
  );
}

// --- La feuille de réglage d'un exercice -------------------------------------

interface ReglageProps {
  ligne: LigneModele;
  index: number;
  total: number;
  onModifier: (m: Partial<LigneModele>) => void;
  onDeplacer: (pas: -1 | 1) => void;
  onRetirer: () => void;
  onFermer: () => void;
}

function ReglageExercice({
  ligne,
  index,
  total,
  onModifier,
  onDeplacer,
  onRetirer,
  onFermer,
}: ReglageProps) {
  const f = fiche(ligne.slug);
  const temps = enSecondes(f.type);
  const facteur = f.type === 'distance_duree' ? 60 : 1;
  const pas = pasEffort(f.type) / facteur;

  return (
    <Feuille titre={f.nomFr} sous={f.materiel} onFermer={onFermer}>
      <div class="reglage">
        <Reglette
          nom="Séries"
          valeur={ligne.series}
          pas={1}
          min={1}
          max={10}
          onChange={(v) => onModifier({ series: v })}
        />

        <Reglette
          nom={temps ? 'Durée, au moins' : 'Répétitions, au moins'}
          unite={temps ? (facteur === 60 ? 'min' : 's') : undefined}
          valeur={ligne.reps[0] / facteur}
          pas={pas}
          min={1}
          max={ligne.reps[1] / facteur}
          onChange={(v) => onModifier({ reps: [v * facteur, ligne.reps[1]] })}
        />

        <Reglette
          nom={temps ? 'Durée, au plus' : 'Répétitions, au plus'}
          suffixeValeur={produitTonnage(f.type) ? `atteint partout : + ${formatCharge(cran(f.slug, ligne.charge || undefined))} kg` : undefined}
          unite={temps ? (facteur === 60 ? 'min' : 's') : undefined}
          valeur={ligne.reps[1] / facteur}
          pas={pas}
          min={ligne.reps[0] / facteur}
          max={temps ? 600 : 60}
          onChange={(v) => onModifier({ reps: [Math.min(ligne.reps[0], v * facteur), v * facteur] })}
        />

        {produitTonnage(f.type) && (
          <Reglette
            nom={f.leste ? 'Lest' : 'Charge'}
            unite="kg"
            valeur={ligne.charge}
            suffixeValeur="sert à la première séance seulement"
            pas={cran(f.slug, ligne.charge) || 2.5}
            min={0}
            max={400}
            onChange={(v) => onModifier({ charge: v })}
          />
        )}

        <Reglette
          nom="Repos"
          unite="s"
          valeur={ligne.reposSec}
          pas={15}
          min={15}
          max={300}
          onChange={(v) => onModifier({ reposSec: v })}
        />

        <div class="reglage__ordre">
          <button
            type="button"
            class="bouton bouton--fantome"
            disabled={index === 0}
            onClick={() => onDeplacer(-1)}
          >
            Faire plus tôt
          </button>
          <button
            type="button"
            class="bouton bouton--fantome"
            disabled={index === total - 1}
            onClick={() => onDeplacer(1)}
          >
            Faire plus tard
          </button>
        </div>

        <button type="button" class="bouton bouton--corail bouton--plein" onClick={onRetirer}>
          <Icone nom="corbeille" taille={16} />
          Retirer de la séance
        </button>
      </div>
    </Feuille>
  );
}
