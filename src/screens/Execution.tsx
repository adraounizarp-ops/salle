import { useEffect, useState } from 'preact/hooks';
import { useEcranAllume } from '../app/ecranAllume';
import { reveillerLeSon } from '../app/son';
import { cran, passages } from '../data/coach';
import { resumerChargement } from '../data/disques';
import { decrireSerie, douteuse, enSecondes, formatCharge, formatDuree, formatNombre, nomRessenti, pasEffort, pluriel, produitTonnage, seriesDures, tonnageExercice, type Serie } from '../data/metriques';
import { ajouterExercice, enCours, reglages, historique } from '../data/magasin';
import { fiche, type SeanceEnCours } from '../data/modele';
import { annoncer } from '../ui/Annonce';
import { BandeH } from '../ui/BandeH';
import { BarreChargee } from '../ui/BarreChargee';
import { ChoixExercice } from '../ui/ChoixExercice';
import { Confirmation } from '../ui/Confirmation';
import { Feuille } from '../ui/Feuille';
import { Icone } from '../ui/Icone';
import { Illustration } from '../ui/Illustration';
import { Dessin } from '../ui/Mouvement';
import { Pave } from '../ui/Pave';
import { Repos } from '../ui/Repos';
import './execution.css';

type Champ = 'reps' | 'charge';

/** Le ressenti valide la série. Les notes sont celles de l'échelle d'effort (RPE). */
const RESSENTIS = [
  { nom: 'Facile', aide: '3 ou plus en réserve', rpe: 7 },
  { nom: 'Juste', aide: '1 ou 2 en réserve', rpe: 8.5 },
  { nom: 'À fond', aide: 'aucune en réserve', rpe: 10 },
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

/** Les secondes tenues depuis le départ du chrono. */
const tenu = (depart: number) => Math.max(1, Math.round((Date.now() - depart) / 1000));

export function Execution({ seance, connus, onChangement, onQuitter, onAbandonner, onTerminer, avecSon }: Props) {
  const [iExo, setIExo] = useState(() => {
    const garde = seance.exo ?? -1;
    return seance.exercices[garde] ? garde : Math.max(0, seance.exercices.findIndex((e) => e.series.some((s) => !s.faite)));
  });
  /** Série rouverte pour correction ; sinon on est sur la première non faite. */
  const [reprise, setReprise] = useState<number | null>(null);
  const [pave, setPave] = useState<Champ | null>(null);
  const [brouillon, setBrouillon] = useState<string | null>(null);
  /** La valeur d'avant la frappe : effacer puis fermer ne doit pas laisser un zéro. */
  const [avantPave, setAvantPave] = useState(0);
  const [reposReduit, setReposReduit] = useState(false);
  /** Ressenti en attente quand la valeur paraît impossible. */
  const [doute, setDoute] = useState<number | null>(null);
  /** Le chrono d'un gainage : l'heure du départ, ou null. */
  const [depart, setDepart] = useState<number | null>(null);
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

  const repos = seance.repos;
  const finRepos = () => {
    if (!repos) return;
    // En pleine correction, on ne change pas d'exercice sous le doigt.
    if (reprise === null) setIExo(repos.vers);
    setReposReduit(false);
    onChangement({ ...seance, repos: undefined, exo: reprise === null ? repos.vers : iExo });
  };

  const exo = seance.exercices[iExo];
  const f = exo ? fiche(exo.slug) : null;
  const iLibre = exo ? exo.series.findIndex((s) => !s.faite) : -1;
  const iSerie = reprise ?? iLibre;
  const active: Serie | undefined = exo?.series[iSerie];
  /** Le numéro affiché : l'échauffement ne compte pas. */
  const rang = exo ? exo.series.slice(0, iSerie + 1).filter((s) => !s.echauffement).length : 0;
  const enCharge = f ? produitTonnage(f.type) : false;

  const troncons = seance.exercices
    .map((e) => ({ id: e.slug, libelle: fiche(e.slug).nomFr, tonnage: tonnageExercice(e.series, fiche(e.slug).type, true) }))
    .filter((t) => t.tonnage > 0);
  const tonnage = troncons.reduce((t, x) => t + x.tonnage, 0);
  const prevu = seance.exercices.reduce((t, e) => t + tonnageExercice(e.series, fiche(e.slug).type), 0);
  const faites = seance.exercices.reduce((n, e) => n + e.series.filter((s) => s.faite).length, 0);
  // L'échauffement ne compte pas, ici non plus.
  const total = seance.exercices.reduce((n, e) => n + e.series.filter((s) => !s.echauffement).length, 0);
  const dures = seance.exercices.reduce((n, e) => n + seriesDures(e.series), 0);
  // Des charges encore à trouver : le total prévu ne veut rien dire, on suit la part des séries faites.
  const aTrouver = seance.exercices.some((e) => produitTonnage(fiche(e.slug).type) && !fiche(e.slug).leste && e.series.some((s) => !s.faite && !s.echauffement && s.charge === 0));
  const echelle = aTrouver && dures ? (tonnage * total) / dures : Math.max(prevu, tonnage, seance.referenceSeance * 1.02);
  const enAttente = seance.exercices.reduce((n, e) => n + e.series.filter((s) => !s.faite).length, 0);

  const ecrireSeries = (series: Serie[], modif: Partial<SeanceEnCours> = {}) =>
    onChangement({ ...seance, ...modif, exercices: seance.exercices.map((e, i) => (i === iExo ? { ...e, series } : e)) });

  /** Une charge corrigée vaut aussi pour les séries d'après : on ne retape pas trois fois 65. */
  const majActive = (modif: Partial<Serie>) => {
    if (!exo) return;
    ecrireSeries(exo.series.map((s, j) => {
      if (j === iSerie) return { ...s, ...modif };
      return modif.charge !== undefined && j > iSerie && !s.faite && !s.echauffement ? { ...s, charge: modif.charge } : s;
    }));
  };

  // Le cardio se lit en minutes, se garde en secondes.
  const facteur = f?.type === 'distance_duree' ? 60 : 1;
  const pasReps = f ? pasEffort(f.type) : 1;
  const pas = pave === 'charge' && exo ? cran(exo.slug, active?.charge) || 2.5 : pasReps / facteur;
  const pasCharge = exo ? cran(exo.slug, active?.charge) || 2.5 : 2.5;
  const bouger = (champ: Champ, delta: number) => {
    if (!active) return;
    setBrouillon(null);
    const p = Math.abs(delta);
    // Le bouton va au cran suivant : de 32,5 à 34 avec des haltères de 2 en 2, pas à 34,5.
    const cranVoisin = delta > 0 ? (Math.floor(active[champ] / p + 1e-6) + 1) * p : (Math.ceil(active[champ] / p - 1e-6) - 1) * p;
    majActive({ [champ]: Math.max(0, Math.round(cranVoisin * 100) / 100) });
  };

  const touche = (t: string) => {
    if (!active || !pave) return;
    const unPas = pave === 'reps' ? pasReps : pas;
    if (t === '+' || t === '-') return bouger(pave, t === '+' ? unPas : -unPas);
    if (t === 'idem') {
      const avant = exo.series[iSerie - 1];
      setBrouillon(null);
      if (avant) majActive({ reps: avant.reps, charge: avant.charge });
      return;
    }
    if (t === ',' && (pave === 'reps' || (brouillon ?? '').includes(','))) return;
    const affiche = formatCharge(pave === 'reps' ? active.reps / facteur : active.charge);
    const long = (t === 'effacer' ? (brouillon ?? affiche).slice(0, -1) : ((brouillon ?? '') + t).slice(0, 5)).replace(/^0+(?=\d)/, '');
    setBrouillon(long);
    const n = Number(long.replace(',', '.')) || 0;
    majActive({ [pave]: pave === 'reps' ? Math.min(999, Math.round(n)) * facteur : Math.min(999, n) });
  };
  const ouvrirPave = (c: Champ) => {
    // Tout effacé puis fermé : on n'a rien voulu écrire.
    if (pave && brouillon === '') majActive({ [pave]: avantPave });
    if (active) setAvantPave(active[c]);
    setPave(pave === c ? null : c);
    setBrouillon(null);
  };

  const decrire = (s: Serie, slug: string) => decrireSerie(s, fiche(slug).type);

  /** La suite se relit dans la séance : une charge corrigée pendant le repos s'y voit tout de suite. */
  const ensuite = (r: { vers: number; prochaine: string }): string => {
    const e = seance.exercices[r.vers];
    const j = e ? e.series.findIndex((s) => !s.faite) : -1;
    if (j < 0) return r.prochaine;
    const n = e.series.slice(0, j + 1).filter((s) => !s.echauffement).length;
    return `${j > 0 && n > 0 ? `Série ${n}` : fiche(e.slug).nomFr}, ${decrire(e.series[j], e.slug)}`;
  };

  const valider = (rpe: number, sur = false) => {
    if (!active || !exo || !f) return;
    // Première fois : l'app ne connaît pas la charge, il faut la dire avant de noter.
    if (enCharge && !f.leste && active.charge === 0) {
      setPave('charge');
      setBrouillon('');
      return;
    }
    // Comparé à ce que tu prends sur cet exercice, séance en cours comprise.
    const repere = Math.max(0, ...passages(historique.value, exo.slug, true).slice(-6).flatMap((x) => x.series.map((s) => s.charge)), ...exo.series.filter((s) => s.faite && !s.echauffement).map((s) => s.charge));
    if (!sur && douteuse(f.type, active.reps, active.charge, repere || (['bras', 'epaules'].includes(f.groupe) ? 80 : 0))) return setDoute(rpe);
    // Le contexte audio ne peut naître que d'un geste : celui-ci précède toujours le repos.
    if (avecSon) reveillerLeSon();
    setPave(null);
    setBrouillon(null);
    const suite = exo.series.map((s, j) => {
      // Le chrono tourne encore : c'est le temps tenu qui compte, pas l'objectif.
      if (j === iSerie) return { ...s, ...(depart !== null ? { reps: tenu(depart) } : {}), rpe, faite: true };
      return s;
    });
    setDepart(null);
    if (reprise !== null) {
      ecrireSeries(suite);
      setReprise(null);
      setReposReduit(false);
      return;
    }

    const noter = (prochaine: string | null, vers: number) => {
      // Après un échauffement, une minute suffit.
      const total = Math.min(active.echauffement ? 60 : Infinity, seance.reposParExercice[exo.slug] ?? 120);
      const maintenant = Date.now();
      ecrireSeries(suite, { derniereSerie: maintenant, exo: vers, repos: prochaine === null ? undefined : { fin: maintenant + total * 1000, total, prochaine, vers } });
      setReposReduit(false);
    };
    const j = suite.findIndex((s) => !s.faite);
    if (j >= 0) return noter(`Série ${j + 1}, ${decrire(suite[j], exo.slug)}`, iExo);
    // L'exercice est fini : on file au premier qui ne l'est pas, dans l'ordre puis depuis le début.
    const reste = seance.exercices.map((e, i) => ({ e, i })).filter(({ e, i }) => i !== iExo && e.series.some((s) => !s.faite));
    const suivant = reste.find(({ i }) => i > iExo) ?? reste[0];
    if (suivant) return noter(`${fiche(suivant.e.slug).nomFr}, ${decrire(suivant.e.series.find((s) => !s.faite)!, suivant.e.slug)}`, suivant.i);
    noter(null, iExo);
    setBilan(true);
  };

  /** `base` : la séance telle qu'on vient de la modifier, pour ne pas réécrire l'ancienne par-dessus. */
  const choisirExo = (i: number, base = seance) => {
    setIExo(i);
    setDepart(null);
    // Un repos en bandeau continue, mais il ne ramène plus à l'exercice d'avant.
    onChangement({ ...base, exo: i, repos: base.repos && { ...base.repos, vers: i } });
    setReprise(null);
    setPave(null);
    setBrouillon(null);
  };

  const retirer = () => {
    const exercices = seance.exercices.filter((_, i) => i !== iExo);
    choisirExo(Math.max(0, Math.min(iExo, exercices.length - 1)), { ...seance, exercices, repos: undefined });
    setOptions(false);
    if (f) annoncer(`${f.nomFr} retiré`, () => {
      // L'exercice revient dans la séance telle qu'elle est maintenant : rien de fait entre-temps ne se perd.
      const s = enCours.value;
      if (!s || s.debut !== seance.debut || !exo) return;
      const exercices = [...s.exercices];
      exercices.splice(Math.min(iExo, exercices.length), 0, exo);
      choisirExo(Math.min(iExo, exercices.length - 1), { ...s, exercices });
    });
  };

  const surChoix = (slug: string) => {
    if (choix === 'remplacer' && exo) {
      // Ce qui est fait est fait : l'exercice remplacé garde ses séries, le nouveau prend celles qui restent.
      const faitesIci = exo.series.filter((s) => s.faite);
      const restantes = exo.series.length - faitesIci.length;
      const garde = seance.exercices.flatMap((e, i) => (i !== iExo ? [e] : faitesIci.length ? [{ ...e, series: faitesIci }] : []));
      const place = iExo + (faitesIci.length ? 1 : 0);
      const s = ajouterExercice({ ...seance, exercices: garde, repos: undefined }, slug, place);
      const nouveau = s.exercices[place];
      if (faitesIci.length && restantes > 0) s.exercices[place] = { ...nouveau, series: Array.from({ length: restantes }, () => ({ ...nouveau.series[0] })) };
      choisirExo(place, s);
    } else {
      choisirExo(seance.exercices.length, ajouterExercice(seance, slug));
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
        <BarreChargee troncons={troncons} reference={seance.referenceSeance} echelle={echelle || 1} taille="rail" />
        <p class="exec__compte donnee">
          {dures} {pluriel(dures, 'série')} sur {total}{tonnage > 0 && `, ${formatNombre(tonnage)} kg`}
          {seance.referenceSeance > 0 && `, ${formatNombre(seance.referenceSeance)} kg la dernière fois`}
        </p>
      </header>

      <BandeH class="rail" etiquette="Exercices de la séance">
        {seance.exercices.map((e, i) => {
          const fini = e.series.every((s) => s.faite);
          return (
            <button key={`${e.slug}-${i}`} type="button" class="rail__pastille" data-actif={i === iExo} data-fini={fini} onClick={() => choisirExo(i)} aria-current={i === iExo ? 'true' : undefined} aria-label={fiche(e.slug).nomFr}>
              <Illustration slug={e.slug} nom={fiche(e.slug).nomFr} taille={28} />
              {!fini && e.series.some((s) => s.faite) && <span class="rail__part" style={{ width: `${(e.series.filter((s) => s.faite).length / e.series.length) * 100}%` }} aria-hidden="true" />}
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

      <main class="exec__corps" data-pave={pave ? 'true' : undefined}>
        {repos && reposReduit && <Repos {...repos} prochaine={ensuite(repos)} reduit avecSon={avecSon} onReduire={(x) => { setReposReduit(x); if (!x) setReprise(null); }} onProlonger={(fin) => onChangement({ ...seance, repos: { ...repos, fin } })} onFini={finRepos} />}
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
              <Dessin slug={f.slug} anime taille={84} />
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
                    <span class="serie__valeur donnee">{s.faite || j === iSerie ? decrire(s, exo.slug).replace(/\skg$/, '') : 'à faire'}</span>
                  </button>
                </li>
              ))}
            </ol>

            {active && (
              <div class="saisie">
                {enCharge && (
                  <Valeur
                    valeur={pave === 'charge' && brouillon !== null ? brouillon || '0' : formatCharge(active.charge)}
                    unite={f.leste ? 'kg de lest' : f.materiel === 'Haltères' ? 'kg, un haltère' : 'kg'}
                    choisi={pave === 'charge'}
                    pas={pasCharge}
                    nom="la charge"
                    onMoins={() => bouger('charge', -pasCharge)}
                    onPlus={() => bouger('charge', pasCharge)}
                    onOuvrir={() => ouvrirPave('charge')}
                  />
                )}
                <Valeur
                  valeur={depart !== null ? String(tenu(depart)) : pave === 'reps' && brouillon !== null ? brouillon || '0' : formatCharge(active.reps / facteur)}
                  unite={facteur === 60 ? pluriel(active.reps / 60, 'minute') : enSecondes(f.type) ? (depart !== null ? `s, objectif ${active.reps}` : 'secondes') : pluriel(active.reps, 'répétition')}
                  choisi={pave === 'reps'}
                  pas={pasReps / facteur}
                  nom={enSecondes(f.type) ? 'la durée' : 'les répétitions'}
                  onMoins={() => bouger('reps', -pasReps)}
                  onPlus={() => bouger('reps', pasReps)}
                  onOuvrir={() => ouvrirPave('reps')}
                />
                {f.type === 'duree' && (
                  <button type="button" class="bouton bouton--fantome bouton--plein" onClick={() => {
                    if (depart === null) return setDepart(Date.now());
                    majActive({ reps: tenu(depart) });
                    setDepart(null);
                  }}>
                    {depart === null ? 'Lancer le chrono' : 'Arrêter le chrono'}
                  </button>
                )}
                {f.materiel === 'Barre' && active.charge > 0 && <p class="saisie__aide">{resumerChargement(active.charge, reglages.value.barre, reglages.value.disques.length ? reglages.value.disques : undefined)}</p>}
                {enCharge && !f.leste && active.charge === 0 && <p class="saisie__aide">Ta prochaine séance partira de cette charge.</p>}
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
          <p class="ressenti__titre">{reprise !== null ? `Corriger la série ${rang}, puis confirme ton ressenti` : active.echauffement ? 'Échauffement fini ?' : `Série ${rang} finie ? Dis comment c'était`}</p>
          <div class="ressenti__choix">
            {active.echauffement ? (
              <button type="button" class="ressenti__bouton" data-appuye="true" onClick={() => valider(7)}><span class="ressenti__nom">C'est fait</span></button>
            ) : RESSENTIS.map((r) => (
              <button key={r.nom} type="button" class="ressenti__bouton" data-appuye={r.nom === (reprise !== null ? nomRessenti(active.rpe) || 'Juste' : 'Juste')} onClick={() => valider(r.rpe)}>
                <span class="ressenti__nom">{r.nom}</span>
                {f && !enSecondes(f.type) && <span class="ressenti__aide">{r.aide}</span>}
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
            {enCharge && iLibre >= 0 && !exo.series.some((s) => s.faite && !s.echauffement) && (
              <button type="button" class="bouton bouton--fantome bouton--plein" onClick={() => { const p = cran(exo.slug, exo.series[iLibre].charge) || 2.5; const s = [...exo.series]; s.splice(iLibre, 0, { reps: 10, charge: Math.max(f.materiel === 'Barre' ? reglages.value.barre : 0, Math.round((exo.series[iLibre].charge * 0.5) / p) * p), echauffement: true, faite: false }); ecrireSeries(s); setOptions(false); }}>
                Ajouter un échauffement
              </button>
            )}
            <button type="button" class="bouton bouton--fantome bouton--plein" disabled={exo.series.length < 2 || iLibre < 0} onClick={() => { ecrireSeries(exo.series.filter((_, j) => j !== exo.series.length - 1)); setOptions(false); }}>
              Enlever la dernière série
            </button>
            <button type="button" class="bouton bouton--fantome bouton--plein" onClick={() => { setOptions(false); setChoix('remplacer'); }}>
              Remplacer l'exercice
            </button>
            <button type="button" class="bouton bouton--corail bouton--plein" onClick={retirer}>
              {exo.series.some((s) => s.faite) ? 'Retirer, avec ses séries faites' : "Retirer l'exercice"}
            </button>
          </div>
        </Feuille>
      )}

      {choix && <ChoixExercice groupeInitial={choix === 'remplacer' ? f?.groupe : undefined} proche={choix === 'remplacer' ? f?.slug : undefined} dejaLa={seance.exercices.map((e) => e.slug)} connus={connus} onChoisir={(x) => surChoix(x.slug)} onFermer={() => setChoix(null)} />}

      {bilan && (
        <Feuille
          titre="Fin de séance"
          sous={`${formatNombre(tonnage)} kg, ${dures} ${pluriel(dures, 'série')}, ${formatDuree(chrono)}`}
          onFermer={() => setBilan(false)}
          pied={
            <>
              <button type="button" class="bouton bouton--vert bouton--plein" disabled={faites === 0} onClick={() => onTerminer(note)}>
                Enregistrer la séance
              </button>
              <button type="button" class="bouton bouton--corail bouton--plein" onClick={() => (faites === 0 ? onAbandonner() : setAAbandonner(true))}>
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
          texte={`${faites} ${pluriel(faites, 'série faite sera perdue', 'séries faites seront perdues')}. La séance n'ira pas dans l'historique.`}
          action="Abandonner la séance"
          onConfirmer={onAbandonner}
          onFermer={() => setAAbandonner(false)}
        />
      )}

      {doute !== null && active && f && (
        <Confirmation
          titre={`${decrire(active, exo!.slug)}, vraiment ?`}
          texte="C'est bien plus que d'habitude. Un chiffre de trop fausserait tes records et tes prochaines charges."
          action="Oui, c'est juste"
          neutre
          onConfirmer={() => { const x = doute; setDoute(null); valider(x, true); }}
          onFermer={() => setDoute(null)}
        />
      )}

      {repos && !reposReduit && (
        <Repos
          {...repos}
          prochaine={ensuite(repos)}
          reduit={false}
          avecSon={avecSon}
          onReduire={() => {
            // La dernière série validée, sur l'exercice qu'on a encore sous les yeux.
            const j = exo ? exo.series.map((s) => s.faite).lastIndexOf(true) : -1;
            setReposReduit(true);
            if (j >= 0) setReprise(j);
          }}
          onProlonger={(fin) => onChangement({ ...seance, repos: { ...repos, fin } })}
          onFini={finRepos}
        />
      )}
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
