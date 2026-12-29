import { useEffect, useState } from 'preact/hooks';
import * as magasin from '../data/magasin';
import { enCours, historique, mesures, modeles, pret, profil, reglages } from '../data/magasin';
import type { Proposition } from '../data/coach';
import { aujourdhui, modeleChoisi, proposition, vientDeFinir } from '../data/etat';
import type { Modele } from '../data/modele';
import { exercicesConnus, modeleDe } from '../data/selection';
import { Ecran } from '../ui/Ecran';
import { feuillesOuvertes } from '../ui/Feuille';
import { Onglets } from '../ui/Onglets';
import { AjouterAliment, ScannerAliment } from '../screens/AjouterAliment';
import { Analyses } from '../screens/Analyses';
import { Coach } from '../screens/Coach';
import { Forme } from '../screens/Forme';
import { Jour } from '../screens/Jour';
import { Journal } from '../screens/Journal';
import { Manger } from '../screens/Manger';
import { Moi } from '../screens/Moi';
import { Montre } from '../screens/Montre';
import { Depart, Profil } from '../screens/Profil';
import { Sommeil } from '../screens/Sommeil';
import { Stress } from '../screens/Stress';
import { Annonce } from '../ui/Annonce';
import { Mouvement } from '../ui/Mouvement';
import { Confirmation } from '../ui/Confirmation';
import { Execution } from '../screens/Execution';
import { Historique } from '../screens/Historique';
import { HistoriqueDetail } from '../screens/HistoriqueDetail';
import { Progres } from '../screens/Progres';
import { Reglages } from '../screens/Reglages';
import { Seances } from '../screens/Seances';
import { SeanceDetail } from '../screens/SeanceDetail';
import { SeanceEditeur } from '../screens/SeanceEditeur';
import { SeanceProposee } from '../screens/SeanceProposee';
import { ApresCoup } from '../screens/ApresCoup';
import { ignorerDoubleTouche } from './doubletouche';
import { aller, allerOnglet, apparier, chemin, ongletDe, remplacer, retour } from './routeur';
import '../ui/blocs.css';
import './shell.css';

ignorerDoubleTouche();

/**
 * La coquille : elle choisit l'écran et relaie les actions vers le magasin.
 *
 * Elle ne tient plus d'état métier — tout vient des signaux de `magasin.ts`,
 * seul module à parler à la base.
 */
export function Shell() {
  const [aRemplacer, setARemplacer] = useState<Proposition | null>(null);

  useEffect(() => {
    void magasin.demarrer();

    // Si l'app passe en arrière-plan en pleine série, on écrit sans attendre le
    // délai : iOS peut la suspendre à tout moment.
    const sortie = () => {
      if (document.visibilityState === 'hidden') void magasin.viderLeDiffere();
    };
    document.addEventListener('visibilitychange', sortie);
    return () => document.removeEventListener('visibilitychange', sortie);
  }, []);

  const route = chemin.value;

  // Pendant une séance, la barre d'onglets disparaît : l'écran est en mode
  // concentré, et ces 58 px reviennent au pavé de saisie.
  //
  // L'éditeur la perd pour une autre raison : il tient des modifications non
  // enregistrées, et un doigt qui touchait un onglet les jetait sans un mot.
  // On sort par « ‹ » ou par « Enregistrer », pas par accident.
  //
  // Une feuille ouverte la fait disparaître aussi : son bouton d'action tombe
  // dans la même bande de pixels, et laisser les deux se superposer revient à
  // parier sur l'ordre d'empilement du navigateur.
  const pleinEcran = Boolean(
    apparier('/execution') || apparier('/seances/nouvelle') || apparier('/seances/:id/modifier') || apparier('/apres-coup'),
  );

  const sansOnglets = pleinEcran || feuillesOuvertes.value > 0;

  const lancer = (p: Proposition) => {
    setARemplacer(null);
    magasin.majEnCours(magasin.preparer(p));
    modeleChoisi.value = null;
    aller('/execution');
  };
  /** Une séance déjà entamée ne s'écrase pas sans le demander. */
  const demarrer = (p: Proposition) => (enCours.value?.exercices.some((e) => e.series.some((s) => s.faite)) ? setARemplacer(p) : lancer(p));
  /** Partir d'un modèle passe par le coach : mêmes charges que dans l'onglet Séance. */
  const demarrerModele = (m: Modele) => {
    const p = proposition('prevue', m);
    if (p) demarrer(p);
  };

  const terminer = async (note?: string) => {
    const faite = await magasin.terminer(note);
    // On atterrit sur le bilan de la séance qu'on vient de faire, pas sur une
    // liste où il faudrait la retrouver.
    if (faite) {
      vientDeFinir.value = faite.id;
      remplacer(`/historique/${faite.id}`);
    }
    else allerOnglet('/');
  };

  if (!pret.value) {
    return (
      <div class="shell">
        <div class="shell__ecran">
          <Ecran titre="Salle">
            <p class="chantier">Ouverture du carnet…</p>
          </Ecran>
        </div>
      </div>
    );
  }

  // Premier lancement, ou première fois depuis la refonte : trois questions. Une séance en cours, ou son bilan, passe avant.
  if (profil.value === null && !enCours.value && !vientDeFinir.value) {
    return (
      <div class="shell" data-plein="true">
        <div class="shell__ecran"><Depart /></div>
      </div>
    );
  }

  const ecran = () => {
    if (apparier('/')) return <Jour />;
    if (apparier('/forme')) return <Forme />;
    if (apparier('/sommeil')) return <Sommeil />;
    if (apparier('/sommeil/noter')) return <Sommeil noter />;
    if (apparier('/stress')) return <Stress />;
    if (apparier('/montre')) return <Montre />;
    if (apparier('/coach')) return <Coach />;
    if (apparier('/moi')) return <Moi prenom={reglages.value.prenom} />;
    if (apparier('/journal')) return <Journal />;
    if (apparier('/analyses')) return <Analyses />;
    if (apparier('/profil')) return <Profil />;

    if (apparier('/manger')) return <Manger key={aujourdhui.value} jour={aujourdhui.value} />;
    const repas = apparier('/manger/jour/:jour') ?? apparier('/manger/ajouter/:jour') ?? apparier('/manger/scanner/:jour');
    if (repas) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(repas.jour) || repas.jour > aujourdhui.value) return <Introuvable />;
      if (apparier('/manger/ajouter/:jour')) return <AjouterAliment jour={repas.jour} />;
      if (apparier('/manger/scanner/:jour')) return <ScannerAliment jour={repas.jour} />;
      return <Manger key={repas.jour} jour={repas.jour} />;
    }

    if (apparier('/seance')) {
      return (
        <SeanceProposee
          onDemarrer={demarrer}
          onReprendre={() => aller('/execution')}
          onLibre={() => {
            magasin.majEnCours(magasin.seanceLibre());
            aller('/execution');
          }}
          onApresCoup={() => aller('/apres-coup')}
          onGerer={() => aller('/seances')}
        />
      );
    }

    if (apparier('/apres-coup')) return <ApresCoup onRetour={retour} onFait={(s) => { vientDeFinir.value = s.id; remplacer(`/historique/${s.id}`); }} />;

    if (apparier('/seances')) {
      return (
        <Seances
          modeles={modeles.value}
          historique={historique.value}
          onOuvrir={(m) => aller(`/seances/${m.id}`)}
          onFavorite={(m) => void magasin.basculerFavorite(m.id)}
          onNouvelle={() => aller('/seances/nouvelle')}
          onRetour={retour}
        />
      );
    }

    if (apparier('/seances/nouvelle')) {
      return (
        <SeanceEditeur
          modele={{ id: `m${Date.now()}`, nom: '', favorite: false, lignes: [] }}
          historique={historique.value}
          modeles={modeles.value}
          nouvelle
          onAnnuler={retour}
          onEnregistrer={async (m) => {
            await magasin.enregistrerModele(m);
            remplacer(`/seances/${m.id}`);
          }}
        />
      );
    }

    const edition = apparier('/seances/:id/modifier');
    if (edition) {
      const m = modeles.value.find((x) => x.id === edition.id);
      if (!m) return <Introuvable />;
      return (
        <SeanceEditeur
          modele={m}
          historique={historique.value}
          modeles={modeles.value}
          onAnnuler={retour}
          onEnregistrer={async (suivant) => {
            await magasin.enregistrerModele(suivant);
            retour();
          }}
          onSupprimer={async () => {
            await magasin.supprimerModele(m.id);
            allerOnglet('/seances');
          }}
        />
      );
    }

    const detail = apparier('/seances/:id');
    if (detail) {
      const m = modeles.value.find((x) => x.id === detail.id);
      if (!m) return <Introuvable />;
      return (
        <SeanceDetail
          modele={m}
          historique={historique.value}
          onRetour={retour}
          onFavorite={() => void magasin.basculerFavorite(m.id)}
          onModifier={() => aller(`/seances/${m.id}/modifier`)}
          onDemarrer={() => demarrerModele(m)}
          onSupprimer={async () => {
            await magasin.supprimerModele(m.id);
            allerOnglet('/seances');
          }}
        />
      );
    }

    if (apparier('/execution')) {
      const s = enCours.value;
      if (!s) return <Introuvable />;
      return (
        <Execution
          seance={s}
          connus={exercicesConnus(historique.value, modeles.value)}
          onChangement={magasin.majEnCours}
          onQuitter={() => allerOnglet('/seance')}
          onAbandonner={async () => {
            await magasin.abandonner();
            allerOnglet('/seance');
          }}
          onTerminer={terminer}
          avecSon={reglages.value.sonRepos}
        />
      );
    }

    const passee = apparier('/historique/:id');
    if (passee) {
      const s = historique.value.find((x) => x.id === passee.id);
      if (!s) return <Introuvable />;
      return (
        <HistoriqueDetail
          seance={s}
          historique={historique.value}
          modeles={modeles.value}
          onRetour={retour}
          onRefaire={() => {
            // « Cette séance » : les exercices faits ce jour-là. Le modèle ne sert que s'il a exactement les mêmes.
            const m = modeles.value.find((x) => x.id === s.modeleId);
            const memes = m && m.lignes.map((l) => l.slug).join() === s.exercices.map((e) => e.slug).join();
            demarrerModele(memes ? m : modeleDe(s));
          }}
          onSupprimer={async () => {
            await magasin.supprimerSeance(s.id);
            retour();
          }}
        />
      );
    }

    if (apparier('/historique')) {
      return (
        <Historique
          historique={historique.value}
          onOuvrir={(s) => aller(`/historique/${s.id}`)}
          onDemarrer={() => allerOnglet('/seance')}
          onRetour={retour}
        />
      );
    }

    if (apparier('/progres') || apparier('/progres/corps')) {
      return (
        <Progres
          vueInitiale={apparier('/progres/corps') ? 'corps' : 'seance'}
          onRetour={retour}
          modeles={modeles.value}
          historique={historique.value}
          mesures={mesures.value}
          onMesure={magasin.enregistrerMesure}
          onSupprimerMesure={magasin.supprimerMesure}
        />
      );
    }

    if (apparier('/reglages')) {
      return (
        <Reglages
          reglages={reglages.value}
          nombreSeances={historique.value.length}
          onModifier={magasin.majReglages}
          onExporter={magasin.exporter}
          onImporter={magasin.importer}
          onDemonstration={magasin.chargerDemonstration}
          onRemiseAZero={magasin.remiseAZero}
          onRetour={retour}
        />
      );
    }

    return <Introuvable />;
  };

  return (
    <div class="shell" data-plein={pleinEcran ? 'true' : undefined}>
      <div class="shell__ecran">{ecran()}</div>

      {!sansOnglets && <Onglets actif={vientDeFinir.value && route === `/historique/${vientDeFinir.value}` ? '/seance' : ongletDe(route)} onOnglet={allerOnglet} />}
      <Mouvement />
      <Annonce />
      {aRemplacer && (
        <Confirmation
          titre={`Remplacer « ${enCours.value?.nom} » ?`}
          texte="Cette séance est en cours et ses séries ne sont pas enregistrées. Termine-la d'abord si tu veux la garder."
          action={`Commencer « ${aRemplacer.modele.nom} »`}
          onConfirmer={() => lancer(aRemplacer)}
          onFermer={() => setARemplacer(null)}
        />
      )}
    </div>
  );
}

function Introuvable() {
  return (
    <Ecran titre="Écran introuvable" onRetour={() => allerOnglet('/')}>
      <p class="chantier">Cette adresse n'existe pas ou plus.</p>
    </Ecran>
  );
}
