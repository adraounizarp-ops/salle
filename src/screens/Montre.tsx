import { useState } from 'preact/hooks';
import { allerOnglet, retour } from '../app/routeur';
import { aujourdhui, maintenant } from '../data/etat';
import { jours, recevoirMaJournee } from '../data/magasin';
import { formatNombre, pluriel } from '../data/metriques';
import type { Reception } from '../data/sante';
import { dateLongue } from '../data/selection';
import { heures, midi } from '../data/suivi';
import { annoncer } from '../ui/Annonce';
import { Ecran, Section } from '../ui/Ecran';
import { Icone } from '../ui/Icone';
import '../ui/blocs.css';
import './montre.css';

/** Les blocs du raccourci, du plus utile au moins utile. */
const BLOCS = [
  { titre: 'Pour la forme et le sommeil', lignes: [
    { type: 'Analyse du sommeil', texte: 'sommeil;Valeur;Date de début;Date de fin' },
    { type: 'Variabilité de la fréquence cardiaque', texte: 'vfc;Valeur;Date de début' },
    { type: 'Fréquence cardiaque au repos', texte: 'repos;Valeur;Date de début' },
  ] },
  { titre: 'Pour le stress et les calories, si tu veux', lignes: [
    { type: 'Fréquence cardiaque', texte: 'pouls;Valeur;Date de début' },
    { type: 'Énergie active, groupée par jour', texte: 'actif;Valeur;Date de début' },
    { type: 'Énergie au repos, groupée par jour', texte: 'basal;Valeur;Date de début' },
    { type: 'Pas, groupés par jour', texte: 'pas;Valeur;Date de début' },
    { type: 'Poids', texte: 'poids;Valeur;Date de début' },
  ] },
];

/** Ce que le raccourci doit produire : de quoi comparer quand ça ne marche pas. */
const EXEMPLE = `sommeil;Profond;2026-12-28T23:41:00+01:00;2026-12-29T00:12:00+01:00
sommeil;Léger;2026-12-29T00:12:00+01:00;2026-12-29T01:20:00+01:00
vfc;54;2026-12-29T03:10:00+01:00
repos;56;2026-12-29T06:50:00+01:00`;

export function Montre() {
  const [texte, setTexte] = useState('');
  const [recu, setRecu] = useState<Reception | null>(null);
  const [erreur, setErreur] = useState('');
  const [secours, setSecours] = useState(false);
  const derniers = [...jours.value].filter((j) => !j.aLaMain || j.pouls || j.vfc !== undefined).slice(-5).reverse();
  const age = derniers[0] ? Math.floor((maintenant.value - derniers[0].recuLe) / 3_600_000) : null;

  const recevoir = async (t: string) => {
    setErreur('');
    setRecu(null);
    if (!t.trim()) { setErreur('Rien à lire. Lance d’abord le raccourci « Ma journée », puis reviens ici.'); setSecours(true); return; }
    const r = await recevoirMaJournee(t);
    setRecu(r);
    if (r.lues === 0) setErreur('Je n’ai reconnu aucun relevé dans ce texte. Vérifie que c’est bien celui du raccourci.');
    else setTexte('');
  };

  const coller = async () => {
    let lu: string;
    try { lu = await navigator.clipboard.readText(); }
    catch { setErreur('Le téléphone n’a pas laissé lire le presse-papiers. Colle le texte dans le champ ci-dessous.'); setSecours(true); return; }
    await recevoir(lu);
  };

  return (
    <Ecran titre="Ma montre" sous={age === null ? 'Rien reçu pour l’instant.' : `Dernière réception ${age < 1 ? 'il y a moins d’une heure' : age < 48 ? `il y a ${age} h` : `il y a ${Math.floor(age / 24)} jours`}.`} onRetour={retour}>
      <div class="pile">
        <div class="bloc">
          <p class="texte">Lance le raccourci « Ma journée » sur ton iPhone, puis touche ce bouton. Si l'iPhone affiche « Coller », touche-le aussi.</p>
          <button type="button" class="bouton bouton--vert bouton--plein espace" onClick={() => void coller()}>Recevoir ma journée</button>
          {!secours && <button type="button" class="lien" onClick={() => setSecours(true)}>Coller le texte moi-même</button>}
          {secours && (
            <div class="pile espace">
              <label class="champ">
                <span class="champ__nom">Texte du raccourci</span>
                <textarea class="champ__saisie champ__saisie--texte" rows={4} value={texte} onInput={(e) => setTexte((e.target as HTMLTextAreaElement).value)} />
              </label>
              <button type="button" class="bouton bouton--fantome bouton--plein" onClick={() => void recevoir(texte)}>Lire ce texte</button>
            </div>
          )}
          {erreur && <p class="erreur espace" role="alert">{erreur}</p>}
          {recu && recu.lues > 0 && (
            <div class="espace" role="status">
              <p><strong>{formatNombre(recu.lues)} {pluriel(recu.lues, 'relevé')}</strong> sur {recu.jours.length} {pluriel(recu.jours.length, 'jour')}.</p>
              {recu.remplacees?.map((x) => <p key={x.id} class="texte">La nuit du {dateLongue(new Date(midi(x.id)))}, notée à la main à {heures(x.avant)}, est remplacée par celle de la montre.</p>)}
              <button type="button" class="bouton bouton--fantome bouton--plein espace" onClick={() => { annoncer('Journée à jour'); allerOnglet('/'); }}>Voir ma forme</button>
            </div>
          )}
          {recu && recu.ignorees.length > 0 && (
            <details>
              <summary class="lien">{recu.ignorees.length} {pluriel(recu.ignorees.length, 'ligne non lue', 'lignes non lues')}</summary>
              <ul class="lignes-refusees">{recu.ignorees.slice(0, 20).map((x, i) => <li key={i}><code>{x.ligne}</code><span class="gris">{x.raison}</span></li>)}</ul>
            </details>
          )}
        </div>
      </div>

      {derniers.length > 0 && (
        <Section titre="Reçu ces derniers jours">
          <ul class="bloc bloc--lignes">
            {derniers.map((j) => (
              <li key={j.id}>
                <div class="ligne">
                  <span class="ligne__texte">
                    <span class="ligne__nom">{j.id === aujourdhui.value ? 'Aujourd’hui' : dateLongue(new Date(midi(j.id)))}</span>
                    <span class="ligne__detail">{[j.sommeil !== undefined && `nuit ${heures(j.sommeil)}`, j.vfc !== undefined && `VFC ${Math.round(j.vfc)} ms`, j.poulsRepos !== undefined && `repos ${j.poulsRepos} bpm`, j.pas !== undefined && `${formatNombre(j.pas)} pas`].filter(Boolean).join(', ') || 'pouls seulement'}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section titre="Créer le raccourci, une seule fois">
        <div class="bloc">
          <ol class="etapes">
            <li>Ouvre l'app <strong>Raccourcis</strong>, touche + et nomme-le « Ma journée ».</li>
            <li>Ajoute l'action <strong>Rechercher des échantillons de santé</strong>. Choisis le type du tableau, et « Date de début » dans les 3 derniers jours.</li>
            <li>Ajoute <strong>Répéter avec chaque élément</strong>. Dedans, une action <strong>Texte</strong> avec la ligne du tableau. Remplace Valeur et les dates par les variables de l'élément répété. Mets les dates au format <strong>ISO 8601</strong>, heure comprise.</li>
            <li>Refais les étapes 2 et 3 pour chaque type voulu. Commence par les trois premiers, ça suffit pour la forme.</li>
            <li>À la fin : une action <strong>Texte</strong> qui réunit tous les « Résultats de la répétition », puis <strong>Copier dans le presse-papiers</strong>.</li>
            <li>Lance-le, accepte l'accès à Santé, reviens ici et touche « Recevoir ma journée ».</li>
          </ol>
          <div class="espace">
            <h3 class="bloc__titre">Une nuit, une fois remplie</h3>
            <pre class="exemple">{EXEMPLE}</pre>
            <p class="texte">« Valeur » est ce que Santé a mesuré : la phase pour le sommeil, un nombre pour le reste. Une ligne par relevé, séparée par des points-virgules.</p>
          </div>
          {BLOCS.map((b) => (
            <div key={b.titre} class="espace">
              <h3 class="bloc__titre">{b.titre}</h3>
              <ul class="recettes">{b.lignes.map((l) => <li key={l.type}><span>{l.type}</span><code>{l.texte}</code></li>)}</ul>
            </div>
          ))}
          <p class="gris espace">Les noms changent un peu selon la version d'iOS. Une fois le raccourci prêt, une automatisation « Quand je me réveille » peut le lancer seule : il ne restera que le bouton vert.</p>
        </div>
        <p class="gris espace"><Icone nom="montre" taille={16} /> Tes données de santé restent dans ce téléphone. Rien n'est envoyé.</p>
      </Section>
    </Ecran>
  );
}
