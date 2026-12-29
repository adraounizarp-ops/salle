import { useState } from 'preact/hooks';
import { aller, allerOnglet } from '../app/routeur';
import { bloque, debloquer, passages, sansProgres } from '../data/coach';
import { aujourdhui, avis, jourCourant, laForme, maDette, mesBesoins, modeleChoisi, monCoucher, profilActif, proposition, seancesDuJour, versionConseillee } from '../data/etat';
import { NUITS_REPERE, intervalle } from '../data/forme';
import { enCours, historique, jours, modeles } from '../data/magasin';
import { formatCharge, formatNombre, pluriel } from '../data/metriques';
import { fiche } from '../data/modele';
import { exercicesBloques, monBilan, notesPartielles, repasRecents, resume } from '../data/resume';
import { decaler, heures, horloge, moyenne } from '../data/suivi';
import { annoncer } from '../ui/Annonce';
import { Ecran, Section } from '../ui/Ecran';
import { Feuille } from '../ui/Feuille';
import { Icone } from '../ui/Icone';
import { Effets } from './Sommeil';
import '../ui/blocs.css';

const ICONES = { haut: 'fleche-haut', bas: 'fleche-bas', note: 'moins' } as const;

/** Ce qui a changé, et des réponses calculées sur tes données. */
export function Coach() {
  const [feuille, setFeuille] = useState(false);
  const b = monBilan();

  return (
    <Ecran titre="Coach" sous="Calculé ici, avec tes séances, tes nuits et tes repas.">
      <div class="bloc">
        <h2 class="bloc__titre">{b.titre}</h2>
        <ul class="constats">
          {b.constats.map((c) => (
            <li key={c.titre}>
              <span class={c.sens === 'bas' ? 'bas' : c.sens === 'haut' ? 'haut' : 'gris'}><Icone nom={ICONES[c.sens]} taille={18} /></span>
              <span><strong>{c.titre}</strong><span class="gris">{c.detail}</span></span>
            </li>
          ))}
        </ul>
      </div>

      <Section titre="Questions">
        <div class="bloc bloc--lignes questions">
          <Question titre="Je fais quoi aujourd'hui ?"><Aujourdhui /></Question>
          <Question titre="Où est-ce que je bloque ?"><Blocages /></Question>
          <Question titre="Est-ce que je mange assez ?"><Repas /></Question>
          <Question titre="Est-ce que je dors assez ?"><Nuits /></Question>
          <Question titre="Est-ce que je récupère ?"><Recupere /></Question>
          <Question titre="Qu'est-ce qui change mon sommeil ?"><Effets /></Question>
        </div>
      </Section>

      <Section titre="Une question plus libre">
        <div class="bloc">
          <p class="texte">Salle prépare un résumé de tes 14 derniers jours. Tu le relis, puis tu l'envoies toi-même à Claude.</p>
          <button type="button" class="bouton bouton--vert bouton--plein espace" onClick={() => setFeuille(true)}>Préparer le résumé</button>
        </div>
      </Section>

      {feuille && <PourClaude onFermer={() => setFeuille(false)} />}
    </Ecran>
  );
}

function Question({ titre, children }: { titre: string; children: preact.ComponentChildren }) {
  const [ouverte, setOuverte] = useState(false);
  return (
    <details onToggle={(e) => setOuverte((e.currentTarget as HTMLDetailsElement).open)}>
      <summary class="ligne">
        <span class="ligne__texte"><span class="ligne__nom">{titre}</span></span>
        <Icone nom="chevron-droit" taille={18} />
      </summary>
      {ouverte && <div class="depliant__corps texte pile">{children}</div>}
    </details>
  );
}

function Aujourdhui() {
  const p = proposition(versionConseillee.value);
  const f = laForme.value;
  const faite = seancesDuJour.value.at(-1);
  if (faite) return <p>Tu as déjà fait <strong>{faite.nom}</strong>. Rien d'autre à faire aujourd'hui.</p>;
  if (!p) return <p>Tu n'as pas encore de séance enregistrée.</p>;
  if (enCours.value) return <p><strong>{enCours.value.nom}</strong> est en cours : finis-la, ou abandonne-la dans l'onglet Séance.</p>;
  if (avis.value === 'repos') return <p><strong>Repos.</strong> Ta forme est à {f!.score}, {intervalle(f!)} : même au mieux, trop bas pour t'entraîner. {p.modele.nom} attendra demain.</p>;
  if (avis.value === 'tard') return <p><strong>Plus rien ce soir.</strong> {p.modele.nom} dure {p.minutes} minutes et finirait trop près de ton coucher, à {horloge(monCoucher.value.coucher)}. Fais-la demain.</p>;
  return (
    <>
      <p><strong>{p.modele.nom}{p.version === 'legere' ? ', version légère' : ''}</strong>, {p.minutes} minutes. {p.raison}</p>
      <p>{f ? `Ta forme est à ${f.score}, ${intervalle(f)}. ${p.version === 'legere' ? 'Même au mieux elle reste sous 50 : c’est la règle pour alléger.' : 'Rien n’oblige à alléger.'}` : 'Sans ta nuit, je ne tiens compte que du repos de tes muscles.'}</p>
      <button type="button" class="lien" onClick={() => { modeleChoisi.value = null; allerOnglet('/seance'); }}>Voir la séance</button>
    </>
  );
}

function Blocages() {
  const l = exercicesBloques();
  const suivis = [...new Set(modeles.value.flatMap((m) => m.lignes.map((x) => x.slug)))].filter((s) => passages(historique.value, s).length >= 4 && !bloque(historique.value, s)).length;
  if (!l.length) return <p>{suivis ? `Nulle part : sur ${suivis} exercices faits au moins 4 fois, chacun a progressé dans ses 3 derniers passages.` : 'Trop tôt pour le dire : il faut 4 passages sur un exercice.'}</p>;
  return (
    <>
      <p>{l.length > 3 ? `${l.length} exercices n'avancent plus. Commence par ces trois-là, les plus anciens :` : 'Pas de progrès depuis au moins 3 séances :'}</p>
      <ul>
        {l.slice(0, 3).map((s) => {
          const c = Math.max(...passages(historique.value, s).at(-1)!.series.map((x) => x.charge));
          return <li key={s}><strong>{fiche(s).nomFr}</strong>, {sansProgres(historique.value, s)} séances à {formatCharge(c)} kg. {debloquer(historique.value, s, c)}.</li>;
        })}
      </ul>
      {l.length > 3 && <p>Les autres : {l.slice(3).map((s) => fiche(s).nomFr).join(', ')}.</p>}
    </>
  );
}

function Repas() {
  const r = repasRecents();
  const b = mesBesoins.value;
  if (!b) return <><p>Il me manque ta taille, ton poids ou ton année de naissance.</p><button type="button" class="lien" onClick={() => aller('/profil')}>Compléter mon profil</button></>;
  if (!r) return <p>Ton besoin est d'environ {formatNombre(b.kcal)} kcal et {b.p} g de protéines par jour. Note au moins ton déjeuner et ton dîner pour que je compare.</p>;
  // Face à la cible de chaque jour noté, pas à celle d'aujourd'hui.
  const cible = r.besoin ?? b.kcal;
  const e = r.kcal - cible;
  if (notesPartielles(r)) return <p>Tu as noté {formatNombre(r.kcal)} kcal par jour en moyenne, pour un besoin de {formatNombre(cible)}. C'est si bas qu'il manque sûrement des repas dans tes notes : je ne conclus pas.</p>;
  return (
    <>
      <p>En moyenne <strong>{formatNombre(r.kcal)} kcal</strong> et <strong>{r.p} g</strong> de protéines, sur {r.jours} jour{r.jours > 1 ? 's' : ''} noté{r.jours > 1 ? 's' : ''}. Ton besoin ces jours-là : {formatNombre(cible)} kcal, et {b.p} g.</p>
      <p>{Math.abs(e) < cible * 0.1 ? 'L’écart est plus petit que la précision des mesures : tu es dans la cible.' : e < 0 ? `Il manque environ ${formatNombre(-e)} kcal par jour, si rien n’y manque.` : `Tu dépasses d’environ ${formatNombre(e)} kcal par jour.`} {r.p < b.p * 0.9 ? `Il manque ${b.p - r.p} g de protéines.` : 'Les protéines y sont.'}</p>
      {r.jours < 4 && <p>Peu de jours notés : à prendre avec prudence.</p>}
    </>
  );
}

function Nuits() {
  const p = profilActif.value;
  const v = jours.value.filter((j) => j.id >= decaler(aujourdhui.value, -13) && j.sommeil !== undefined).map((j) => j.sommeil!);
  if (!v.length) return <p>Aucune nuit notée ces deux dernières semaines.</p>;
  const d = maDette.value;
  const m = moyenne(v);
  return (
    <>
      <p>{heures(m)} par nuit sur {v.length} {pluriel(v.length, 'nuit')}, pour un besoin de {heures(p.besoinSommeil)}. {d.minutes >= 60 ? `Il te manque ${heures(d.minutes)} sur ${d.nuits > 1 ? `tes ${d.nuits} dernières nuits` : 'ta dernière nuit'}.` : 'Pas de retard cette semaine.'}</p>
      {d.minutes >= 60 && <p>Au lit à {horloge(monCoucher.value.coucher)} ce soir, {monCoucher.value.palier ? 'une demi-heure plus tôt que d’habitude' : `${monCoucher.value.avance} min plus tôt que sans ce retard`}. Le retard se rattrape en plusieurs nuits, pas en une.</p>}
      <button type="button" class="lien" onClick={() => aller('/sommeil')}>Voir mes nuits</button>
    </>
  );
}

function Recupere() {
  const l = jours.value.filter((j) => j.id >= decaler(aujourdhui.value, -27));
  const moy = (de: number, a: number, lire: (j: (typeof l)[number]) => number | undefined) => {
    const v = l.filter((j) => j.id > decaler(aujourdhui.value, -de) && j.id <= decaler(aujourdhui.value, -a)).map(lire).filter((x): x is number => x !== undefined);
    return v.length >= 4 ? moyenne(v) : null;
  };
  const [v7, v28, p7, p28] = [moy(7, 0, (j) => j.vfc), moy(28, 7, (j) => j.vfc), moy(7, 0, (j) => j.poulsRepos), moy(28, 7, (j) => j.poulsRepos)];
  if (v7 === null || v28 === null || p7 === null || p28 === null) {
    // Pas encore deux semaines : on compare au moins cette nuit aux précédentes, comme le fait Forme.
    const nuit = jourCourant.value;
    const avant = l.filter((j) => j.id < aujourdhui.value && j.vfc !== undefined).map((j) => j.vfc!);
    // La même moyenne que dans Forme, en logarithme : sinon deux écrans donneraient deux habitudes.
    const habitude = Math.exp(moyenne(avant.map(Math.log)));
    if (nuit?.vfc === undefined || avant.length < NUITS_REPERE) return <p>Il me faut {NUITS_REPERE} nuits de VFC avant celle du jour pour comparer. J'en ai {avant.length}.</p>;
    const e = nuit.vfc / habitude - 1;
    return (
      <>
        <p>VFC de cette nuit : <strong>{Math.round(nuit.vfc)} ms</strong>, contre {Math.round(habitude)} d’habitude, sur tes {avant.length} nuits d'avant. C'est une moyenne géométrique : une nuit hors norme y pèse moins.</p>
        <p>{e < -0.15 ? 'C’est nettement plus bas : pour cette nuit, tu as mal récupéré.' : e > 0.15 ? 'C’est plus haut que d’habitude : bonne récupération.' : 'C’est dans ton habitude.'} Après deux semaines, je pourrai dire si c'est une tendance.</p>
        <button type="button" class="lien" onClick={() => aller('/forme')}>Voir ma forme</button>
      </>
    );
  }
  const ev = v7 / v28 - 1, ep = p7 - p28;
  const bas = ev < -0.08 || ep > 3;
  return (
    <>
      <p>VFC de la semaine : <strong>{Math.round(v7)} ms</strong>, contre {Math.round(v28)} les trois semaines d'avant. Pouls au repos : <strong>{Math.round(p7)}</strong>, contre {Math.round(p28)}.</p>
      <p>{bas ? 'Ton corps récupère moins bien que d’habitude. Une séance légère et deux vraies nuits valent mieux qu’une grosse séance.' : 'C’est dans ton habitude, tu récupères normalement.'}</p>
      <button type="button" class="lien" onClick={() => aller('/forme')}>Voir ma forme</button>
    </>
  );
}

function PourClaude({ onFermer }: { onFermer: () => void }) {
  const [question, setQuestion] = useState('');
  const texte = resume(question);
  const copier = async () => {
    try { await navigator.clipboard.writeText(texte); annoncer('Copié. Colle-le dans Claude.'); onFermer(); }
    catch { annoncer('Copie refusée : sélectionne le texte à la main.'); }
  };
  const envoyer = async () => {
    if (!navigator.share) return copier();
    try { await navigator.share({ text: texte }); onFermer(); } catch (e) { if ((e as Error).name !== 'AbortError') await copier(); }
  };
  return (
    <Feuille titre="Pour Claude" sous="Relis avant d'envoyer. Tes photos et tes prises de sang n'y sont pas." onFermer={onFermer} pied={<div class="deux"><button type="button" class="bouton bouton--fantome" onClick={() => void copier()}>Copier</button><button type="button" class="bouton bouton--vert" onClick={() => void envoyer()}>Partager</button></div>}>
      <div class="pile">
        <label class="champ"><span class="champ__nom">Ta question, si tu en as une</span><input class="champ__saisie" value={question} maxLength={300} onInput={(e) => setQuestion((e.target as HTMLInputElement).value)} /></label>
        <pre class="resume">{texte}</pre>
      </div>
    </Feuille>
  );
}
