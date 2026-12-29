import { aller, allerOnglet } from '../app/routeur';
import { aujourdhui, avis, besoinsLe, cibleDeMontre, energieDuJour, jourCourant, monCoucher, sportsDuJour, laForme, mange, maintenant, modeleChoisi, niveauHabituel, proposition, repasDuJour, seancesDuJour, stressDuJour, versionConseillee } from '../data/etat';
import { NUITS_REPERE, intervalle } from '../data/forme';
import { enCours, exportDepasse, journalDu, jours } from '../data/magasin';
import { formatNombre, pluriel } from '../data/metriques';
import { nommerMuscles } from '../data/modele';
import { dateLongue, seriesSeance, tonnageSeance } from '../data/selection';
import { motStress, moyenneStress } from '../data/stress';
import { heures, horloge, minuteDuJour } from '../data/suivi';
import { BarreChargee } from '../ui/BarreChargee';
import { Ecran } from '../ui/Ecran';
import { Icone } from '../ui/Icone';
import { BarreForme } from './Forme';
import '../ui/blocs.css';

/** Un écart plus petit que la marge n'est pas un écart. */
const comparer = (score: number, marge: number, habitude: number | null) =>
  habitude === null ? '' : Math.abs(score - habitude) <= marge ? 'Comme d’habitude.' : score > habitude ? 'Mieux que d’habitude.' : 'Moins que d’habitude.';

/** Où j'en suis, et la seule chose à faire maintenant. */
export function Jour() {
  const f = laForme.value;
  const j = jourCourant.value;
  const p = proposition(versionConseillee.value);
  const courante = enCours.value;
  const faitesEnCours = courante?.exercices.reduce((n, e) => n + e.series.filter((s) => s.faite && !s.echauffement).length, 0) ?? 0;
  const faites = seancesDuJour.value;
  const b = besoinsLe(aujourdhui.value);
  const conseil = avis.value;
  const m = mange.value;
  const { coucher, dernierCafe } = monCoucher.value;
  const cafeTardif = (journalDu(aujourdhui.value).cafes ?? []).map(minuteDuJour).filter((x) => x > dernierCafe).at(-1);
  const stress = moyenneStress(stressDuJour.value);
  const energie = energieDuJour.value.at(-1);
  const nuits = jours.value.filter((x) => x.sommeil !== undefined).length;
  const titre = dateLongue(new Date(maintenant.value));

  return (
    <Ecran titre={titre[0].toUpperCase() + titre.slice(1)}>
      <div class="pile">
        {f ? (
          <button type="button" class="bloc bloc--geste" onClick={() => aller('/forme')}>
            <div class="bloc__tete">
              <span class="bloc__titre">Forme</span>
              <span class="voir">Voir le calcul<Icone nom="chevron-droit" taille={16} /></span>
            </div>
            <div class="grand">
              {f.score}
              <span class="grand__unite">sur 100, {intervalle(f)}. {comparer(f.score, f.marge, niveauHabituel.value)}</span>
            </div>
            <div class="espace"><BarreForme forme={f} habitude={niveauHabituel.value} /></div>
            <p class="gris espace">{f.parts.map((p) => `${p.nom.replace(" au repos", "")} ${Math.round(p.points)}/${p.sur}`).join(', ')}</p>
          </button>
        ) : (
          <div class="bloc">
            <h2 class="bloc__titre">Ta nuit n'est pas encore là</h2>
            <p class="texte">
              {nuits === 0
                ? `Ta forme se calcule avec ta nuit, puis avec ton habitude à partir de la ${NUITS_REPERE + 1}e nuit.`
                : 'Récupère-la depuis ta montre, ou note juste sa durée.'}
            </p>
            <div class="deux espace">
              <button type="button" class="bouton bouton--fantome" onClick={() => aller('/montre')}>Ma montre</button>
              <button type="button" class="bouton bouton--fantome" onClick={() => aller('/sommeil/noter')}>À la main</button>
            </div>
          </div>
        )}

        <div class="bloc">
          {courante ? (
            <>
              <h2 class="bloc__titre">{courante.nom} est en cours</h2>
              <p class="texte">{faitesEnCours} {pluriel(faitesEnCours, 'série faite', 'séries faites')}.</p>
              <button type="button" class="bouton bouton--vert bouton--plein espace" onClick={() => aller('/execution')}>Reprendre</button>
            </>
          ) : faites.length ? (
            <>
              <h2 class="bloc__titre">{faites.at(-1)!.nom}, c'est fait</h2>
              <p class="texte">{seriesSeance(faites.at(-1)!)} {pluriel(seriesSeance(faites.at(-1)!), 'série')}, {formatNombre(tonnageSeance(faites.at(-1)!))} kg.</p>
              <button type="button" class="bouton bouton--fantome bouton--plein espace" onClick={() => aller(`/historique/${faites.at(-1)!.id}`)}>Voir son bilan</button>
            </>
          ) : p ? (
            <>
              <div class="bloc__tete">
                <h2 class="bloc__titre">{conseil === 'repos' ? 'Repos aujourd’hui' : `${conseil === 'tard' ? 'Demain : ' : ''}${p.modele.nom}${p.version === 'legere' ? ', version légère' : ''}`}</h2>
                {conseil !== 'repos' && <span class="gris">{p.minutes} min</span>}
              </div>
              <p class="texte">{conseil === 'repos' ? `Ta forme est à ${f!.score}, ${intervalle(f!)} : trop bas pour t’entraîner. ${p.modele.nom} attendra demain.` : conseil === 'tard' ? `Commencée maintenant, elle finirait trop près de ton coucher, à ${horloge(coucher)}.` : p.raison}</p>
              <button type="button" class={`bouton ${conseil === 'seance' ? 'bouton--vert' : 'bouton--fantome'} bouton--plein espace`} onClick={() => { modeleChoisi.value = null; allerOnglet('/seance'); }}>Voir la séance</button>
            </>
          ) : (
            <>
              <h2 class="bloc__titre">Aucune séance prête</h2>
              <button type="button" class="bouton bouton--vert bouton--plein espace" onClick={() => aller('/seances/nouvelle')}>Créer une séance</button>
            </>
          )}
        </div>

        <button type="button" class="bloc bloc--geste" onClick={() => allerOnglet('/manger')}>
          <div class="bloc__tete">
            <span class="bloc__titre">Calories</span>
            <span class="ligne__valeur">
              {b ? (m.kcal <= b.kcal ? `${formatNombre(b.kcal - m.kcal)} kcal à manger` : `${formatNombre(m.kcal - b.kcal)} kcal au-dessus`) : m.kcal ? `${formatNombre(m.kcal)} kcal` : 'besoin à calculer'}
            </span>
          </div>
          <BarreChargee
            troncons={repasDuJour.value.map((r) => ({ id: r.id, libelle: r.nom, tonnage: r.portions.reduce((t, x) => t + x.kcal, 0) }))}
            reference={b?.kcal}
            unite="kcal"
          />
          <p class="gris espace">{!b ? 'Il manque ta taille, ton poids ou ton année de naissance : ouvre Moi, puis Profil.' : repasDuJour.value.length ? repasDuJour.value.map((r) => r.nom).join(', ') : 'Aucun repas noté aujourd’hui'}{cibleDeMontre.value && '. Ton besoin vient maintenant de ta montre, plus de la formule.'}</p>
        </button>

        <div class="bloc bloc--lignes">
          <Rangee nom="Sommeil" valeur={j?.sommeil !== undefined ? heures(j.sommeil) : 'à noter'} detail={cafeTardif !== undefined ? `Café à ${horloge(cafeTardif)}, après ta limite de ${horloge(dernierCafe)}. Ce soir, au lit à ${horloge(coucher)}` : `Ce soir, au lit à ${horloge(coucher)}`} onOuvrir={() => aller('/sommeil')} />
          <Rangee nom="Stress et énergie" valeur={stress !== null ? motStress(stress) : energie ? `${energie.energie} sur 100` : undefined} detail={stress !== null ? `Stress moyen ${stress}${energie ? `, énergie ${energie.energie}` : ''} sur 100` : energie ? stressDuJour.value.length ? 'Énergie estimée. Trop peu de pouls pour le stress' : 'Énergie estimée. Le stress attend ton pouls' : 'Se calcule avec le pouls de la journée'} onOuvrir={() => aller('/stress')} />
          {sportsDuJour.value.map((s) => <Rangee key={s.id} nom={s.nom} valeur={`${Math.round(s.dureeSec / 60)} min`} detail={nommerMuscles(s.exercices[0].slug) ? `Compté dans la fatigue de ${nommerMuscles(s.exercices[0].slug)}` : 'Compté dans tes calories'} onOuvrir={() => aller(`/historique/${s.id}`)} />)}
          {Boolean(j?.pas) && (
            <div class="ligne">
              <span class="ligne__texte"><span class="ligne__nom">Activité</span><span class="ligne__detail">{j!.actif ? `${formatNombre(j!.actif)} kcal dépensées en bougeant` : 'Mesuré par ta montre'}</span></span>
              <span class="ligne__valeur">{formatNombre(j!.pas!)} pas</span>
            </div>
          )}
        </div>

        {exportDepasse() && (
          <button type="button" class="bloc bloc--geste" onClick={() => aller('/reglages')}>
            <span class="bloc__titre">Sauvegarde ton carnet</span>
            <p class="gris">Tes données ne vivent que dans ce téléphone. Un fichier par mois suffit.</p>
          </button>
        )}
      </div>
    </Ecran>
  );
}

export function Rangee({ nom, detail, valeur, onOuvrir }: { nom: string; detail?: string; valeur?: string; onOuvrir: () => void }) {
  return (
    <button type="button" class="ligne" onClick={onOuvrir}>
      <span class="ligne__texte">
        <span class="ligne__nom">{nom}</span>
        {detail && <span class="ligne__detail">{detail}</span>}
      </span>
      {valeur && <span class="ligne__valeur">{valeur}</span>}
      <Icone nom="chevron-droit" taille={18} />
    </button>
  );
}
