import { aller } from '../app/routeur';
import { aujourdhui, dernierPoids, maintenant, profilActif } from '../data/etat';
import { analyses, exportDepasse, historique, journalDu, jours, mesures } from '../data/magasin';
import { formatCharge, pluriel } from '../data/metriques';
import { ilYA, recordsRecents } from '../data/selection';
import { decaler } from '../data/suivi';
import { Ecran } from '../ui/Ecran';
import { Rangee } from './Jour';
import '../ui/blocs.css';

const OBJECTIFS = { muscle: 'Prendre du muscle', perte: 'Perdre du gras', forme: 'Rester en forme' };

/** Ce qui s'accumule : progrès, historique, corps, habitudes. */
export function Moi({ prenom }: { prenom: string }) {
  const h = historique.value;
  const p = profilActif.value;
  const derniere = h.at(-1);
  const records = recordsRecents(h, 30).length;
  const mesure = mesures.value.at(-1);
  const hors = analyses.value.filter((a, i, t) => t.findIndex((x) => x.nom === a.nom) === i && ((a.min !== undefined && a.valeur < a.min) || (a.max !== undefined && a.valeur > a.max))).length;
  const recue = [...jours.value].reverse().find((j) => !j.aLaMain);
  const soir = journalDu(aujourdhui.value).repondu;
  void maintenant.value;

  return (
    <Ecran titre={prenom || 'Moi'}>
      <div class="pile">
        <div class="bloc bloc--lignes">
          <Rangee nom="Progrès" detail={records ? `${records} ${pluriel(records, 'record')} en 30 jours` : 'Tonnage, charges, muscles'} onOuvrir={() => aller('/progres')} />
          <Rangee nom="Historique" detail={derniere ? `${derniere.nom}, ${ilYA(derniere.date)}` : 'Aucune séance pour l’instant'} valeur={h.length ? `${h.length}` : undefined} onOuvrir={() => aller('/historique')} />
          <Rangee nom="Corps" detail={mesure ? `Dernier relevé ${ilYA(mesure.date)}` : 'Poids, tours, photos'} valeur={dernierPoids.value ? `${formatCharge(dernierPoids.value)} kg` : undefined} onOuvrir={() => aller('/progres/corps')} />
        </div>
        <div class="bloc bloc--lignes">
          <Rangee nom="Journal" detail={soir ? 'Rempli pour aujourd’hui' : journalDu(decaler(aujourdhui.value, -1)).repondu ? 'À remplir ce soir' : 'Tes habitudes, pour voir ce qui change ton sommeil'} onOuvrir={() => aller('/journal')} />
          <Rangee nom="Prise de sang" detail={analyses.value.length ? (hors ? `${hors} ${pluriel(hors, 'valeur')} hors des bornes du labo` : 'Toutes dans les bornes du labo') : 'Garder tes résultats au même endroit'} onOuvrir={() => aller('/analyses')} />
          <Rangee nom="Ma montre" detail={recue ? `Dernières données ${ilYA(recue.recuLe)}` : 'À relier avec un raccourci iPhone'} onOuvrir={() => aller('/montre')} />
        </div>
        <div class="bloc bloc--lignes">
          <Rangee nom="Profil" detail={`${OBJECTIFS[p.objectif]}, ${p.joursParSemaine} ${pluriel(p.joursParSemaine, 'séance')} par semaine`} onOuvrir={() => aller('/profil')} />
          <Rangee nom="Réglages et sauvegarde" detail={exportDepasse() ? 'Sauvegarde à faire' : 'Matériel, son, export'} onOuvrir={() => aller('/reglages')} />
        </div>
      </div>
    </Ecran>
  );
}
