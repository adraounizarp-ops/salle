import { useState } from 'preact/hooks';
import { aujourdhui, sportDejaCompte } from '../data/etat';
import { enregistrerSeance, historique, supprimerSeance } from '../data/magasin';
import { EXERCICES, fiche, nommerMuscles } from '../data/modele';
import { estSport } from '../data/selection';
import { decaler, midi } from '../data/suivi';
import { annoncer } from './Annonce';
import { Feuille } from './Feuille';
import '../screens/manger.css';

const SPORTS = ['badminton', 'running', 'cycling', 'swimming', 'walking', 'football', 'basketball', 'tennis', 'escalade', 'rowing', 'hiking'].filter((s) => EXERCICES.some((e) => e.slug === s));

/** Un sport, une durée : c'est tout ce qu'il faut pour que la fatigue des jambes en tienne compte. */
export function FeuilleSport({ onFermer }: { onFermer: () => void }) {
  const dernier = [...historique.value].reverse().find(estSport)?.exercices[0];
  const [slug, setSlug] = useState(dernier?.slug ?? SPORTS[0]);
  const [minutes, setMinutes] = useState(String(Math.round((dernier?.series[0]?.reps ?? 3600) / 60)));
  const [jour, setJour] = useState(aujourdhui.value);
  const m = Number(minutes.replace(',', '.'));
  const valide = Number.isFinite(m) && m >= 1 && m <= 600;
  const noms = [...new Set([slug, ...SPORTS])];
  const kcal = sportDejaCompte.value ? 'Tes calories ne bougent pas : ta montre compte déjà cet effort dans ta dépense.' : 'Ses calories s’ajoutent à ton besoin du jour.';

  const enregistrer = async () => {
    const id = `s${Date.now()}`;
    // Aujourd'hui, c'est maintenant ; un autre jour, on ne connaît pas l'heure : 18 h.
    const date = jour === aujourdhui.value ? Date.now() : midi(jour) + 6 * 3_600_000;
    const secondes = Math.round(m * 60);
    await enregistrerSeance({ id, modeleId: null, nom: fiche(slug).nomFr, date, dureeSec: secondes, exercices: [{ slug, series: [{ reps: secondes, charge: 0, echauffement: false, faite: true }] }] });
    annoncer(`${fiche(slug).nomFr} noté, ${Math.round(m)} min`, () => void supprimerSeance(id));
    onFermer();
  };

  return (
    <Feuille titre="Noter un sport" sous={nommerMuscles(slug) ? `Une heure compte comme 6 séries pour la fatigue de ${nommerMuscles(slug)}. ${kcal}` : `Ne compte pas dans ta fatigue. ${kcal}`} onFermer={onFermer} pied={<button type="button" class="bouton bouton--vert bouton--plein" disabled={!valide} onClick={() => void enregistrer()}>Enregistrer</button>}>
      <div class="pile">
        <div class="champ" role="group" aria-label="Quel sport ?">
          <span class="champ__nom">Quel sport ?</span>
          <div class="doses">{noms.map((s) => <button key={s} type="button" class="filtre" data-actif={s === slug} aria-pressed={s === slug} onClick={() => setSlug(s)}>{fiche(s).nomFr}</button>)}</div>
        </div>
        <label class="champ"><span class="champ__nom">Combien de minutes ?</span><input class="champ__saisie donnee" inputMode="numeric" value={minutes} onFocus={(e) => (e.target as HTMLInputElement).select()} onInput={(e) => setMinutes((e.target as HTMLInputElement).value)} /></label>
        <div class="champ" role="group" aria-label="Quand ?">
          <span class="champ__nom">Quand ?</span>
          <div class="doses">{([[0, 'Aujourd’hui'], [-1, 'Hier'], [-2, 'Avant-hier']] as [number, string][]).map(([n, nom]) => <button key={n} type="button" class="filtre" data-actif={jour === decaler(aujourdhui.value, n)} aria-pressed={jour === decaler(aujourdhui.value, n)} onClick={() => setJour(decaler(aujourdhui.value, n))}>{nom}</button>)}</div>
        </div>
        {!valide && <p class="erreur" role="alert">Entre 1 et 600 minutes.</p>}
      </div>
    </Feuille>
  );
}
