import { useCallback, useEffect, useState } from 'preact/hooks';
import { useEcranAllume } from '../app/ecranAllume';
import { reveillerLeSon } from '../app/son';
import { cran } from '../data/coach';
import { resumerChargement } from '../data/disques';
import { enSecondes, formatCharge, formatDuree, formatNombre, pluriel, produitTonnage, tonnageExercice, type Serie } from '../data/metriques';
import { ajouterExercice } from '../data/magasin';
import { fiche, type SeanceEnCours } from '../data/modele';
import { BandeH } from '../ui/BandeH';
import { BarreChargee } from '../ui/BarreChargee';
import { ChoixExercice } from '../ui/ChoixExercice';
import { Confirmation } from '../ui/Confirmation';
import { Feuille } from '../ui/Feuille';
import { Icone } from '../ui/Icone';
import { Illustration } from '../ui/Illustration';
import { Pave } from '../ui/Pave';
import { Repos } from '../ui/Repos';
import './execution.css';

type Champ = 'reps' | 'charge';

/** Le ressenti valide la série. Les notes sont celles de l'échelle d'effort (RPE). */
const RESSENTIS = [
  { nom: 'Facile', aide: '3 ou plus en réserve', rpe: 7 },
  { nom: 'Juste', aide: '1 ou 2 en réserve', rpe: 8.5 },
  { nom: 'À fond', aide: 'plus une de plus', rpe: 10 },
];

interface Props {
  seance: SeanceEnCours;
  /** Le répertoire personnel, pour le sélecteur d'exercices. */
  connus: string[];
  onChangement: (s: SeanceEnCours) => void;
  /** Sortie sans clore : la séance reste reprenable. */
  onQuitter: () => void;
  onAbandonner: () => void;
  onTerminer: (note?: string) => void;
  avecSon: boolean;
}

export function Execution({ seance, connus, onChangement, onQuitter, onAbandonner, onTerminer, avecSon }: Props) {
  const [iExo, setIExo] = useState(() => Math.max(0, seance.exercices.findIndex((e) => e.series.some((s) => !s.faite))));
  /** Série rouverte pour correction ; sinon on est sur la première non faite. */
  const [reprise, setReprise] = useState<number | null>(null);
  const [pave, setPave] = useState<Champ | null>(null);
  const [brouillon, setBrouillon] = useState<string | null>(null);
  const [repos, setRepos] = useState<{ total: number; prochaine: string; vers: number } | null>(null);
  const [bilan, setBilan] = useState(false);
  const [options, setOptions] = useState(false);
  const [choix, setChoix] = useState<'ajouter' | 'remplacer' | null>(seance.exercices.length === 0 ? 'ajouter' : null);
  const [aAbandonner, setAAbandonner] = useState(false);
  const [note, setNote] = useState('');
  const [chrono, setChrono] = useState(() => Math.floor((Date.now() - seance.debut) / 1000));

  // Tant qu'on est sur cet écran, l'iPhone ne s'endort pas.
  useEcranAllume(true);

  useEffect(() => {
    const t = setInterval(() => setChrono(Math.floor((Date.now() - seance.debut) / 1000)), 1000);
    return () => clearInterval(t);
  }, [seance.debut]);

  const finRepos = useCallback(() => {
    setRepos((r) => {
      if (r) setIExo(r.vers);
      return null;
    });
  }, []);

  const exo = seance.exercices[iExo];
  const f = exo ? fiche(exo.slug) : null;
  const iLibre = exo ? exo.series.findIndex((s) => !s.faite) : -1;
  const iSerie = reprise ?? iLibre;
  const active: Serie | undefined = exo?.series[iSerie];
  const enCharge = f ? produitTonnage(f.type) : false;

  const troncons = seance.exercices
    .map((e) => ({ id: e.slug, libelle: fiche(e.slug).nomFr, tonnage: tonnageExercice(e.series, fiche(e.slug).type, true) }))
    .filter((t) => t.tonnage > 0);
  const tonnage = troncons.reduce((t, x) => t + x.tonnage, 0);
  const faites = seance.exercices.reduce((n, e) => n + e.series.filter((s) => s.faite).length, 0);
  const enAttente = seance.exercices.reduce((n, e) => n + e.series.filter((s) => !s.faite).length, 0);

  const ecrireSeries = (series: Serie[], modif: Partial<SeanceEnCours> = {}) =>
    onChangement({ ...seance, ...modif, exercices: seance.exercices.map((e, i) => (i === iExo ? { ...e, series } : e)) });

  /** Une charge corrigée vaut aussi pour les séries d'après : on ne retape pas trois fois 65. */
  const majActive = (modif: Partial<Serie>) => {
    if (!exo) return;
    ecrireSeries(exo.series.map((s, j) => {
      if (j === iSerie) return { ...s, ...modif };
      return reprise === null && modif.charge !== undefined && j > iSerie && !s.faite && !s.echauffement ? { ...s, charge: modif.charge } : s;
    }));
  };

  const pas = pave === 'charge' && exo ? cran(exo.slug) || 2.5 : 1;
  const pasCharge = exo ? cran(exo.slug) || 2.5 : 2.5;
  const bouger = (champ: Champ, delta: number) => {
    if (!active) return;
    setBrouillon(null);
    majActive({ [champ]: Math.max(champ === 'reps' ? 1 : 0, Math.round((active[champ] + delta) * 100) / 100) });
  };

  const touche = (t: string) => {
    if (!active || !pave) return;
    if (t === '+' || t === '-') return bouger(pave, t === '+' ? pas : -pas);
    if (t === 'idem') {
      const avant = exo.series[iSerie - 1];
      setBrouillon(null);
      if (avant) majActive({ reps: avant.reps, charge: avant.charge });
      return;
    }
    if (t === ',' && (pave === 'reps' || (brouillon ?? '').includes(','))) return;
    const long = t === 'effacer' ? (brouillon ?? formatCharge(active[pave])).slice(0, -1) : ((brouillon ?? '') + t).slice(0, 5);
    setBrouillon(long);
    const n = Number(long.replace(',', '.')) || 0;
    majActive({ [pave]: pave === 'reps' ? Math.min(999, Math.round(n)) : Math.min(999, n) });
  };
  const ouvrirPave = (c: Champ) => {
    setPave(pave === c ? null : c);
    setBrouillon(null);
  };

  const decrire = (s: Serie, slug: string) => {
    const x = fiche(slug);
    if (enSecondes(x.type)) return `${s.reps} s`;
    if (x.type !== 'charge_reps') return `${s.reps} reps`;
    return s.charge > 0 ? `${s.reps} × ${formatCharge(s.charge)} kg` : `${s.reps} reps`;
  };

  const valider = (rpe: number) => {
    if (!active || !exo || !f) return;
    // Première fois : l'app ne connaît pas la charge, il faut la dire avant de noter.
    if (enCharge && !f.leste && active.charge === 0) {
      setPave('charge');
      setBrouillon('');
      return;
    }
    // Le contexte audio ne peut naître que d'un geste : celui-ci précède toujours le repos.
    if (avecSon) reveillerLeSon();
    setPave(null);
    setBrouillon(null);
    const suite = exo.series.map((s, j) => {
      if (j === iSerie) return { ...s, reps: Math.max(1, s.reps), rpe, faite: true };
      return s;
    });
    ecrireSeries(suite, { derniereSerie: Date.now() });
    if (reprise !== null) {
      setReprise(null);
      return;
    }

    const j = suite.findIndex((s) => !s.faite);
    if (j >= 0) {
      setRepos({ total: seance.reposParExercice[exo.slug] ?? 120, prochaine: `Série ${j + 1}, ${decrire(suite[j], exo.slug)}`, vers: iExo });
      return;
    }
    // L'exercice est fini : on file au premier qui ne l'est pas, dans l'ordre puis depuis le début.
    const reste = seance.exercices.map((e, i) => ({ e, i })).filter(({ e, i }) => i !== iExo && e.series.some((s) => !s.faite));
    const suivant = reste.find(({ i }) => i > iExo) ?? reste[0];
    if (suivant) setRepos({ total: seance.reposParExercice[exo.slug] ?? 120, prochaine: `${fiche(suivant.e.slug).nomFr}, ${decrire(suivant.e.series.find((s) => !s.faite)!, suivant.e.slug)}`, vers: suivant.i });
    else setBilan(true);
  };

  const choisirExo = (i: number) => {
    setIExo(i);
    setReprise(null);
    setPave(null);
    setBrouillon(null);
  };

  const retirer = () => {
    const exercices = seance.exercices.filter((_, i) => i !== iExo);
    onChangement({ ...seance, exercices });
    choisirExo(Math.max(0, Math.min(iExo, exercices.length - 1)));
    setOptions(false);
  };

  const surChoix = (slug: string) => {
    if (choix === 'remplacer' && exo) {
      onChangement(ajouterExercice({ ...seance, exercices: seance.exercices.filter((_, i) => i !== iExo) }, slug, iExo));
      choisirExo(iExo);
    } else {
      onChangement(ajouterExercice(seance, slug));
      choisirExo(seance.exercices.length);
    }
    setChoix(null);
  };

  const plusLourd = exo && active && enCharge && (seance.chargeAvant?.[exo.slug] ?? Infinity) < active.charge;

  return (
    <div class="exec">
      <header class="exec__entete">
        <div class="exec__barre">
          <button type="button" class="exec__quitter pressable" onClick={onQuitter} aria-label="Mettre la séance de côté">
            <Icone nom="chevron-gauche" taille={22} />
          </button>
          <h1 class="exec__nom">{seance.nom}</h1>
          <span class="exec__chrono donnee">{formatDuree(chrono)}</span>
          <button type="button" class="exec__fin" onClick={() => setBilan(true)}>
            Terminer
          </button>
        </div>
        <BarreChargee troncons={troncons} reference={seance.referenceSeance} taille="rail" />
        <p class="exec__compte donnee">
          {formatNombre(tonnage)} kg soulevés
          {seance.referenceSeance > 0 && `, ${formatNombre(seance.referenceSeance)} la dernière fois`}
        </p>
      </header>

      <BandeH class="rail" etiquette="Exercices de la séance">
        {seance.exercices.map((e, i) => {
          const fini = e.series.every((s) => s.faite);
          return (
            <button key={`${e.slug}-${i}`} type="button" class="rail__pastille" data-actif={i === iExo} data-fini={fini} onClick={() => choisirExo(i)} aria-current={i === iExo ? 'true' : undefined} aria-label={fiche(e.slug).nomFr}>
              <Illustration slug={e.slug} nom={fiche(e.slug).nomFr} taille={28} />
              {fini && (
                <span class="rail__coche">
                  <Icone nom="coche" taille={11} />
                </span>
              )}
            </button>
          );
        })}
        <button type="button" class="rail__pastille" onClick={() => setChoix('ajouter')} aria-label="Ajouter un exercice">
          <Icone nom="plus" taille={20} />
        </button>
      </BandeH>

      <main class="exec__corps">
        {!exo || !f ? (
          <div class="exec__vide">
            <p>Choisis ton premier exercice. Les suivants s'ajoutent en route.</p>
            <button type="button" class="bouton bouton--vert bouton--plein" onClick={() => setChoix('ajouter')}>
              Choisir un exercice
            </button>
          </div>
        ) : (
          <>
            <div class="encours">
              <Illustration slug={f.slug} nom={f.nomFr} anime taille={72} />
              <div class="encours__nommage">
                <h2 class="encours__nom">{f.nomFr}</h2>
                {seance.raisons?.[exo.slug] && <p class="encours__raison">{seance.raisons[exo.slug]}</p>}
              </div>
              <button type="button" class="encours__options pressable" onClick={() => setOptions(true)} aria-label="Modifier cet exercice">
                <Icone nom="crayon" taille={18} />
              </button>
            </div>

            <ol class="series">
              {exo.series.map((s, j) => (
                <li key={j}>
                  <button
                    type="button"
                    class="serie"
                    data-etat={j === iSerie ? 'active' : s.faite ? 'faite' : 'a-venir'}
                    disabled={!s.faite && j !== iSerie}
                    onClick={() => s.faite && setReprise(reprise === j ? null : j)}
                    aria-label={s.faite ? `Corriger la série ${j + 1} : ${decrire(s, exo.slug)}` : `Série ${j + 1}`}
                  >
                    <span class="serie__rang">{s.echauffement ? 'Échauff.' : `Série ${exo.series.slice(0, j + 1).filter((x) => !x.echauffement).length}`}</span>
                    <span class="serie__valeur donnee">{s.faite || j === iSerie ? decrire(s, exo.slug).replace(' kg', '') : 'à faire'}</span>
                  </button>
                </li>
              ))}
            </ol>

            {active && (
              <div class="saisie">
                {enCharge && (
                  <Valeur
                    valeur={pave === 'charge' && brouillon !== null ? brouillon || '0' : formatCharge(active.charge)}
                    unite={f.leste ? 'kg de lest' : 'kg'}
                    choisi={pave === 'charge'}
                    pas={pasCharge}
                    nom="la charge"
                    onMoins={() => bouger('charge', -pasCharge)}
                    onPlus={() => bouger('charge', pasCharge)}
                    onOuvrir={() => ouvrirPave('charge')}
                  />
                )}
                <Valeur
                  valeur={pave === 'reps' && brouillon !== null ? brouillon || '0' : String(active.reps)}
                  unite={enSecondes(f.type) ? 'secondes' : pluriel(active.reps, 'répétition')}
                  choisi={pave === 'reps'}
                  pas={1}
                  nom="les répétitions"
                  onMoins={() => bouger('reps', -1)}
                  onPlus={() => bouger('reps', 1)}
                  onOuvrir={() => ouvrirPave('reps')}
                />
                {f.materiel === 'Barre' && active.charge > 0 && <p class="saisie__aide">{resumerChargement(active.charge)}</p>}
                {enCharge && !f.leste && active.charge === 0 && <p class="saisie__aide">Mets la charge que tu prends. Je proposerai la suivante.</p>}
                {plusLourd && <p class="saisie__aide">Plus lourd que la dernière fois : une ou deux répétitions de moins, c'est normal.</p>}
              </div>
            )}

            {!active && (
              <div class="exec__vide">
                <p>Exercice terminé. Touche une série pour la corriger.</p>
                {enAttente > 0 ? (
                  <button type="button" class="bouton bouton--fantome bouton--plein" onClick={() => choisirExo(seance.exercices.findIndex((e) => e.series.some((s) => !s.faite)))}>
                    Exercice suivant
                  </button>
                ) : (
                  <button type="button" class="bouton bouton--vert bouton--plein" onClick={() => setBilan(true)}>
                    Terminer la séance
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {active && pave && <Pave pas={pas} idemPossible={iSerie > 0} onTouche={touche} onValider={() => ouvrirPave(pave)} libelleValider="OK" />}

      {active && !pave && (
        <div class="ressenti">
          <p class="ressenti__titre">{reprise !== null ? `Corriger la série ${iSerie + 1}` : `Série ${iSerie + 1} finie ? Dis comment c'était`}</p>
          <div class="ressenti__choix">
            {RESSENTIS.map((r) => (
              <button key={r.nom} type="button" class="ressenti__bouton" data-appuye={r.nom === 'Juste'} onClick={() => valider(r.rpe)}>
                <span class="ressenti__nom">{r.nom}</span>
                <span class="ressenti__aide">{r.aide}</span>
              </button>
            ))}
          </div>
          {reprise !== null && (
            <button type="button" class="ressenti__annuler" onClick={() => { ecrireSeries(exo.series.map((s, j) => (j === iSerie ? { ...s, faite: false, rpe: undefined } : s))); setReprise(null); }}>
              Annuler cette série
            </button>
          )}
        </div>
      )}

      {options && exo && f && (
        <Feuille titre={f.nomFr} onFermer={() => setOptions(false)}>
          <div class="pile">
            <button type="button" class="bouton bouton--fantome bouton--plein" onClick={() => { const d = exo.series[exo.series.length - 1] ?? { reps: 10, charge: 0 }; ecrireSeries([...exo.series, { reps: d.reps, charge: d.charge, echauffement: false, faite: false }]); setOptions(false); }}>
              Ajouter une série
            </button>
            <button type="button" class="bouton bouton--fantome bouton--plein" disabled={exo.series.length < 2 || iLibre < 0} onClick={() => { ecrireSeries(exo.series.filter((_, j) => j !== exo.series.length - 1)); setOptions(false); }}>
              Enlever la dernière série
            </button>
            <button type="button" class="bouton bouton--fantome bouton--plein" onClick={() => { setOptions(false); setChoix('remplacer'); }}>
              Remplacer l'exercice
            </button>
            <button type="button" class="bouton bouton--corail bouton--plein" onClick={retirer}>
              {exo.series.some((s) => s.faite) ? 'Retirer, séries faites comprises' : "Retirer l'exercice"}
            </button>
          </div>
        </Feuille>
      )}

      {choix && <ChoixExercice dejaLa={seance.exercices.map((e) => e.slug)} connus={connus} onChoisir={(x) => surChoix(x.slug)} onFermer={() => setChoix(null)} />}

      {bilan && (
        <Feuille
          titre="Fin de séance"
          sous={`${formatNombre(tonnage)} kg, ${faites} ${pluriel(faites, 'série')}, ${formatDuree(chrono)}`}
          onFermer={() => setBilan(false)}
          pied={
            <>
              <button type="button" class="bouton bouton--vert bouton--plein" disabled={faites === 0} onClick={() => onTerminer(note)}>
                Enregistrer la séance
              </button>
              <button type="button" class="bouton bouton--corail bouton--plein" onClick={() => setAAbandonner(true)}>
                Abandonner sans enregistrer
              </button>
            </>
          }
        >
          <div class="pile">
            {enAttente > 0 && (
              <p class="fin__avertissement">
                {faites === 0
                  ? "Aucune série n'est validée : il n'y a rien à enregistrer."
                  : `${enAttente} ${pluriel(enAttente, 'série non faite', 'séries non faites')} : ${enAttente >= 2 ? 'elles ne seront pas enregistrées' : 'elle ne sera pas enregistrée'}.`}
              </p>
            )}
            <label class="champ">
              <span class="champ__nom">Note, si tu veux</span>
              <textarea class="champ__saisie champ__saisie--texte" rows={3} placeholder="Mal dormi, dos sensible…" value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} />
            </label>
          </div>
        </Feuille>
      )}

      {aAbandonner && (
        <Confirmation
          titre="Abandonner cette séance ?"
          texte={faites === 0 ? "Aucune série n'est validée : tu ne perds rien." : `${faites} ${pluriel(faites, 'série faite sera perdue', 'séries faites seront perdues')}. La séance n'ira pas dans l'historique.`}
          action="Abandonner la séance"
          onConfirmer={onAbandonner}
          onFermer={() => setAAbandonner(false)}
        />
      )}

      {repos && <Repos key={faites} total={repos.total} prochaine={repos.prochaine} avecSon={avecSon} onFini={finRepos} />}
    </div>
  );
}

function Valeur({ valeur, unite, choisi, pas, nom, onMoins, onPlus, onOuvrir }: { valeur: string; unite: string; choisi: boolean; pas: number; nom: string; onMoins: () => void; onPlus: () => void; onOuvrir: () => void }) {
  return (
    <div class="valeur">
      <button type="button" class="bouton-rond" onClick={onMoins} aria-label={`Baisser ${nom} de ${formatCharge(pas)}`}>
        <Icone nom="moins" taille={22} />
      </button>
      <button type="button" class="valeur__chiffre" data-choisi={choisi} onClick={onOuvrir} aria-label={`Taper ${nom}, ${valeur} ${unite}`}>
        <span class="valeur__nombre donnee">{valeur}</span>
        <span class="valeur__unite">{unite}</span>
      </button>
      <button type="button" class="bouton-rond" onClick={onPlus} aria-label={`Monter ${nom} de ${formatCharge(pas)}`}>
        <Icone nom="plus" taille={22} />
      </button>
    </div>
  );
}
