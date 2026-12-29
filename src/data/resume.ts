import { bilan, bloque, passages, sansProgres, type Contexte } from './coach';
import { aujourdhui, besoinsLe, dernierPoids, laForme, maDette, maintenant, mesBesoins, monCoucher, profilActif, serieDeForme } from './etat';
import { habitudes, historique, journal, jours, modeles, repas } from './magasin';
import { decrireSerie, formatCharge, formatNombre, nomRessenti, pluriel } from './metriques';
import { fiche } from './modele';
import { duJour, totaux } from './nutrition';
import { dateLongue, estSport, seriesSeance, tonnageSeance } from './selection';
import { decaler, heures, horloge, moyenne } from './suivi';

/** Une journée compte pour les moyennes de repas si elle a l'air complète. */
export function repasRecents(nombre = 7): { jours: number; kcal: number; p: number; besoin?: number } | null {
  const v = Array.from({ length: nombre }, (_, i) => decaler(aujourdhui.value, -i - 1))
    .map((id) => ({ id, l: duJour(repas.value, id) }))
    .map(({ id, l }) => ({ id, noms: l.map((r) => r.nom), ...totaux(l.flatMap((r) => r.portions)) }))
    // Complète : le déjeuner et le dîner y sont, ou presque tout le besoin y est.
    .filter((t) => t.kcal >= 800 && ((t.noms.includes('Déjeuner') && t.noms.includes('Dîner')) || t.kcal >= 0.8 * (besoinsLe(t.id)?.kcal ?? Infinity)));
  if (!v.length) return null;
  // Chaque jour face à sa propre cible : elle bouge avec le poids, le sport et la montre.
  const cibles = v.map((t) => besoinsLe(t.id)?.kcal).filter((k) => k !== undefined);
  return { jours: v.length, kcal: Math.round(moyenne(v.map((t) => t.kcal))), p: Math.round(moyenne(v.map((t) => t.p))), ...(cibles.length === v.length ? { besoin: Math.round(moyenne(cibles)) } : {}) };
}

export const exercicesBloques = () => {
  const actifs = new Set(modeles.value.flatMap((m) => m.lignes.map((l) => l.slug)));
  return [...actifs]
    .filter((s) => bloque(historique.value, s))
    .sort((a, b) => sansProgres(historique.value, b) - sansProgres(historique.value, a));
};

/** Sous 60 % du besoin, il manque plus sûrement des repas dans le carnet que dans l'assiette. */
export const notesPartielles = (r: { kcal: number; besoin?: number }) => r.besoin !== undefined && r.kcal < r.besoin * 0.6;

/** Le bilan affiché, avec le sommeil et les repas : le même dans Coach et dans le résumé pour Claude. */
export function monBilan() {
  const r = repasRecents();
  const d = maDette.value;
  const contexte: Contexte = {
    ...(r?.besoin && r.jours >= 3 && !notesPartielles(r) ? { repas: { ecart: r.kcal - r.besoin, besoin: r.besoin, jours: r.jours } } : {}),
    ...(d.nuits >= 3 ? { sommeil: { manque: d.minutes, nuits: d.nuits, coucher: horloge(monCoucher.value.coucher) } } : {}),
  };
  return bilan(historique.value, modeles.value, profilActif.value.joursParSemaine, maintenant.value, contexte);
}

const OBJECTIFS = { muscle: 'prendre du muscle', perte: 'perdre du gras', forme: 'rester en forme' };

/** Le texte à relire avant de l'envoyer à Claude. Rien d'autre ne part. */
export function resume(question: string): string {
  const p = profilActif.value;
  const debut = decaler(aujourdhui.value, -13);
  const f = laForme.value;
  const nuits = jours.value.filter((j) => j.id >= debut && j.sommeil !== undefined);
  const seances = historique.value.filter((s) => maintenant.value - s.date < 14 * 86_400_000);
  const b = mesBesoins.value;
  const r = repasRecents();
  const d = maDette.value;
  const l: string[] = [];

  l.push(`Mon objectif : ${OBJECTIFS[p.objectif]}, ${p.joursParSemaine} ${pluriel(p.joursParSemaine, 'séance')} par semaine.${dernierPoids.value ? ` Poids : ${formatCharge(dernierPoids.value)} kg.` : ''}`, '');
  if (f) {
    l.push(`FORME : ${f.score}/100 à ${f.marge} près`);
    for (const x of f.parts) l.push(`- ${x.nom} ${Math.round(x.points)}/${x.sur} : ${x.detail}`);
    const s = serieDeForme.value.map((x) => x.score).filter((x): x is number => x !== null);
    if (s.length > 1) l.push(`- Les ${s.length} derniers jours, aujourd'hui compris : ${s.join(', ')}`);
    l.push('');
  }
  if (nuits.length) l.push(`SOMMEIL : moyenne ${heures(moyenne(nuits.map((n) => n.sommeil!)))} sur ${nuits.length} ${pluriel(nuits.length, 'nuit')}, besoin ${heures(p.besoinSommeil)}, retard de ${heures(d.minutes)} sur ${d.nuits} ${pluriel(d.nuits, 'nuit')}`, '');
  l.push(seances.length ? `SÉANCES DES 14 DERNIERS JOURS` : 'Aucune séance depuis 14 jours.');
  for (const s of seances) {
    if (estSport(s)) {
      l.push(`- ${dateLongue(new Date(s.date))}, ${s.nom} : ${Math.round(s.dureeSec / 60)} min`);
      continue;
    }
    l.push(`- ${dateLongue(new Date(s.date))}, ${s.nom}${s.version ? ` (${s.version === 'legere' ? 'légère' : 'courte'})` : ''} : ${seriesSeance(s)} ${pluriel(seriesSeance(s), 'série')}, ${formatNombre(tonnageSeance(s))} kg`);
    for (const e of s.exercices) l.push(`  ${fiche(e.slug).nomFr} : ${e.series.filter((x) => !x.echauffement).map((x) => decrireSerie(x, fiche(e.slug).type) + (x.rpe === undefined || nomRessenti(x.rpe) === 'Juste' ? '' : ` ${nomRessenti(x.rpe).toLowerCase()}`)).join(', ')}`);
    if (s.note) l.push(`  Note : ${s.note}`);
  }
  const bl = exercicesBloques();
  if (bl.length) l.push('', `BLOQUÉS : ${bl.map((s) => `${fiche(s).nomFr} (${sansProgres(historique.value, s)} séances sans progrès, ${passages(historique.value, s).length} en tout)`).join(', ')}`);
  if (r) l.push('', `REPAS : ${formatNombre(r.kcal)} kcal et ${r.p} g de protéines par jour, sur ${r.jours} ${pluriel(r.jours, 'jour noté', 'jours notés')}${b ? `. Besoin calculé : ${formatNombre(b.kcal)} kcal et ${b.p} g` : ''}`);
  const jnl = journal.value.filter((e) => e.id >= debut && e.repondu);
  if (jnl.length) l.push('', `HABITUDES sur ${jnl.length} ${pluriel(jnl.length, 'soir')} : ${habitudes.value.map((h) => [h, jnl.filter((e) => e.habitudes?.includes(h)).length] as const).filter(([, n]) => n > 0).map(([h, n]) => `${h} ${n} fois`).join(', ') || 'aucune cochée'}`);
  l.push('', `BILAN DE L'APPLI : ${monBilan().constats.map((c) => `${c.titre}, ${c.detail.replace(/\.$/, '')}`).join(' ; ')}`);
  l.push('', question.trim() ? `Ma question : ${question.trim()}` : 'Dis-moi ce que tu remarques, ce que tu changerais en premier, et ce que ces chiffres ne permettent pas de dire.');
  return l.join('\n');
}
