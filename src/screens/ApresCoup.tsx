import { useEffect, useState } from 'preact/hooks';
import { aujourdhui, modeleRegarde, proposition } from '../data/etat';
import { enregistrerSeance, ligneNeuve, modeles } from '../data/magasin';
import { douteuse, formatCharge, formatNombre, pasEffort, produitTonnage } from '../data/metriques';
import { fiche, type SeanceFaite } from '../data/modele';
import { exercicesConnus } from '../data/selection';
import { historique } from '../data/magasin';
import { decaler, midi } from '../data/suivi';
import { ChoixExercice } from '../ui/ChoixExercice';
import { Ecran } from '../ui/Ecran';
import { Icone } from '../ui/Icone';
import { Illustration } from '../ui/Illustration';
import '../ui/blocs.css';
import './seance-proposee.css';

interface Ligne { slug: string; series: string; reps: string; charge: string }

const nombre = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(',', '.')));
/** Le cardio se tape en minutes. */
const facteur = (slug: string) => (fiche(slug).type === 'distance_duree' ? 60 : 1);

interface Brouillon { modeleId: string | null; lignes: Ligne[]; jour: string; duree: string; quand: number }
const CLE = 'salle-brouillon-apres';

/** Ce qu'on avait commencé à taper, s'il date de moins d'un jour et tient encore debout. */
function brouillon(): Brouillon | null {
  try {
    const b = JSON.parse(localStorage.getItem(CLE) ?? 'null') as Brouillon | null;
    if (!b || Date.now() - b.quand > 86_400_000 || !Array.isArray(b.lignes)) return null;
    b.lignes.forEach((l) => fiche(l.slug));
    return b.modeleId === null || modeles.value.some((m) => m.id === b.modeleId) ? b : null;
  } catch { return null; }
}

/** Noter une séance déjà faite : tout est prérempli, on corrige ce qui diffère. */
export function ApresCoup({ onRetour, onFait }: { onRetour: () => void; onFait: (s: SeanceFaite) => void }) {
  const depuis = (id: string | null): Ligne[] => {
    const m = modeles.value.find((x) => x.id === id);
    const p = m && proposition('prevue', m);
    return (p?.lignes ?? []).map((l) => ({ slug: l.slug, series: String(l.series), reps: formatCharge(l.vise / facteur(l.slug)), charge: l.avant ?? l.charge ? formatCharge(l.avant ?? l.charge) : '' }));
  };

  const [repris] = useState(brouillon);
  const depart = modeleRegarde.value?.id ?? null;
  const [modeleId, setModeleId] = useState<string | null>(repris ? repris.modeleId : depart);
  const [lignes, setLignes] = useState<Ligne[]>(() => repris?.lignes ?? depuis(depart));
  const [jour, setJour] = useState(repris?.jour ?? aujourdhui.value);
  const [duree, setDuree] = useState(repris?.duree ?? '60');
  // Gardé dès la première correction : sortir ou recharger ne fait rien perdre.
  const change = modeleId !== depart || jour !== aujourdhui.value || duree !== '60' || JSON.stringify(lignes) !== JSON.stringify(depuis(modeleId));
  useEffect(() => {
    try { if (change) localStorage.setItem(CLE, JSON.stringify({ modeleId, lignes, jour, duree, quand: Date.now() })); else localStorage.removeItem(CLE); } catch { /* stockage plein : le brouillon ne survivra pas, rien d'autre */ }
  }, [change, modeleId, lignes, jour, duree]);
  const recommencer = () => { setModeleId(depart); setLignes(depuis(depart)); setJour(aujourdhui.value); setDuree('60'); setErreur(''); setFautif(null); };
  const [choix, setChoix] = useState(false);
  const [erreur, setErreur] = useState('');
  const [fautif, setFautif] = useState<{ i: number; cle: keyof Ligne } | null>(null);

  const maj = (i: number, modif: Partial<Ligne>) => { setErreur(''); setFautif(null); setLignes(lignes.map((l, j) => (j === i ? { ...l, ...modif } : l))); };

  const enregistrer = async () => {
    if (!lignes.length) return setErreur('Ajoute au moins un exercice.');
    for (const [i, l] of lignes.entries()) {
      const f = fiche(l.slug);
      const [s, r, c] = [nombre(l.series), nombre(l.reps) * facteur(l.slug), nombre(l.charge)];
      const non = (cle: keyof Ligne, texte: string) => { setFautif({ i, cle }); setErreur(`${f.nomFr} : ${texte}`); };
      if (!Number.isInteger(s) || s < 1 || s > 20) return non('series', 'entre 1 et 20 séries.');
      if (!Number.isInteger(r) || r < 1 || douteuse(f.type, r, 0)) return non('reps', pasEffort(f.type) > 1 ? 'vérifie la durée.' : 'vérifie les répétitions.');
      if (!produitTonnage(f.type)) continue;
      if (!Number.isFinite(c) && !f.leste) return non('charge', 'il manque la charge.');
      if (c === 0 && !f.leste) return non('charge', 'une charge de 0 kg fausserait la suite. Retire l’exercice, ou mets la vraie charge.');
      if (c < 0 || douteuse(f.type, r, c || 0)) return non('charge', 'vérifie la charge.');
    }
    const min = nombre(duree);
    if (!Number.isFinite(min) || min < 1 || min > 600) return setErreur('La durée doit être entre 1 et 600 minutes.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || jour > aujourdhui.value) return setErreur('La date ne peut pas être dans le futur.');

    // Aujourd'hui, c'est maintenant ; un autre jour, on ne connaît pas l'heure : 18 h.
    const date = jour === aujourdhui.value ? Date.now() : midi(jour) + 6 * 3_600_000;
    const s: SeanceFaite = {
      id: `s${Date.now()}`, modeleId, nom: modeles.value.find((m) => m.id === modeleId)?.nom ?? 'Séance libre', date, dureeSec: Math.round(min * 60),
      exercices: lignes.map((l) => ({ slug: l.slug, series: Array.from({ length: nombre(l.series) }, () => ({ reps: nombre(l.reps) * facteur(l.slug), charge: produitTonnage(fiche(l.slug).type) ? nombre(l.charge || '0') : 0, echauffement: false, faite: true })) })),
    };
    await enregistrerSeance(s);
    try { localStorage.removeItem(CLE); } catch { /* sans effet */ }
    onFait(s);
  };

  const total = lignes.reduce((t, l) => t + (produitTonnage(fiche(l.slug).type) ? (nombre(l.series) * nombre(l.reps) * nombre(l.charge || '0')) || 0 : 0), 0);

  return (
    <Ecran
      titre="Séance déjà faite"
      sous="Corrige ce qui a changé, puis enregistre."
      onRetour={onRetour}
      pied={
        <div class="pile">
          {erreur && <p class="erreur" role="alert">{erreur}</p>}
          <button type="button" class="bouton bouton--vert bouton--plein" onClick={() => void enregistrer()}>Enregistrer{total > 0 && `, ${formatNombre(total)} kg`}</button>
        </div>
      }
    >
      <div class="pile">
        <label class="champ">
          <span class="champ__nom">Quelle séance ?</span>
          <select class="champ__saisie" value={modeleId ?? ''} onChange={(e) => { const id = (e.target as HTMLSelectElement).value || null; setModeleId(id); setLignes(depuis(id)); setErreur(''); }}>
            {modeles.value.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
            <option value="">Séance libre</option>
          </select>
        </label>

        <div class="duo">
          <label class="champ">
            <span class="champ__nom">Quand ?</span>
            <input class="champ__saisie" type="date" value={jour} max={aujourdhui.value} min={decaler(aujourdhui.value, -730)} onInput={(e) => setJour((e.target as HTMLInputElement).value)} />
          </label>
          <label class="champ">
            <span class="champ__nom">Durée, en minutes</span>
            <input class="champ__saisie" inputMode="numeric" value={duree} onInput={(e) => setDuree((e.target as HTMLInputElement).value)} />
          </label>
        </div>

        <div class="bloc bloc--lignes">
          {lignes.map((l, i) => {
            const f = fiche(l.slug);
            const champ = (cle: 'series' | 'reps' | 'charge', nom: string) => (
              <label class="champ" data-fautif={fautif?.i === i && fautif.cle === cle ? 'true' : undefined}>
                <span class="champ__nom">{nom}</span>
                <input class="champ__saisie donnee" inputMode={cle === 'charge' ? 'decimal' : 'numeric'} value={l[cle]} onFocus={(e) => (e.target as HTMLInputElement).select()} onInput={(e) => maj(i, { [cle]: (e.target as HTMLInputElement).value })} />
              </label>
            );
            return (
              <div key={`${l.slug}-${i}`} class="apres__exo">
                <div class="apres__tete">
                  <Illustration slug={l.slug} nom={f.nomFr} taille={32} />
                  <span>{f.nomFr}</span>
                  <button type="button" class="apres__retirer pressable" onClick={() => setLignes(lignes.filter((_, j) => j !== i))} aria-label={`Retirer ${f.nomFr}`}>
                    <Icone nom="croix" taille={18} />
                  </button>
                </div>
                <div class={produitTonnage(f.type) ? 'trio' : 'duo'}>
                  {champ('series', 'Séries')}
                  {champ('reps', f.type === 'distance_duree' ? 'Minutes' : f.type === 'duree' ? 'Secondes' : 'Répétitions')}
                  {produitTonnage(f.type) && champ('charge', f.leste ? 'Lest, kg' : 'Charge, kg')}
                </div>
              </div>
            );
          })}
          {!lignes.length && <p class="texte apres__exo">Aucun exercice pour l'instant.</p>}
        </div>

        <button type="button" class="bouton bouton--fantome bouton--plein" onClick={() => setChoix(true)}>Ajouter un exercice</button>
        {change && <button type="button" class="lien" onClick={recommencer}>Repartir de zéro</button>}
      </div>

      {choix && (
        <ChoixExercice
          dejaLa={lignes.map((l) => l.slug)}
          connus={exercicesConnus(historique.value, modeles.value)}
          onChoisir={(f) => { setLignes([...lignes, { slug: f.slug, series: String(ligneNeuve(f.slug).series), reps: formatCharge(ligneNeuve(f.slug).reps[0] / facteur(f.slug)), charge: '' }]); setChoix(false); }}
          onFermer={() => setChoix(false)}
        />
      )}
    </Ecran>
  );
}
