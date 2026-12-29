import { Jours } from '../charts/Jours';
import { laForme, maintenant, niveauHabituel, serieDeForme } from '../data/etat';
import { GROUPES_SUIVIS, REGLES, intervalle, recuperation, type Forme as F } from '../data/forme';
import { historique } from '../data/magasin';
import { nomGroupe } from '../data/modele';
import { BarreChargee } from '../ui/BarreChargee';
import { Ecran, Section } from '../ui/Ecran';
import { Icone } from '../ui/Icone';
import { retour, aller } from '../app/routeur';
import '../ui/blocs.css';

/** La forme sur la barre signature : un tronçon par part, le trait blanc à l'habitude. */
export function BarreForme({ forme, habitude }: { forme: F; habitude: number | null }) {
  const total = forme.parts.reduce((t, p) => t + p.sur, 0);
  return (
    <BarreChargee
      troncons={forme.parts.map((p) => ({ id: p.cle, libelle: p.nom, tonnage: Math.round((p.points / total) * 100) }))}
      reference={habitude ?? 0}
      libelleReference={`Ton habitude sur ${Math.min(14, serieDeForme.value.slice(0, -1).filter((x) => x.score !== null).length)} jours`}
      echelle={100}
      unite="points"
    />
  );
}

const virgule = (n: number) => n.toFixed(1).replace('.', ',');

export function Forme() {
  const f = laForme.value;
  const recup = recuperation(historique.value, maintenant.value);

  return (
    <Ecran titre="Forme" sous="Un repère calculé ici, pas une mesure médicale." onRetour={retour}>
      {!f ? (
        <div class="bloc">
          <h2 class="bloc__titre">Pas de forme aujourd'hui</h2>
          <p class="texte">Il faut au moins ta nuit, ta VFC ou ton pouls au repos.</p>
          <button type="button" class="bouton bouton--vert bouton--plein espace" onClick={() => aller('/montre')}>Recevoir ma journée</button>
        </div>
      ) : (
        <div class="pile">
          <div class="bloc">
            <div class="grand">{f.score}<span class="grand__unite">sur 100, {intervalle(f)}</span></div>
            <div class="espace"><BarreForme forme={f} habitude={niveauHabituel.value} /></div>
          </div>

          <ul class="bloc bloc--lignes">
            {f.parts.map((p, i) => (
              <li key={p.cle}>
                <div class="ligne">
                  <span class="puce" style={{ background: `var(--vert-${i + 1})` }} />
                  <span class="ligne__texte">
                    <span class="ligne__nom">{p.nom}</span>
                    <span class="ligne__detail">{p.detail}</span>
                  </span>
                  <span class="ligne__valeur">{virgule(p.points)}<span class="gris">sur {p.sur}</span></span>
                </div>
              </li>
            ))}
            {f.manques.map((m) => (
              <li key={m.nom}>
                <div class="ligne">
                  <span class="puce" style={{ background: 'var(--trait-appuye)' }} />
                  <span class="ligne__texte">
                    <span class="ligne__nom">{m.nom}</span>
                    <span class="ligne__detail">{m.message}</span>
                  </span>
                  <span class="ligne__valeur gris">hors total</span>
                </div>
              </li>
            ))}
          </ul>

          <details class="bloc bloc--lignes">
            <summary class="ligne">
              <span class="ligne__texte"><span class="ligne__nom">Refaire le calcul, et pourquoi ± {f.marge}</span></span>
              <Icone nom="chevron-droit" taille={18} />
            </summary>
            <div class="depliant__corps texte pile">
              <p>Le score est {f.parts.map((p) => virgule(p.points)).join(' + ')} points sur {f.parts.reduce((t, p) => t + p.sur, 0)}, ramenés à 100. Voici la règle de chaque part, et son doute :</p>
              <ul>
                {f.parts.map((p) => <li key={p.cle}><strong>{p.nom}</strong> : {REGLES[p.cle]}. Doute ± {virgule(p.doute)}, {p.origine}.</li>)}
              </ul>
              <p>Les doutes s'ajoutent en racine de la somme des carrés{f.manques.length ? ', ramenés à 100 comme le score' : ''}{f.manques.length ? `, avec ${virgule((100 - f.parts.reduce((t, p) => t + p.sur, 0)) / 4)} pour ce qui manque : un quart des points absents` : ''}. Le partage 40, 30, 15, 15 est un choix de cette appli, pas une règle scientifique.</p>
            </div>
          </details>

          <div class="bloc">
            <Jours titre="14 derniers jours" points={serieDeForme.value.slice(-14).map((s) => ({ id: s.id, valeur: s.score }))} ecrire={(v) => `${Math.round(v)}`} max={100} reference={niveauHabituel.value} libelleReference="Ton habitude" />
            <p class="graphique__note">Calculée à ton réveil : la séance du jour comptera dans la forme de demain.</p>
          </div>
        </div>
      )}

      <Section titre="Récupération des muscles">
        <ul class="bloc bloc--lignes">
          {GROUPES_SUIVIS.map((g) => {
            const r = recup.get(g)!;
            const h = r.date ? Math.round((maintenant.value - r.date) / 3_600_000) : null;
            return (
              <li key={g}>
                <div class="ligne">
                  <span class="ligne__texte">
                    <span class="ligne__nom">{nomGroupe(g)}</span>
                    <span class="ligne__detail">{h === null ? 'Au repos depuis plus de 3 jours' : h < 1 ? 'Travaillé à l’instant' : `Travaillé il y a ${h} h`}</span>
                  </span>
                  <span class="ligne__valeur">{Math.round(r.part * 100)} %</span>
                </div>
              </li>
            );
          })}
        </ul>
        <p class="gris espace">Règle simple : 12 séries fraîches vident un muscle, 72 h le remplissent. Une heure de badminton ou de course compte comme 6 séries de jambes. La vraie durée varie selon les gens et les séances.</p>
      </Section>
    </Ecran>
  );
}
