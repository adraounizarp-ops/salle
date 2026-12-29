import { useState } from 'preact/hooks';
import { aller, retour } from '../app/routeur';
import { Jours } from '../charts/Jours';
import { Nuit } from '../charts/Nuit';
import { aujourdhui, mesEffets, monCoucher, profilActif } from '../data/etat';
import { MARGE_NUIT, dette } from '../data/forme';
import { enregistrerProfil, jours, noterSommeil, remettreJour, reprendreMesure } from '../data/magasin';
import { dateLongue } from '../data/selection';
import { decaler, heures, horloge, midi, moyenne } from '../data/suivi';
import { annoncer } from '../ui/Annonce';
import { Ecran, Section } from '../ui/Ecran';
import { Feuille } from '../ui/Feuille';
import { Icone } from '../ui/Icone';
import '../ui/blocs.css';

export const versHeure = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const depuisHeure = (t: string) => { const [h, m] = t.split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null; };
export const BESOINS = Array.from({ length: 15 }, (_, i) => 390 + i * 15);

export function Sommeil({ noter }: { noter?: boolean }) {
  const [feuille, setFeuille] = useState(Boolean(noter));
  const p = profilActif.value;
  const cle = aujourdhui.value;
  const j = jours.value.find((x) => x.id === cle);
  const par = new Map(jours.value.map((x) => [x.id, x.sommeil ?? null]));
  const nuits = Array.from({ length: 14 }, (_, i) => decaler(cle, i - 13)).map((id) => ({ id, valeur: par.get(id) ?? null }));
  const connues = nuits.map((n) => n.valeur).filter((v): v is number => v !== null);
  const d = dette(jours.value, p.besoinSommeil, cle);
  const { avance, coucher, dernierCafe, ideal, palier } = monCoucher.value;
  const ecart = j?.sommeil !== undefined ? j.sommeil - p.besoinSommeil : 0;

  return (
    <Ecran titre="Sommeil" onRetour={retour}>
      <div class="pile">
        <div class="bloc">
          {j?.sommeil !== undefined ? (
            <>
              <div class="grand grand--moyen">{heures(j.sommeil)}</div>
              <p class="texte">
                {Math.abs(ecart) < MARGE_NUIT ? `Ton besoin de ${heures(p.besoinSommeil)} est couvert, à ${MARGE_NUIT} min près : c’est la précision de la montre.` : ecart < 0 ? <><span class="bas">{heures(ecart)} de moins</span> que ton besoin de {heures(p.besoinSommeil)}.</> : `${heures(ecart)} de plus que ton besoin de ${heures(p.besoinSommeil)}.`}
                {j.aLaMain && (j.corrigee ? ' Corrigée à la main.' : ' Notée à la main.')}
              </p>
              {j.segments && <div class="espace"><Nuit segments={j.segments} /></div>}
              <button type="button" class="lien" onClick={() => setFeuille(true)}>Corriger</button>
              {j.mesure && <button type="button" class="lien" onClick={() => void reprendreMesure(j.id)}>Reprendre la mesure de la montre, {heures(j.mesure.sommeil)}</button>}
            </>
          ) : (
            <>
              <h2 class="bloc__titre">Nuit pas encore notée</h2>
              <div class="deux espace">
                <button type="button" class="bouton bouton--fantome" onClick={() => aller('/montre')}>Ma montre</button>
                <button type="button" class="bouton bouton--vert" onClick={() => setFeuille(true)}>À la main</button>
              </div>
            </>
          )}
        </div>

        <div class="bloc">
          <h2 class="bloc__titre">Ce soir</h2>
          <p class="texte">Au lit à <strong>{horloge(coucher)}</strong>{palier ? `, une demi-heure plus tôt que d’habitude. Pour dormir ${heures(p.besoinSommeil)} et te lever à ${horloge(p.lever)}, il faudrait ${horloge(ideal)} : vas-y par étapes` : <> pour dormir {heures(p.besoinSommeil)} et te lever à {horloge(p.lever)}{avance > 0 && `, avec ${avance} min d'avance pour rattraper ton retard`}</>}. Dernier café à <strong>{horloge(dernierCafe)}</strong>.</p>
          <div class="deux espace">
            <label class="champ">
              <span class="champ__nom">Je me lève à</span>
              <input class="champ__saisie" type="time" value={versHeure(p.lever)} onChange={(e) => { const m = depuisHeure((e.target as HTMLInputElement).value); if (m !== null) void enregistrerProfil({ ...p, lever: m }); }} />
            </label>
            <label class="champ">
              <span class="champ__nom">J'ai besoin de</span>
              <select class="champ__saisie" value={p.besoinSommeil} onChange={(e) => void enregistrerProfil({ ...p, besoinSommeil: Number((e.target as HTMLSelectElement).value) })}>
                {BESOINS.map((b) => <option key={b} value={b}>{heures(b)}</option>)}
              </select>
            </label>
          </div>
          <details>
            <summary class="lien">Comment c'est calculé</summary>
            <p class="texte">Lever moins besoin, moins 15 minutes pour s'endormir. Avec du retard, 15 minutes plus tôt par heure entière manquante, 30 au maximum : au-delà, personne ne s'y tient. Une nuit à moins de 20 minutes de ton besoin ne compte pas comme un retard, la montre n'est pas plus précise. Pour le café, 8 h 45 avant le coucher : c'est un repère prudent, la sensibilité change beaucoup d'une personne à l'autre. Cette appli ne peut pas te réveiller : garde l'alarme de ta montre.</p>
          </details>
        </div>

        {connues.length > 0 && (
          <div class="bloc">
            <Jours titre="14 nuits" points={nuits} ecrire={heures} max={Math.max(p.besoinSommeil, ...connues) * 1.05} reference={p.besoinSommeil} libelleReference="Ton besoin" />
            <p class="texte espace">
              Moyenne {heures(moyenne(connues))} sur {connues.length} nuit{connues.length > 1 ? 's' : ''}.{' '}
              {d.minutes >= 60 ? <>Il te manque <strong>{heures(d.minutes)}</strong> sur {d.nuits > 1 ? `tes ${d.nuits} dernières nuits` : 'ta dernière nuit'}.</> : d.nuits >= 3 ? 'Pas de retard cette semaine.' : ''}
            </p>
          </div>
        )}
      </div>

      <Section titre="Ce qui change ton sommeil">
        <Effets />
      </Section>

      {feuille && <NoterNuit onFermer={() => { setFeuille(false); if (noter) retour(); }} />}
    </Ecran>
  );
}

/** L'écart entre les nuits avec et sans chaque habitude, avec son doute. */
export function Effets({ sansLien }: { sansLien?: boolean }) {
  const e = mesEffets.value;
  return (
    <div class="bloc bloc--lignes">
      {e.length === 0 ? (
        <p class="texte" style={{ paddingBlock: '16px' }}>Coche tes habitudes le soir. Il faut 5 nuits avec et 5 nuits sans une habitude pour comparer.</p>
      ) : (
        e.map((x) => (
          <div key={x.habitude} class="ligne">
            <span class="ligne__texte">
              <span class="ligne__nom">{x.habitude}</span>
              <span class="ligne__detail">{x.avec} nuits avec, {x.sans} sans{x.net ? '' : '. Trop peu net pour conclure'}</span>
            </span>
            <span class={`ligne__valeur ${x.net && x.minutes < 0 ? 'bas' : ''}`}>{x.minutes > 0 ? '+' : x.minutes < 0 ? '−' : ''}{Math.abs(x.minutes)} min<span class="gris">± {x.marge}</span></span>
          </div>
        ))
      )}
      {e.length > 0 && <p class="ligne gris">Ce sont des coïncidences mesurées, pas des preuves.</p>}
      {!sansLien && (
        <button type="button" class="ligne" onClick={() => aller('/journal')}>
          <span class="ligne__texte"><span class="ligne__nom">Remplir le journal</span></span>
          <Icone nom="chevron-droit" taille={18} />
        </button>
      )}
    </div>
  );
}

function NoterNuit({ onFermer }: { onFermer: () => void }) {
  const p = profilActif.value;
  const [id, setId] = useState(aujourdhui.value);
  const lu = jours.value.find((x) => x.id === id)?.sommeil;
  const [duree, setDuree] = useState(versHeure(lu ?? p.besoinSommeil));
  const m = depuisHeure(duree);
  const valide = m !== null && m >= 30 && m <= 960;

  const enregistrer = async () => {
    const avant = jours.value.find((x) => x.id === id);
    await noterSommeil(id, m);
    annoncer(`Nuit de ${heures(m!)} notée`, () => void (avant ? remettreJour(avant) : noterSommeil(id, null)));
    onFermer();
  };

  return (
    <Feuille titre="Noter une nuit" onFermer={onFermer} pied={<button type="button" class="bouton bouton--vert bouton--plein" disabled={!valide} onClick={() => void enregistrer()}>Enregistrer</button>}>
      <div class="pile">
        <label class="champ">
          <span class="champ__nom">Nuit terminée le</span>
          <select class="champ__saisie" value={id} onChange={(e) => { const c = (e.target as HTMLSelectElement).value; setId(c); setDuree(versHeure(jours.value.find((x) => x.id === c)?.sommeil ?? p.besoinSommeil)); }}>
            {[0, 1, 2, 3, 4, 5, 6].map((n) => decaler(aujourdhui.value, -n)).map((c) => <option key={c} value={c}>{dateLongue(new Date(midi(c)))}</option>)}
          </select>
        </label>
        <label class="champ">
          <span class="champ__nom">Durée dormie, en heures et minutes</span>
          <input class="champ__saisie" type="time" value={duree} onInput={(e) => setDuree((e.target as HTMLInputElement).value)} />
        </label>
        {!valide && <p class="erreur" role="alert">Entre 30 minutes et 16 heures.</p>}
        {jours.value.find((x) => x.id === id)?.segments && <p class="gris">Les phases vues par la montre ne correspondront plus à cette durée : elles seront mises de côté, et tu pourras les reprendre.</p>}
      </div>
    </Feuille>
  );
}
