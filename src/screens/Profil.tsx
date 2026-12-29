import { useRef, useState } from 'preact/hooks';
import { retour } from '../app/routeur';
import { dernierPoids, modeleChoisi, profilActif } from '../data/etat';
import { enCours, enregistrerMesure, enregistrerModele, enregistrerProfil, historique, importer, modeles, profil, supprimerModele } from '../data/magasin';
import { MODELES_DE_DEPART } from '../data/demarrage';
import { formatCharge, pluriel } from '../data/metriques';
import { Confirmation } from '../ui/Confirmation';
import { programme } from '../data/programme';
import { PROFIL_PAR_DEFAUT, heures, type Materiel, type Objectif, type Profil as P } from '../data/suivi';
import type { Modele } from '../data/modele';
import { annoncer } from '../ui/Annonce';
import { Ecran } from '../ui/Ecran';
import { BESOINS, depuisHeure, versHeure } from './Sommeil';
import '../ui/blocs.css';
import './manger.css';

interface Brouillon { objectif: Objectif; jours: number; materiel: Materiel; sexe: '' | 'h' | 'f'; annee: string; taille: string; poids: string; lever: string; besoin: number }

const depuisProfil = (p: P, poids?: number): Brouillon => ({
  objectif: p.objectif, jours: p.joursParSemaine, materiel: p.materiel, sexe: p.sexe ?? '', annee: p.anneeNaissance ? String(p.anneeNaissance) : '', taille: p.taille ? String(p.taille) : '',
  poids: poids ? formatCharge(poids) : '', lever: versHeure(p.lever), besoin: p.besoinSommeil,
});
const nombre = (s: string) => Number(s.replace(',', '.'));

/** Un champ vide est permis ; un champ rempli de travers ne l'est pas. */
function verifier(b: Brouillon): string {
  const an = new Date().getFullYear();
  if (b.annee.trim() && !(Number.isInteger(nombre(b.annee)) && nombre(b.annee) >= an - 100 && nombre(b.annee) <= an - 12)) return `Année de naissance : entre ${an - 100} et ${an - 12}.`;
  if (b.taille.trim() && !(nombre(b.taille) >= 120 && nombre(b.taille) <= 230)) return 'Taille : en centimètres, entre 120 et 230.';
  if (b.poids.trim() && !(nombre(b.poids) >= 30 && nombre(b.poids) <= 300)) return 'Poids : entre 30 et 300 kg.';
  if (depuisHeure(b.lever) === null) return 'Indique ton heure de lever.';
  return '';
}

async function sauver(b: Brouillon) {
  const p: P = {
    objectif: b.objectif, joursParSemaine: b.jours, materiel: b.materiel, besoinSommeil: b.besoin, lever: depuisHeure(b.lever) ?? PROFIL_PAR_DEFAUT.lever, faitLe: Date.now(),
    ...(b.sexe ? { sexe: b.sexe } : {}), ...(b.annee.trim() ? { anneeNaissance: nombre(b.annee) } : {}), ...(b.taille.trim() ? { taille: Math.round(nombre(b.taille)) } : {}),
  };
  const kg = b.poids.trim() ? Math.round(nombre(b.poids) * 10) / 10 : undefined;
  if (kg && kg !== dernierPoids.value) await enregistrerMesure({ id: `m${Date.now()}`, date: Date.now(), poids: kg });
  return p;
}

const Jetons = <T extends string | number>({ nom, options, valeur, onChange }: { nom: string; options: [T, string][]; valeur: T; onChange: (v: T) => void }) => (
  <div class="champ" role="group" aria-label={nom}>
    <span class="champ__nom">{nom}</span>
    <div class="doses">{options.map(([v, t]) => <button key={v} type="button" class="filtre" data-actif={v === valeur} aria-pressed={v === valeur} onClick={() => onChange(v)}>{t}</button>)}</div>
  </div>
);

/** Deux « Pousser » dans la liste ne se distinguent pas : le matériel complète le nom. */
const distinguer = (m: Modele, materiel: Materiel): Modele =>
  modeles.value.some((x) => x.nom === m.nom) ? { ...m, nom: `${m.nom} ${{ salle: 'en salle', halteres: 'haltères', corps: 'sans matériel' }[materiel]}` } : m;

type Etape = 'but' | 'corps' | 'sommeil';
function Champs({ etape, b, maj }: { etape: Etape; b: Brouillon; maj: (m: Partial<Brouillon>) => void }) {
  if (etape === 'but') {
    return (
      <>
        <Jetons nom="Ton objectif" options={[['muscle', 'Prendre du muscle'], ['perte', 'Perdre du gras'], ['forme', 'Rester en forme']]} valeur={b.objectif} onChange={(objectif) => maj({ objectif })} />
        <Jetons nom="Séances par semaine" options={[1, 2, 3, 4, 5, 6].map((n) => [n, String(n)] as [number, string])} valeur={b.jours} onChange={(jours) => maj({ jours })} />
        <Jetons nom="Ton matériel" options={[['salle', 'Salle complète'], ['halteres', 'Haltères'], ['corps', 'Poids du corps']]} valeur={b.materiel} onChange={(materiel) => maj({ materiel })} />
      </>
    );
  }
  if (etape === 'corps') {
    const champ = (nom: string, cle: 'annee' | 'taille' | 'poids', aide: string) => (
      <label class="champ"><span class="champ__nom">{nom}</span><input class="champ__saisie donnee" inputMode="decimal" placeholder={aide} value={b[cle]} maxLength={6} onInput={(e) => maj({ [cle]: (e.target as HTMLInputElement).value })} /></label>
    );
    return (
      <>
        <Jetons nom="Pour la formule des calories" options={[['h', 'Homme'], ['f', 'Femme']]} valeur={b.sexe as string} onChange={(s) => maj({ sexe: s as 'h' | 'f' })} />
        {champ('Année de naissance', 'annee', '1990')}
        <div class="deux">{champ('Taille, cm', 'taille', '175')}{champ('Poids, kg', 'poids', '72,5')}</div>
      </>
    );
  }
  return (
    <>
      <label class="champ"><span class="champ__nom">Je me lève en général à</span><input class="champ__saisie" type="time" value={b.lever} onInput={(e) => maj({ lever: (e.target as HTMLInputElement).value })} /></label>
      <label class="champ">
        <span class="champ__nom">Pour être en forme, j'ai besoin de</span>
        <select class="champ__saisie" value={b.besoin} onChange={(e) => maj({ besoin: Number((e.target as HTMLSelectElement).value) })}>{BESOINS.map((x) => <option key={x} value={x}>{heures(x)}</option>)}</select>
      </label>
    </>
  );
}

export function Profil() {
  const [b, setB] = useState(() => depuisProfil(profilActif.value, dernierPoids.value));
  const [erreur, setErreur] = useState('');
  const maj = (m: Partial<Brouillon>) => { setErreur(''); setB({ ...b, ...m }); };
  const [aPreparer, setAPreparer] = useState<{ modeles: Modele[]; change: boolean } | null>(null);
  const enregistrer = async () => {
    const e = verifier(b);
    if (e) return setErreur(e);
    const avant = profilActif.value;
    const p = await sauver(b);
    await enregistrerProfil(p);
    // Un autre matériel ou un autre rythme demande d'autres séances : on les propose, sans toucher aux tiennes.
    const manquent = programme(p).filter((m) => !modeles.value.some((x) => x.id === m.id));
    if (manquent.length && (avant.materiel !== p.materiel || avant.joursParSemaine !== p.joursParSemaine)) return setAPreparer({ modeles: manquent, change: avant.materiel !== p.materiel && p.materiel !== 'salle' });
    fini('Profil enregistré');
  };
  const fini = (texte: string) => { annoncer(texte); retour(); };
  return (
    <Ecran titre="Profil" onRetour={retour} pied={<div class="pile">{erreur && <p class="erreur" role="alert">{erreur}</p>}<button type="button" class="bouton bouton--vert bouton--plein" onClick={() => void enregistrer()}>Enregistrer</button></div>}>
      <div class="pile pile--large">
        <Champs etape="but" b={b} maj={maj} />
        <Champs etape="corps" b={b} maj={maj} />
        <Champs etape="sommeil" b={b} maj={maj} />
        <p class="gris">Si tu changes de matériel ou de rythme, l'appli te propose les séances qui vont avec. Les tiennes restent dans Séance, « Mes séances ».</p>
      </div>
      {aPreparer && (
        <Confirmation
          neutre
          titre={`Ajouter ${aPreparer.modeles.length} séances ?`}
          texte={`${aPreparer.modeles.map((m) => m.nom).join(', ')}${aPreparer.change ? ', avec ce que tu as' : ''}. Tes séances actuelles restent dans « Mes séances »${aPreparer.change ? ', et le coach passe à celles-ci. Si tu annules, il garde les actuelles.' : '.'}`}
          action="Les ajouter"
          onConfirmer={async () => { for (const m of aPreparer.modeles) await enregistrerModele(distinguer(m, b.materiel)); modeleChoisi.value = null; fini('Séances ajoutées'); }}
          onFermer={() => fini('Profil enregistré')}
        />
      )}
    </Ecran>
  );
}

// --- Première ouverture --------------------------------------------------------------

const CLE = 'salle-depart';
const lu = (): { etape: number; b: Brouillon } | null => {
  try { return JSON.parse(localStorage.getItem(CLE) ?? 'null'); } catch { return null; }
};
const ETAPES: { id: Etape; titre: string; sous: string }[] = [
  { id: 'but', titre: 'Bienvenue', sous: 'Trois écrans, une minute. Salle prépare ensuite tes séances et tes calories. Tout se change ensuite dans Moi.' },
  { id: 'corps', titre: 'Ton corps', sous: 'Pour calculer ton besoin en calories. Tu peux laisser vide.' },
  { id: 'sommeil', titre: 'Ton sommeil', sous: 'Pour ton heure de coucher et la limite du café.' },
];

/** Fermer l'appli au milieu ne fait rien perdre : le brouillon attend. */
export function Depart() {
  const [{ etape, b }, setEtat] = useState(() => lu() ?? { etape: 0, b: depuisProfil(PROFIL_PAR_DEFAUT, dernierPoids.value) });
  const [erreur, setErreur] = useState('');
  const [occupe, setOccupe] = useState(false);
  const fichier = useRef<HTMLInputElement>(null);
  /** Une sauvegarde récente contient le profil, et l'accueil se ferme tout seul ; une ancienne non, et on le demande. */
  const lire = async (f?: File) => {
    if (!f) return;
    try {
      const x = await importer(await f.text());
      annoncer(`Restauré : ${x.seances} ${pluriel(x.seances, 'séance')}`);
      if (profil.value) try { localStorage.removeItem(CLE); } catch { /* sans effet */ }
    } catch (x) { setErreur((x as Error).message); }
  };
  const garder = (x: { etape: number; b: Brouillon }) => { setEtat(x); setErreur(''); try { localStorage.setItem(CLE, JSON.stringify(x)); } catch { /* stockage plein : le brouillon ne survivra pas, rien d'autre */ } };
  const e = ETAPES[etape] ?? ETAPES[0];
  const seances = historique.value.length;

  const finir = async (brouillon: Brouillon) => {
    setOccupe(true);
    const p = await sauver(brouillon);
    // Carnet neuf, séances d'origine jamais touchées : on met un programme à sa mesure. Sinon on ne touche à rien.
    const deDepart = modeles.value.length > 0 && modeles.value.every((m) => { const d = MODELES_DE_DEPART.find((x) => x.id === m.id); return d && JSON.stringify(d.lignes) === JSON.stringify(m.lignes); });
    if (!seances && !enCours.value && deDepart) {
      const anciens = modeles.value;
      for (const m of programme(p)) await enregistrerModele(m);
      for (const m of anciens) await supprimerModele(m.id);
    }
    try { localStorage.removeItem(CLE); } catch { /* sans effet */ }
    await enregistrerProfil(p);
  };
  const suivant = () => {
    const probleme = verifier(b);
    if (probleme) return setErreur(probleme);
    if (etape < 2) garder({ etape: etape + 1, b });
    else void finir(b);
  };

  return (
    <Ecran
      titre={e.titre}
      sous={etape === 0 && seances ? `Ton carnet est là : ${seances} ${pluriel(seances, 'séance')}. ${e.sous}` : e.sous}
      onRetour={etape > 0 ? () => garder({ etape: etape - 1, b }) : undefined}
      pied={
        <div class="pile">
          {erreur && <p class="erreur" role="alert">{erreur}</p>}
          <button type="button" class="bouton bouton--vert bouton--plein" disabled={occupe} onClick={suivant}>{etape < 2 ? 'Continuer' : 'C’est parti'}</button>
        </div>
      }
    >
      <div class="pile pile--large">
        <Champs etape={e.id} b={b} maj={(m) => garder({ etape, b: { ...b, ...m } })} />
        {etape === 0 && <button type="button" class="lien" onClick={() => fichier.current?.click()}>J'ai une sauvegarde à importer</button>}
        <input ref={fichier} type="file" accept="application/json,.json" hidden onChange={(x) => { const i = x.target as HTMLInputElement; void lire(i.files?.[0]); i.value = ''; }} />
      </div>
    </Ecran>
  );
}
