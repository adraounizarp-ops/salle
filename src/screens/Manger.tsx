import { useRef, useState } from 'preact/hooks';
import { aller, remplacer } from '../app/routeur';
import { aujourdhui, besoinsLe, maintenant, monCoucher } from '../data/etat';
import { enregistrerRepas, journalDu, majJournal, repas } from '../data/magasin';
import { ajouter, retirer } from '../data/manger';
import { formatNombre } from '../data/metriques';
import { doser, duJour, habituels, totaux, type Habituel } from '../data/nutrition';
import { dateLongue } from '../data/selection';
import { decaler, horloge, midi, minuteDuJour, type Repas } from '../data/suivi';
import { annoncer } from '../ui/Annonce';
import { BarreChargee } from '../ui/BarreChargee';
import { Ecran, Section } from '../ui/Ecran';
import { Feuille } from '../ui/Feuille';
import { Icone } from '../ui/Icone';
import '../ui/blocs.css';
import './manger.css';

export const kcalDe = (r: { portions: { kcal: number }[] }) => r.portions.reduce((t, x) => t + x.kcal, 0);
const court = (nom: string) => nom.split(/,| \(/)[0];
export const resumePortions = (p: { nom: string }[]) => p.map((x) => court(x.nom)).join(', ');

export function Manger({ jour }: { jour: string }) {
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [tous, setTous] = useState(false);
  const auj = aujourdhui.value;
  const b = besoinsLe(jour);
  const du = duJour(repas.value, jour);
  const t = totaux(du.flatMap((r) => r.portions));
  const tousHabituels = habituels(repas.value.filter((r) => r.jour !== jour), jour === auj ? maintenant.value : midi(jour), 12);
  // Déjà noté ce jour-là au même repas : le reproposer invite au doublon.
  const contenu = (nom: string) => new Set(du.filter((x) => x.nom === nom).flatMap((x) => x.portions.map((q) => q.nom)));
  const restants = tousHabituels.filter((x) => { const deja = contenu(x.nom); return !x.portions.every((q) => deja.has(q.nom)); });
  const h = tous ? restants : restants.slice(0, 4);
  const occupe = useRef(false);
  const reprendre = async (x: Habituel) => {
    if (occupe.current) return;
    occupe.current = true;
    const annuler = await ajouter(jour, x.nom, x.portions);
    annoncer(`${x.nom} ${x.nom === 'Collation' ? 'ajoutée' : 'ajouté'}, ${formatNombre(kcalDe(x))} kcal`, annuler);
    // La liste vient de bouger sous le doigt : on laisse le temps de voir.
    setTimeout(() => { occupe.current = false; }, 700);
  };
  const e = journalDu(jour);
  const cafes = e.cafes ?? [];
  const { dernierCafe } = monCoucher.value;
  const tardif = cafes.map(minuteDuJour).filter((m) => m > dernierCafe).at(-1);
  const titre = jour === auj ? 'Aujourd’hui' : jour === decaler(auj, -1) ? 'Hier' : dateLongue(new Date(midi(jour)));
  const vers = (id: string) => remplacer(id === auj ? '/manger' : `/manger/jour/${id}`);
  const r = du.find((x) => x.id === ouvert);
  /** Un jour passé sans rien : on ne sait pas ce qui a été mangé, donc on ne calcule pas d'écart. */
  const inconnu = du.length === 0 && jour !== auj;

  return (
    <Ecran
      titre={titre}
      action={
        <div class="jours">
          <button type="button" class="bouton-rond" onClick={() => vers(decaler(jour, -1))} aria-label="Jour d'avant"><Icone nom="chevron-gauche" taille={20} /></button>
          <button type="button" class="bouton-rond" disabled={jour >= auj} onClick={() => vers(decaler(jour, 1))} aria-label="Jour d'après"><Icone nom="chevron-droit" taille={20} /></button>
        </div>
      }
    >
      <div class="pile">
        <div class="bloc">
          {inconnu ? (
            <>
              <h2 class="bloc__titre">Rien de noté ce jour-là</h2>
              <p class="texte">Il ne compte pas dans tes moyennes. Tu peux encore ajouter un repas.</p>
            </>
          ) : b ? (
            <div class="grand grand--moyen">
              <span>{formatNombre(Math.abs(b.kcal - t.kcal))}</span>
              <span class="grand__unite">kcal {t.kcal > b.kcal ? 'au-dessus de ton besoin' : jour === auj ? 'à manger' : 'sous ton besoin'}</span>
            </div>
          ) : (
            <div class="grand grand--moyen">{formatNombre(t.kcal)}<span class="grand__unite">kcal mangées</span></div>
          )}
          {!inconnu && <div class="espace">
            <BarreChargee troncons={du.map((x) => ({ id: x.id, libelle: x.nom, tonnage: kcalDe(x) }))} reference={b?.kcal} unite="kcal" />
          </div>}
          {inconnu ? null : b ? (
            <>
              {t.kcal > 0 && <p class="texte espace">{formatNombre(t.kcal)} mangées, à {formatNombre(t.marge)} près, sur {formatNombre(b.kcal)}.</p>}
              <div class="macros">
                <Macro nom="Protéines" valeur={t.p} cible={b.p} />
                <Macro nom="Glucides" valeur={t.g} cible={b.g} />
                <Macro nom="Lipides" valeur={t.l} cible={b.l} />
              </div>
              {t.incomplet && <p class="gris">Un aliment n'a pas toutes ses valeurs : les macros sont un minimum.</p>}
              <details>
                <summary class="lien">D'où vient {formatNombre(b.kcal)} ?</summary>
                <p class="texte">{b.origine}, soit {formatNombre(b.depense)} kcal dépensées par jour.{b.ajustement === 0 ? 'Ton objectif : rester en forme, donc rien à ajouter.' : b.ajustement > 0 ? `Ton objectif : prendre du muscle, donc ${Math.round(b.ajustement * 100)} % de plus.` : `Ton objectif : perdre du gras, donc ${Math.round(-b.ajustement * 100)} % de moins.`}{b.sport && ` Soit ${formatNombre(b.kcal - b.sport.kcal)}, plus ${formatNombre(b.sport.kcal)} pour ton ${b.sport.noms}, à 20 % près.`} {b.sport || b.origine.startsWith('Repos') ? 'La dépense au repos est une formule : elle tombe à 10 % près chez la plupart des gens, pas chez tous.' : 'Tes sports y sont déjà. La montre peut se tromper de 20 % sur une dépense.'} Au bout de 3 semaines, fie-toi à la balance plus qu'à ce calcul.</p>
                {t.marge > 0 && <p class="texte">Marge : chaque aliment est juste à 10 % près (20 % s'il est tapé de tête). Les erreurs se compensent en partie, d'où ± {formatNombre(t.marge)}.</p>}
              </details>
            </>
          ) : (
            <>
              <p class="texte espace">Pour connaître ton besoin, il manque ta taille, ton poids ou ton année de naissance.</p>
              <button type="button" class="bouton bouton--fantome bouton--plein espace" onClick={() => aller('/profil')}>Compléter mon profil</button>
            </>
          )}
        </div>

        <button type="button" class="champ__saisie faux-champ" onClick={() => aller(`/manger/ajouter/${jour}`)}>
          <Icone nom="recherche" taille={18} /> Chercher un aliment
        </button>
        <button type="button" class="bouton bouton--fantome bouton--plein" onClick={() => aller(`/manger/scanner/${jour}`)}>
          <Icone nom="code-barres" taille={18} /> Scanner un code-barres
        </button>
      </div>

      {h.length > 0 && (
        <Section titre="Comme d'habitude">
          <ul class="bloc bloc--lignes">
            {h.map((x) => (
              <li key={x.cle}>
                <button type="button" class="ligne" onClick={() => void reprendre(x)}>
                  <span class="ligne__texte">
                    <span class="ligne__nom">{resumePortions(x.portions)}</span>
                    <span class="ligne__detail">{x.nom}, {formatNombre(kcalDe(x))} kcal</span>
                  </span>
                  <Icone nom="plus" taille={20} />
                </button>
              </li>
            ))}
            {!tous && restants.length > 4 && (
              <li><button type="button" class="ligne" onClick={() => setTous(true)}><span class="ligne__texte gris">{restants.length === 5 ? 'Voir le dernier' : `Voir les ${restants.length - 4} autres`}</span></button></li>
            )}
          </ul>
        </Section>
      )}

      <Section titre="Repas notés">
        {du.length === 0 ? (
          <p class="texte">{jour === auj ? 'Rien pour l’instant.' : 'Aucun repas.'} {h.length === 0 && 'Chaque repas noté te sera reproposé les jours suivants, en un geste.'}</p>
        ) : (
          <ul class="bloc bloc--lignes">
            {du.map((x) => (
              <li key={x.id}>
                <button type="button" class="ligne" onClick={() => setOuvert(x.id)}>
                  <span class="ligne__texte">
                    <span class="ligne__nom">{x.nom}</span>
                    <span class="ligne__detail">{resumePortions(x.portions)}</span>
                  </span>
                  <span class="ligne__valeur">{formatNombre(kcalDe(x))}<span class="gris">kcal</span></span>
                  <Icone nom="chevron-droit" taille={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section titre="Eau et café">
        <div class="bloc bloc--lignes">
          <Compteur nom="Eau" valeur={`${((e.eau ?? 0) / 100).toLocaleString('fr-FR')} L`} detail="Un verre, 25 cl" onMoins={e.eau ? () => void majJournal(jour, { eau: Math.max(0, (e.eau ?? 0) - 25) }) : undefined} onPlus={() => void majJournal(jour, { eau: Math.min(1000, (e.eau ?? 0) + 25) })} />
          <Compteur
            nom="Café"
            valeur={String(cafes.length)}
            detail={tardif !== undefined ? `À ${horloge(tardif)}, après ta limite de ${horloge(dernierCafe)}` : cafes.length && jour === auj ? `Dernier à ${horloge(minuteDuJour(cafes.at(-1)!))}, limite ${horloge(dernierCafe)}` : `Limite ${horloge(dernierCafe)} pour ton coucher`}
            onMoins={cafes.length ? () => void majJournal(jour, { cafes: cafes.slice(0, -1) }) : undefined}
            onPlus={() => void majJournal(jour, { cafes: [...cafes, jour === auj ? Date.now() : midi(jour) - 3 * 3_600_000].sort((a, z) => a - z).slice(0, 20) })}
          />
        </div>
      </Section>

      {r && <DetailRepas r={r} onFermer={() => setOuvert(null)} />}
    </Ecran>
  );
}

/** Le trait blanc est la cible. Dépasser se lit, sans être une faute ni une réussite. */
function Macro({ nom, valeur, cible }: { nom: string; valeur: number; cible: number }) {
  const echelle = Math.max(cible, valeur) * 1.1 || 1;
  return (
    <div class="macro">
      <span class="macro__nom">{nom}</span>
      <span class="macro__valeur donnee">{Math.round(valeur)}<span class="gris"> / {cible} g</span></span>
      <span class="macro__piste"><span style={{ width: `${(valeur / echelle) * 100}%` }} /><i style={{ left: `${(cible / echelle) * 100}%` }} /></span>
    </div>
  );
}

function Compteur({ nom, valeur, detail, onMoins, onPlus }: { nom: string; valeur: string; detail: string; onMoins?: () => void; onPlus: () => void }) {
  return (
    <div class="ligne">
      <span class="ligne__texte"><span class="ligne__nom">{nom}</span><span class="ligne__detail">{detail}</span></span>
      <button type="button" class="bouton-rond" disabled={!onMoins} onClick={onMoins} aria-label={`Enlever : ${nom}`}><Icone nom="moins" taille={18} /></button>
      <span class="compteur__valeur donnee">{valeur}</span>
      <button type="button" class="bouton-rond" onClick={onPlus} aria-label={`Ajouter : ${nom}`}><Icone nom="plus" taille={18} /></button>
    </div>
  );
}

function DetailRepas({ r, onFermer }: { r: Repas; onFermer: () => void }) {
  const [saisies, setSaisies] = useState<Record<number, string>>({});
  const grammes = r.portions.map((p, i) => saisies[i] ?? String(p.grammes));
  const lus = grammes.map((g) => Number(g.replace(',', '.')));
  const valide = lus.every((g, i) => r.portions[i].source === 'main' || (Number.isFinite(g) && g > 0 && g <= 5000));
  const apres = r.portions.map((p, i) => (valide && p.source !== 'main' && lus[i] !== p.grammes ? doser(p, lus[i]) : p));
  const change = apres.some((p, i) => p !== r.portions[i]);
  const t = totaux(apres);
  // Fermer la feuille garde ce qu'on vient de corriger, avec de quoi revenir en arrière.
  const garder = async () => { await enregistrerRepas({ ...r, portions: apres }); annoncer('Repas corrigé', () => void enregistrerRepas(r)); onFermer(); };
  const fermer = () => void (change ? garder() : onFermer());

  return (
    <Feuille
      titre={r.nom}
      sous={`${formatNombre(t.kcal)} kcal, ${Math.round(t.p)} g de protéines`}
      onFermer={fermer}
      pied={
        <>
          {change && <button type="button" class="bouton bouton--vert bouton--plein" onClick={() => void garder()}>Enregistrer</button>}
          <button type="button" class="bouton bouton--corail bouton--plein" onClick={async () => { const annuler = await retirer(r); annoncer(`${r.nom} ${r.nom === 'Collation' ? 'supprimée' : 'supprimé'}`, annuler); onFermer(); }}>Supprimer ce repas</button>
        </>
      }
    >
      <ul>
        {r.portions.map((p, i) => (
          <li key={i}>
            <div class="ligne">
              <span class="ligne__texte"><span class="ligne__nom">{p.nom}</span><span class="ligne__detail">{formatNombre(apres[i].kcal)} kcal</span></span>
              {p.source === 'main' ? null : (
                <label class="grammes"><input class="champ__saisie donnee" inputMode="decimal" value={grammes[i]} aria-label={`Grammes de ${p.nom}`} onInput={(e) => setSaisies({ ...saisies, [i]: (e.target as HTMLInputElement).value })} /> g</label>
              )}
              <button type="button" class="apres__retirer pressable" aria-label={`Retirer ${p.nom}`} onClick={async () => {
                // Les grammes déjà corrigés partent avec : on ne les retape pas.
                await retirer({ ...r, portions: apres }, i);
                setSaisies({});
                annoncer(`${court(p.nom)} retiré`, () => void enregistrerRepas(r));
                if (r.portions.length === 1) onFermer();
              }}><Icone nom="croix" taille={18} /></button>
            </div>
          </li>
        ))}
      </ul>
      {!valide && <p class="erreur" role="alert">Entre 1 et 5 000 grammes.</p>}
    </Feuille>
  );
}

