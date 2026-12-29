import { HEURE, JOUR, cleJour, minuteDuJour, moyenne, type Jour, type Phase, type SegmentSommeil } from './suivi';

/**
 * Lecture du texte copié par le raccourci iPhone « Ma journée ».
 *
 * Une ligne par relevé, champs séparés par des points-virgules :
 *   vfc;52;2026-12-29T03:12:00+01:00
 *   sommeil;Profond;2026-12-29T00:12:00+01:00;2026-12-29T00:41:00+01:00
 *
 * L'ordre des champs après le premier n'a pas d'importance : une date se
 * reconnaît, un nombre aussi. Raccourcis change d'habillage selon la langue et
 * la version d'iOS (virgule décimale, unité collée, date en toutes lettres) :
 * tout ce qui est lisible est lu, le reste est compté et montré, jamais deviné.
 */

type Cle = 'vfc' | 'repos' | 'sommeil' | 'pouls' | 'pas' | 'actif' | 'basal' | 'vo2' | 'respiration' | 'poids';

const simplifier = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

const NOMS: Record<string, Cle> = {
  vfc: 'vfc', hrv: 'vfc', variabilitedelafrequencecardiaque: 'vfc', variabilitecardiaque: 'vfc',
  repos: 'repos', poulsrepos: 'repos', poulsaurepos: 'repos', fcrepos: 'repos', frequencecardiaqueaurepos: 'repos', restingheartrate: 'repos',
  sommeil: 'sommeil', analysedusommeil: 'sommeil', sleep: 'sommeil', sleepanalysis: 'sommeil',
  pouls: 'pouls', fc: 'pouls', frequencecardiaque: 'pouls', heartrate: 'pouls',
  pas: 'pas', steps: 'pas', stepcount: 'pas', nombredepas: 'pas',
  actif: 'actif', energieactive: 'actif', activeenergy: 'actif', caloriesactives: 'actif',
  basal: 'basal', energieaurepos: 'basal', restingenergy: 'basal', energiebasale: 'basal',
  vo2: 'vo2', vo2max: 'vo2', vomax: 'vo2',
  respiration: 'respiration', frequencerespiratoire: 'respiration', respiratoryrate: 'respiration',
  poids: 'poids', weight: 'poids', bodymass: 'poids',
};

/** Hors de ces bornes, ce n'est pas un corps : c'est une ligne abîmée. */
const BORNES: Record<Exclude<Cle, 'sommeil'>, [number, number]> = {
  vfc: [4, 300], repos: [28, 130], pouls: [28, 235], pas: [0, 100_000], actif: [0, 12_000], basal: [0, 6_000],
  vo2: [10, 95], respiration: [4, 60], poids: [25, 300],
};

const MOIS = ['janv', 'fevr', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];

export function lireDate(brut: string): number | null {
  const s = brut.replace(/[   ]/g, ' ').trim();

  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/);
  if (m) {
    // Avec un fuseau on le respecte ; sans fuseau, c'est l'heure du téléphone.
    if (m[7]) {
      const zone = m[7] === 'Z' ? 'Z' : m[7].slice(0, 3) + ':' + m[7].slice(-2);
      const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] ?? '00'}${zone}`);
      return Number.isNaN(t) ? null : t;
    }
    return composer(+m[1], +m[2], +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  }

  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\D+(\d{1,2})[:h ]+(\d{2})(?::(\d{2}))?)?$/);
  if (m) return composer(+m[3], +m[2], +m[1], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));

  m = simplifier(s).match(/^(?:[a-z]+\.? )?(\d{1,2})(?:er)? ([a-z]+)\.? (\d{4})(?:\D+(\d{1,2})[:h ]+(\d{2})(?::(\d{2}))?)?$/);
  if (m) {
    const mot = m[2];
    const mois = MOIS.findIndex((x) => mot.startsWith(x) || x.startsWith(mot));
    if (mois >= 0) return composer(+m[3], mois + 1, +m[1], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  }
  return null;
}

function composer(a: number, mo: number, j: number, h: number, mi: number, s: number): number | null {
  const d = new Date(a, mo - 1, j, h, mi, s);
  // Le 31 février devient le 3 mars sans prévenir : on le refuse.
  if (d.getMonth() !== mo - 1 || d.getDate() !== j || h > 23 || mi > 59) return null;
  return d.getTime();
}

/** « 52,3 ms », « 1 234 », « 58 battements/min » → le nombre du début. */
export function lireNombre(brut: string): number | null {
  const m = brut.replace(/(\d)[   ](?=\d{3}(\D|$))/g, '$1').trim().match(/^(-?\d+(?:[.,]\d+)?)(?:\D|$)/);
  return m ? Number(m[1].replace(',', '.')) : null;
}

export function lirePhase(brut: string): Phase | 'lit' | null {
  const s = simplifier(brut);
  if (/prof|deep/.test(s)) return 'profond';
  if (/parad|\brem\b/.test(s)) return 'paradoxal';
  if (/eveil|awake|reveil/.test(s)) return 'eveil';
  if (/leger|core|essentiel|principal|central|lent/.test(s)) return 'leger';
  if (/\blit\b|bed/.test(s)) return 'lit';
  if (/dormi|asleep|sommeil|unspecified/.test(s)) return 'sommeil';
  return null;
}

export interface Reception {
  jours: Jour[];
  poids: { date: number; valeur: number }[];
  lues: number;
  /** Les lignes qu'on n'a pas su lire, avec la raison. */
  ignorees: { ligne: string; raison: string }[];
  /** Les nuits notées à la main que la montre vient de remplacer. */
  remplacees?: { id: string; avant: number }[];
}

/** À partir de 18 h, le sommeil appartient à la nuit qui finit le lendemain. */
const cleNuit = (t: number) => cleJour(t + 6 * HEURE);

export function lireMaJournee(texte: string, maintenant = Date.now()): Reception {
  const ignorees: Reception['ignorees'] = [];
  const poids: Reception['poids'] = [];
  const nuits = new Map<string, SegmentSommeil[]>();
  const valeurs = new Map<string, Map<Cle, { t: number; v: number }[]>>();
  let lues = 0;

  const ranger = (jour: string, cle: Cle, t: number, v: number) => {
    let j = valeurs.get(jour);
    if (!j) valeurs.set(jour, (j = new Map()));
    let l = j.get(cle);
    if (!l) j.set(cle, (l = []));
    // Un même relevé copié deux fois dans le texte ne compte qu'une fois.
    if (!l.some((x) => x.t === t && x.v === v)) l.push({ t, v });
  };

  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.trim();
    if (!ligne || /^(salle|#)/i.test(ligne)) continue;
    const refuser = (raison: string) => ignorees.push({ ligne: ligne.slice(0, 80), raison });

    const champs = ligne.split(/[;|\t]/).map((c) => c.trim());
    const cle = NOMS[simplifier(champs[0]).replace(/[^a-z0-9]/g, '')];
    if (!cle) { refuser('type inconnu'); continue; }

    const dates: number[] = [];
    let nombre: number | null = null;
    let phase: ReturnType<typeof lirePhase> = null;
    for (const c of champs.slice(1)) {
      if (!c) continue;
      const d = lireDate(c);
      if (d !== null) { dates.push(d); continue; }
      const n = lireNombre(c);
      if (n !== null && nombre === null) { nombre = n; continue; }
      phase ??= lirePhase(c);
    }

    if (dates.length === 0) { refuser('date illisible'); continue; }
    const debut = Math.min(...dates);
    const fin = Math.max(...dates);
    if (fin > maintenant + JOUR || debut < maintenant - 800 * JOUR) { refuser('date hors limites'); continue; }

    if (cle === 'sommeil') {
      if (phase === 'lit') continue; // être au lit n'est pas dormir
      if (!phase) { refuser('phase de sommeil inconnue'); continue; }
      if (dates.length < 2 || fin <= debut || fin - debut > 16 * HEURE) { refuser('durée illisible'); continue; }
      if (dates[1] < dates[0]) { refuser('la fin est avant le début'); continue; }
      const k = cleNuit(debut);
      (nuits.get(k) ?? nuits.set(k, []).get(k)!).push({ debut, fin, phase });
      lues++;
      continue;
    }

    const [min, max] = BORNES[cle];
    if (nombre === null) { refuser('valeur illisible'); continue; }
    if (nombre < min || nombre > max) { refuser('valeur impossible'); continue; }
    lues++;
    if (cle === 'poids') poids.push({ date: debut, valeur: nombre });
    else ranger(cleJour(debut), cle, debut, nombre);
  }

  // Les relevés de VFC du soir appartiennent à la nuit qui commence.
  for (const [jour, par] of [...valeurs]) {
    const demain = cleJour(new Date(jour + 'T12:00').getTime() + JOUR);
    const segs = nuits.get(demain);
    const l = par.get('vfc');
    if (!segs || !l) continue;
    const debutNuit = Math.min(...segs.map((s) => s.debut));
    par.set('vfc', l.filter((x) => { if (x.t < debutNuit) return true; ranger(demain, 'vfc', x.t, x.v); return false; }));
  }

  const jours: Jour[] = [];
  for (const id of [...new Set([...nuits.keys(), ...valeurs.keys()])].sort()) {
    const j: Jour = { id, recuLe: maintenant };
    const par = valeurs.get(id);

    const segments = nettoyer(nuits.get(id) ?? []);
    if (segments.length) {
      j.segments = segments;
      j.sommeil = dormi(segments);
    }

    const vfc = par?.get('vfc');
    if (vfc?.length) {
      const nuit = segments.length ? vfc.filter((x) => x.t >= segments[0].debut && x.t <= segments[segments.length - 1].fin) : [];
      const matin = vfc.filter((x) => minuteDuJour(x.t) < 720);
      const retenus = nuit.length ? nuit : matin.length ? matin : vfc;
      j.vfc = Math.round(Math.exp(moyenne(retenus.map((x) => Math.log(x.v)))) * 10) / 10;
      j.vfcN = retenus.length;
    }

    const repos = par?.get('repos');
    if (repos?.length) j.poulsRepos = Math.round(moyenne(repos.map((x) => x.v)));

    const pouls = par?.get('pouls');
    if (pouls?.length) j.pouls = parTranches(pouls);

    for (const c of ['pas', 'actif', 'basal'] as const) {
      const l = par?.get(c);
      if (l?.length) j[c] = Math.round(l.reduce((a, x) => a + x.v, 0));
    }
    const vo2 = par?.get('vo2');
    if (vo2?.length) j.vo2 = Math.round(vo2[vo2.length - 1].v * 10) / 10;
    const resp = par?.get('respiration');
    if (resp?.length) j.respiration = Math.round(moyenne(resp.map((x) => x.v)) * 10) / 10;

    if (Object.keys(j).length > 2) jours.push(j);
  }

  return { jours, poids, lues, ignorees };
}

/**
 * Range une nuit : tri, puis recouvrements coupés. Quand la montre et une autre
 * appli décrivent la même heure, les phases précises l'emportent sur « endormi ».
 */
export function nettoyer(segments: readonly SegmentSommeil[]): SegmentSommeil[] {
  const precis = segments.filter((s) => s.phase !== 'sommeil');
  const flous = segments.filter((s) => s.phase === 'sommeil' && !precis.some((p) => p.debut < s.fin && p.fin > s.debut));
  const propres: SegmentSommeil[] = [];
  for (const s of [...precis, ...flous].sort((a, b) => a.debut - b.debut || b.fin - a.fin)) {
    const fin = propres[propres.length - 1]?.fin ?? -Infinity;
    const debut = Math.max(s.debut, fin);
    if (s.fin > debut) propres.push({ ...s, debut });
  }
  return propres;
}

export const dormi = (segments: readonly SegmentSommeil[]): number =>
  Math.round(segments.reduce((t, s) => (s.phase === 'eveil' ? t : t + s.fin - s.debut), 0) / 60_000);

function parTranches(l: { t: number; v: number }[]): [number, number][] {
  const par = new Map<number, number[]>();
  for (const { t, v } of l) {
    const m = Math.floor(minuteDuJour(t) / 5) * 5;
    (par.get(m) ?? par.set(m, []).get(m)!).push(v);
  }
  return [...par].map(([m, v]) => [m, Math.round(moyenne(v))] as [number, number]).sort((a, b) => a[0] - b[0]);
}

/**
 * Fusionne un envoi avec ce qu'on avait déjà. Recevoir deux fois le même texte
 * ne change rien ; recevoir une journée plus complète la complète. Les totaux
 * ne redescendent jamais : un envoi partiel ne peut pas effacer des pas.
 */
export function fusionner(ancien: Jour | undefined, neuf: Jour): Jour {
  if (!ancien) return neuf;
  const j: Jour = { ...ancien, ...neuf };
  for (const c of ['pas', 'actif', 'basal'] as const) {
    if (ancien[c] !== undefined || neuf[c] !== undefined) j[c] = Math.max(ancien[c] ?? 0, neuf[c] ?? 0);
  }
  if (ancien.pouls && neuf.pouls) j.pouls = [...new Map([...ancien.pouls, ...neuf.pouls])].sort((a, b) => a[0] - b[0]);
  if (ancien.corrigee) {
    // Corrigée à la main après la montre : renvoyer la même nuit ne remet pas l'erreur.
    j.sommeil = ancien.sommeil;
    j.aLaMain = true;
    delete j.segments;
    if (neuf.segments && neuf.sommeil !== undefined) j.mesure = { sommeil: neuf.sommeil, segments: neuf.segments };
  } else if (neuf.segments) {
    if (ancien.segments) {
      j.segments = nettoyer([...ancien.segments, ...neuf.segments]);
      j.sommeil = dormi(j.segments);
    }
    delete j.aLaMain;
  }
  if (ancien.vfc !== undefined && neuf.vfc !== undefined && (ancien.vfcN ?? 1) > (neuf.vfcN ?? 1)) {
    j.vfc = ancien.vfc;
    j.vfcN = ancien.vfcN;
  }
  return j;
}
