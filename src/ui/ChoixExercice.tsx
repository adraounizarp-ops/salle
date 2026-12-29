import { useMemo, useState } from 'preact/hooks';
import { EXERCICES, GROUPES, fiche, type FicheExercice } from '../data/modele';
import { BandeH } from './BandeH';
import { Icone } from './Icone';
import { Illustration } from './Illustration';
import './choix-exercice.css';

const sansAccents = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Les mots qu'on dit en salle, et ceux du catalogue. */
const SYNONYMES: Record<string, string> = { planche: 'gainage plank', abdos: 'abdominaux crunch', abdo: 'abdominaux crunch', pecs: 'pectoraux', pec: 'pectoraux', dc: 'developpe couche', sdt: 'souleve de terre', biceps: 'biceps curl', velo: 'velo bike cycling', course: 'course run tapis', tapis: 'tapis treadmill course' };

const textes = new Map(EXERCICES.map((e) => [e.slug, ` ${sansAccents(`${e.nomFr} ${e.nomEn} ${e.muscle} ${e.materiel} ${GROUPES.find((g) => g.id === e.groupe)?.nom ?? ''}`)}`]));

/** « pompes », « tractions », « fentes » : le catalogue est au singulier. */
const singulier = (m: string) => (m.length > 3 ? m.replace(/[sx]$/, '') : m);

/** Chaque mot tapé doit commencer un mot de l'exercice : « dev couche halt » trouve le développé couché haltères. */
const contient = (slug: string, mots: string[]) => {
  const t = textes.get(slug)!;
  return mots.every((m) => t.includes(` ${m}`) || t.includes(` ${singulier(m)}`) || (m.length > 3 && t.includes(m)) || (SYNONYMES[m] ?? SYNONYMES[singulier(m)] ?? '').split(' ').some((s) => s && t.includes(` ${s}`)));
};

/** Le nom qui commence par les mots tapés d'abord, le plus court en tête : « squat » donne le squat, pas la fente bulgare. */
const pertinence = (e: FicheExercice, demande: string) => {
  const q = demande.split(' ').map(singulier).join(' ');
  const fr = sansAccents(e.nomFr), en = sansAccents(e.nomEn);
  const place = (n: string) => (n === q ? 0 : n.startsWith(`${q} `) ? 1 : n.startsWith(q) ? 2 : ` ${n}`.includes(` ${q}`) ? 3 : 5);
  return Math.min(place(fr), place(en) + 0.5) * 100 + fr.length;
};

/** Même muscle, même façon de compter, même matériel : ce qui remplace vraiment. Un étirement ne remplace pas un tirage. */
const affinite = (e: FicheExercice, f: FicheExercice, connu: boolean) =>
  (e.muscle === f.muscle ? 6 : f.secondaires.includes(e.muscle) || e.secondaires.includes(f.muscle) ? 2 : 0) + (e.type === f.type ? 3 : 0) + (e.materiel === f.materiel ? 2 : 0)
  + e.secondaires.filter((m) => f.secondaires.includes(m)).length + (connu ? 2 : 0) - (e.etirement !== f.etirement ? 8 : 0) - (e.materiel === 'Élastique' && f.materiel !== 'Élastique' ? 2 : 0);

/** Au-delà, la liste ne sert plus à rien : on affine la recherche. */
const PLAFOND = 80;

interface Props {
  /** Slugs déjà dans la séance : on les marque plutôt que de les cacher. */
  dejaLa?: string[];
  /** Ce qu'on pratique déjà, du plus récent au plus ancien. */
  connus?: string[];
  onChoisir: (f: FicheExercice) => void;
  onFermer: () => void;
  /** Remplacer un développé couché : on ouvre sur les pectoraux. */
  groupeInitial?: string;
  /** L'exercice à remplacer : ceux qui lui ressemblent passent devant. */
  proche?: string;
  /** Texte du bouton de sortie, quand on en choisit plusieurs d'affilée. */
  fermer?: string;
}

/**
 * Le sélecteur d'exercices, en plein écran.
 *
 * Le catalogue en compte 302 ; dans les faits on refait toujours les mêmes.
 * Sans recherche ni filtre, la liste s'ouvre donc sur son répertoire personnel
 * plutôt que sur les abducteurs à la machine, premiers dans l'alphabet.
 *
 * La recherche ignore les accents et regarde les deux langues, plus le muscle
 * et le matériel : l'exercice vu sur une vidéo en anglais se retrouve sans
 * traduire, et « poulie » ramène tout ce qui s'y accroche.
 */
export function ChoixExercice({ dejaLa = [], connus = [], onChoisir, onFermer, groupeInitial, proche, fermer = 'Fermer' }: Props) {
  const [texte, setTexte] = useState('');
  const [groupe, setGroupe] = useState<string | null>(groupeInitial ?? null);

  const q = sansAccents(texte.trim());
  const filtre = Boolean(q) || Boolean(groupe);

  const correspond = useMemo(
    () => (e: FicheExercice) => {
      if (groupe && e.groupe !== groupe) return false;
      if (!q) return true;
      return contient(e.slug, q.split(' '));
    },
    [q, groupe],
  );

  // Le répertoire personnel n'a de sens qu'en vue d'ensemble : dès qu'on
  // cherche ou qu'on filtre, on veut le catalogue entier, sans doublon en tête.
  const repertoire = useMemo(() => {
    if (filtre) return [];
    return connus
      .filter((slug) => EXERCICES.some((e) => e.slug === slug))
      .map((slug) => fiche(slug));
  }, [connus, filtre]);

  const resultats = useMemo(() => {
    const deja = new Set(repertoire.map((e) => e.slug));
    const l = EXERCICES.filter((e) => e.materiel !== 'Sport' && !deja.has(e.slug) && correspond(e));
    if (q) l.sort((a, b) => pertinence(a, q) - pertinence(b, q));
    else if (proche) l.sort((a, b) => affinite(b, fiche(proche), connus.includes(b.slug)) - affinite(a, fiche(proche), connus.includes(a.slug)));
    return l.slice(0, PLAFOND);
  }, [correspond, repertoire, q, proche]);

  const ligne = (e: FicheExercice) => {
    const deja = dejaLa.includes(e.slug);
    return (
      <li key={e.slug}>
        <button type="button" class="choix__item pressable" onClick={() => onChoisir(e)}>
          <Illustration slug={e.slug} nom={e.nomFr} taille={40} />
          <span class="choix__nommage">
            <span class="choix__nom">{e.nomFr}</span>
            <span class="choix__sous">
              {[...new Set([e.muscle, e.materiel])].join(', ')}
            </span>
          </span>
          <span class="choix__marque" data-deja={deja}>
            <Icone nom={deja ? 'coche' : 'plus'} taille={18} />
          </span>
        </button>
      </li>
    );
  };

  return (
    <div class="choix">
      <header class="choix__entete">
        <div class="choix__barre">
          <span class="choix__loupe">
            <Icone nom="recherche" taille={18} />
          </span>
          <input
            class="choix__recherche"
            type="search"
            placeholder="Chercher un exercice"
            value={texte}
            onInput={(e) => setTexte((e.target as HTMLInputElement).value)}
            autoFocus
          />
          <button type="button" class="choix__fermer" onClick={onFermer}>
            {fermer}
          </button>
        </div>

        <BandeH class="choix__filtres">
          {GROUPES.map((g) => (
            <button
              key={g.id}
              type="button"
              class="filtre"
              data-actif={groupe === g.id}
              aria-pressed={groupe === g.id}
              onClick={() => setGroupe(groupe === g.id ? null : g.id)}
            >
              {g.nom}
            </button>
          ))}
        </BandeH>
      </header>

      <ul class="choix__liste">
        {repertoire.length > 0 && (
          <>
            <li class="choix__rubrique">
              <span class="etiquette">Tes exercices</span>
            </li>
            {repertoire.map(ligne)}
            <li class="choix__rubrique">
              <span class="etiquette">Tout le catalogue</span>
            </li>
          </>
        )}

        {resultats.map(ligne)}

        {repertoire.length === 0 && resultats.length === 0 && (
          <li class="choix__vide">
            <p class="vide__titre">Aucun exercice</p>
            <p class="vide__texte">{groupe ? 'Retire le filtre de muscle, ou essaie un autre mot.' : 'Essaie un mot plus court, ou choisis un muscle au-dessus.'}</p>
          </li>
        )}
      </ul>
    </div>
  );
}
