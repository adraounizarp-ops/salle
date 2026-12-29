import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { remplacer, retour } from '../app/routeur';
import { lecteur } from '../data/codebarres';
import { aujourdhui, maintenant } from '../data/etat';
import { repas } from '../data/magasin';
import { MOMENTS, ajouter, momentDe, tableAliments } from '../data/manger';
import { formatNombre } from '../data/metriques';
import { chercher, codeValide, doser, lireProduit, pieces, portionCiqual, proteinesPossibles, ressemble, surLePot, type Aliment } from '../data/nutrition';
import type { Portion } from '../data/suivi';
import { annoncer } from '../ui/Annonce';
import { Ecran } from '../ui/Ecran';
import { Feuille } from '../ui/Feuille';
import { Icone } from '../ui/Icone';
import '../ui/blocs.css';
import './manger.css';
import { kcalDe } from './Manger';

/** Quand on n'a pas choisi : le moment de la journée, ou le déjeuner pour un jour passé. */
const momentParDefaut = (jour: string) => (jour === aujourdhui.value ? momentDe(maintenant.value) : 'Déjeuner');

export function AjouterAliment({ jour }: { jour: string }) {
  const [texte, setTexte] = useState('');
  const [table, setTable] = useState<Aliment[] | null>(null);
  const [panne, setPanne] = useState(false);
  const [choix, setChoix] = useState<Portion | null>(null);
  const [moment, setMoment] = useState(() => momentParDefaut(jour));
  const champ = useRef<HTMLInputElement>(null);

  const charger = () => { setPanne(false); tableAliments().then(setTable).catch(() => setPanne(true)); };
  useEffect(() => { charger(); champ.current?.focus(); }, []);

  const trouves = useMemo(() => (table ? chercher(table, texte) : []), [table, texte]);
  // Sans recherche, les derniers aliments mangés : on mange souvent la même chose.
  const recents = useMemo(() => {
    const vus = new Map<string, Portion>();
    for (const r of [...repas.value].reverse()) for (const p of r.portions) if (!vus.has(p.nom)) vus.set(p.nom, p);
    return [...vus.values()];
  }, [repas.value]);
  const enCours = repas.value.find((r) => r.jour === jour && r.nom === moment);
  const cherche = texte.trim().length >= 2;
  // Ce que tu as déjà mangé passe devant la table, avec ta quantité.
  const connus = cherche ? recents.filter((p) => ressemble(p.nom, texte)).slice(0, 4) : recents.slice(0, 12);
  const nomsConnus = new Set(connus.map((p) => p.nom));

  return (
    <Ecran
      titre="Ajouter"
      onRetour={retour}
      pied={enCours && !choix ? <button type="button" class="bouton bouton--vert bouton--plein" onClick={retour}>Terminer, {moment.toLowerCase()} à {formatNombre(kcalDe(enCours))} kcal</button> : undefined}
    >
      <div class="recherche">
        <input ref={champ} class="champ__saisie" type="search" enterKeyHint="search" placeholder="Riz, poulet, yaourt…" aria-label="Chercher un aliment" value={texte} onInput={(e) => setTexte((e.target as HTMLInputElement).value)} />
      </div>

      {panne && <p class="erreur" role="alert">La liste des aliments ne s'est pas chargée. <button type="button" class="lien" onClick={charger}>Réessayer</button></p>}

      <ul class="bloc bloc--lignes">
        {connus.map((p) => (
              <li key={p.nom}>
                <button type="button" class="ligne" onClick={() => setChoix(p)}>
                  <span class="ligne__texte"><span class="ligne__nom">{p.nom}</span><span class="ligne__detail">La dernière fois, {p.source === 'main' ? 'noté à la main' : `${p.grammes} g`}</span></span>
                  <span class="ligne__valeur">{formatNombre(p.kcal)}<span class="gris">kcal</span></span>
                </button>
              </li>
            ))}
        {cherche && trouves.filter((a) => !nomsConnus.has(a[1])).map((a) => (
              <li key={a[0]}>
                <button type="button" class="ligne" onClick={() => setChoix(portionCiqual(a, 100))}>
                  <span class="ligne__texte"><span class="ligne__nom">{a[1]}</span></span>
                  <span class="ligne__valeur">{Math.round(a[2])}<span class="gris">kcal / 100 g</span></span>
                </button>
              </li>
            ))}
        {cherche && surLePot(texte) && connus.length === 0 && <li><p class="ligne texte">Sa recette change selon la marque, la table n'en donne pas. Scanne ton pot une fois : l'appli te le reproposera.</p></li>}
        {cherche && table && !surLePot(texte) && trouves.length + connus.length === 0 && <li><p class="ligne texte">Rien pour « {texte.trim()} ». Essaie un mot plus simple, ou saisis-le à la main.</p></li>}
        {cherche && !table && !panne && <li><p class="ligne texte">Chargement des aliments…</p></li>}
        <li><button type="button" class="ligne" onClick={() => remplacer(`/manger/scanner/${jour}`)}><Icone nom="code-barres" taille={20} /><span class="ligne__texte"><span class="ligne__nom">Scanner un code-barres</span></span></button></li>
        <li><button type="button" class="ligne" onClick={() => setChoix({ nom: texte.trim(), grammes: 0, kcal: 0, source: 'main' })}><Icone nom="crayon" taille={20} /><span class="ligne__texte"><span class="ligne__nom">Saisir les calories à la main</span></span></button></li>
      </ul>
      <p class="gris espace">Valeurs : table Ciqual 2025 de l'Anses. Justes à 10 % près.</p>

      {choix && <Doser portion={choix} jour={jour} moment={moment} onMoment={setMoment} onFermer={() => setChoix(null)} onAjoute={() => { setChoix(null); setTexte(''); }} />}
    </Ecran>
  );
}

const nombre = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));

function Doser({ portion, jour, moment, par, onMoment, onFermer, onAjoute }: { portion: Portion; jour: string; moment: string; par?: number | null; onMoment: (m: string) => void; onFermer: () => void; onAjoute: () => void }) {
  const main = portion.source === 'main';
  const [nom, setNom] = useState(portion.nom);
  // Un plat déjà noté à la main revient avec ses chiffres.
  const [kcal, setKcal] = useState(main && portion.kcal ? String(portion.kcal) : '');
  const [prot, setProt] = useState(main && portion.p !== undefined ? String(portion.p).replace('.', ',') : '');
  // Beurre, huile, pâte à tartiner, noix : on en mange 10 ou 20 g, pas 250.
  const dense = !main && portion.grammes > 0 && portion.kcal / portion.grammes > 4.5;
  const [g, setG] = useState(String(par ?? (dense ? 20 : portion.grammes)));
  const n = nombre(g), k = nombre(kcal), pr = nombre(prot);
  const tropDeProteines = main && k > 0 && pr > 0 && !proteinesPossibles(k, pr);
  const p: Portion | null = main
    ? nom.trim() && k > 0 && k <= 5000 && (prot.trim() === '' || (pr >= 0 && !tropDeProteines)) ? { nom: nom.trim(), grammes: 0, kcal: Math.round(k), ...(prot.trim() ? { p: pr } : {}), source: 'main' } : null
    : n > 0 && n <= 5000 ? doser(portion, n) : null;
  const touche = main ? kcal !== '' || prot !== '' : true;
  const alaPiece = main ? [] : pieces(portion.nom);
  const doses: { g: number; nom: string }[] = [
    ...alaPiece.map((x) => ({ g: x.g, nom: `${x.nom}, ${x.g} g` })), ...(par ? [{ g: par, nom: `1 portion, ${par} g` }] : []),
    ...(alaPiece.length ? [] : dense ? [10, 20, 30, 50, 100] : [50, 100, 150, 200, 250]).filter((x) => x !== par).map((x) => ({ g: x, nom: `${x} g` })),
  ];

  return (
    <Feuille
      titre={main ? 'À la main' : portion.nom}
      onFermer={onFermer}
      pied={<button type="button" class="bouton bouton--vert bouton--plein" disabled={!p} onClick={async () => { const annuler = await ajouter(jour, moment, [p!]); annoncer(moment === 'Collation' ? 'Ajouté à la collation' : `Ajouté au ${moment.toLowerCase()}`, annuler); onAjoute(); }}>Ajouter{p ? `, ${formatNombre(p.kcal)} kcal` : ''}</button>}
    >
      <div class="pile">
        {main ? (
          <>
            <label class="champ"><span class="champ__nom">Quoi ?</span><input class="champ__saisie" value={nom} maxLength={80} onInput={(e) => setNom((e.target as HTMLInputElement).value)} /></label>
            <div class="deux">
              <label class="champ"><span class="champ__nom">Calories, kcal</span><input class="champ__saisie donnee" inputMode="numeric" value={kcal} onInput={(e) => setKcal((e.target as HTMLInputElement).value)} /></label>
              <label class="champ"><span class="champ__nom">Protéines, g</span><input class="champ__saisie donnee" inputMode="decimal" placeholder="si tu sais" value={prot} onInput={(e) => setProt((e.target as HTMLInputElement).value)} /></label>
            </div>
          </>
        ) : (
          <>
            <label class="champ"><span class="champ__nom">Quantité, en grammes</span><input class="champ__saisie donnee" inputMode="decimal" value={g} onFocus={(e) => (e.target as HTMLInputElement).select()} onInput={(e) => setG((e.target as HTMLInputElement).value)} /></label>
            <div class="doses">
              {doses.map((d) => <button key={d.g} type="button" class="filtre" data-actif={n === d.g} aria-pressed={n === d.g} onClick={() => setG(String(d.g))}>{d.nom}</button>)}
            </div>
            {p && (
              <div class="apercu donnee">
                <span><strong>{formatNombre(p.kcal)}</strong>kcal</span>
                <span><strong>{p.p === undefined ? '?' : Math.round(p.p)}</strong>protéines</span>
                <span><strong>{p.g === undefined ? '?' : Math.round(p.g)}</strong>glucides</span>
                <span><strong>{p.l === undefined ? '?' : Math.round(p.l)}</strong>lipides</span>
              </div>
            )}
          </>
        )}
        {!p && touche && <p class="erreur" role="alert">{tropDeProteines ? `${formatNombre(Math.round(pr))} g de protéines font déjà ${formatNombre(Math.round(pr * 4))} kcal : un des deux chiffres est faux.` : main ? 'Un nom, et entre 1 et 5 000 kcal.' : 'Entre 1 et 5 000 grammes.'}</p>}
        <div class="champ">
          <span class="champ__nom">Pour quel repas ?</span>
          <div class="doses">
            {MOMENTS.map((m) => <button key={m} type="button" class="filtre" data-actif={m === moment} aria-pressed={m === moment} onClick={() => onMoment(m)}>{m}</button>)}
          </div>
        </div>
      </div>
    </Feuille>
  );
}

/** La caméra, avec deux secours : une photo du code, ou les chiffres tapés. */
export function ScannerAliment({ jour }: { jour: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [cherche, setCherche] = useState(false);
  const [sansCamera, setSansCamera] = useState(false);
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState('');
  const [produit, setProduit] = useState<{ portion: Portion; parPortion: number | null } | null>(null);
  const [moment, setMoment] = useState(() => momentParDefaut(jour));
  const occupe = useRef(false);
  /** Le dernier code envoyé : la caméra ne redemande pas ce qu'elle a déjà sous les yeux. */
  const vu = useRef('');

  const chercherCode = async (c: string) => {
    if (occupe.current) return;
    occupe.current = true;
    vu.current = c;
    setCode(c);
    setErreur('');
    setCherche(true);
    try {
      // La feuille du produit reste ouverte : la lecture reprend quand on la ferme.
      setProduit(await lireProduit(c));
    } catch (e) {
      setErreur((e as Error).message);
      setTimeout(() => { occupe.current = false; }, 2500);
    }
    setCherche(false);
  };

  useEffect(() => {
    let flux: MediaStream | null = null;
    let vivant = true;
    let t = 0;
    (async () => {
      try {
        flux = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
        if (!vivant || !video.current) return flux.getTracks().forEach((x) => x.stop());
        video.current.srcObject = flux;
        await video.current.play();
        const lire = await lecteur();
        const toile = document.createElement('canvas');
        const boucle = async () => {
          const v = video.current;
          if (!vivant || !v) return;
          if (v.videoWidth && !occupe.current) {
            toile.width = v.videoWidth;
            toile.height = Math.round(v.videoHeight * 0.5);
            const c = toile.getContext('2d', { willReadFrequently: true })!;
            c.drawImage(v, 0, v.videoHeight * 0.25, v.videoWidth, v.videoHeight * 0.5, 0, 0, toile.width, toile.height);
            const lu = await lire(c.getImageData(0, 0, toile.width, toile.height)).catch(() => null);
            if (lu && lu !== vu.current && codeValide(lu)) void chercherCode(lu);
          }
          t = window.setTimeout(boucle, 220);
        };
        void boucle();
      } catch {
        if (vivant) setSansCamera(true);
      }
    })();
    return () => { vivant = false; clearTimeout(t); flux?.getTracks().forEach((x) => x.stop()); };
  }, []);

  const photo = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = '';
    if (!f) return;
    setErreur('');
    try {
      const lu = await (await lecteur())(f);
      if (lu && codeValide(lu)) void chercherCode(lu);
      else setErreur('Aucun code lisible sur la photo. Rapproche-toi, ou tape les chiffres.');
    } catch { setErreur('Le lecteur ne s’est pas chargé. Tape les chiffres du code.'); }
  };

  return (
    <Ecran titre="Code-barres" onRetour={retour}>
      <div class="pile">
        {!sansCamera && <div class="camera"><video ref={video} playsInline muted /><span class="camera__visee" /></div>}
        <p class="texte" role="status">{cherche ? `Je cherche le produit ${code}…` : sansCamera ? 'La caméra n’est pas disponible. Prends une photo du code, ou tape ses chiffres.' : 'Place le code dans le cadre.'}</p>
        {erreur && (
          <div class="bloc">
            <p>{erreur}</p>
            <button type="button" class="lien" onClick={() => remplacer(`/manger/ajouter/${jour}`)}>Chercher par nom</button>
          </div>
        )}
        <label class="bouton bouton--fantome bouton--plein">
          <Icone nom="appareil" taille={18} /> Prendre une photo du code
          <input class="cache" type="file" accept="image/*" capture="environment" onChange={photo} />
        </label>
        <form class="pile" onSubmit={(e) => { e.preventDefault(); const c = code.replace(/\s/g, ''); if (codeValide(c)) { occupe.current = false; void chercherCode(c); } else setErreur('Ces chiffres ne forment pas un code valide. Il y en a 8, 12 ou 13, sous les barres.'); }}>
          <label class="champ"><span class="champ__nom">Ou tape les chiffres</span><input class="champ__saisie donnee" inputMode="numeric" autoComplete="off" value={code} onInput={(e) => setCode((e.target as HTMLInputElement).value)} /></label>
          <button type="submit" class="bouton bouton--fantome bouton--plein" disabled={!code.trim() || cherche}>Chercher ce code</button>
        </form>
        <p class="gris">Seul le numéro du code part sur internet, vers Open Food Facts. Ses fiches sont remplies par des bénévoles : compare avec l'étiquette.</p>
      </div>
      {produit && <Doser portion={produit.portion} par={produit.parPortion} jour={jour} moment={moment} onMoment={setMoment} onFermer={() => { setProduit(null); vu.current = ''; setTimeout(() => { occupe.current = false; }, 2500); }} onAjoute={() => { setProduit(null); retour(); }} />}
    </Ecran>
  );
}

