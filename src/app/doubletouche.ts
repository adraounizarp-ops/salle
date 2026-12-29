/**
 * Un doigt qui touche deux fois « Enregistrer » : l'écran a changé entre les deux,
 * et la deuxième touche tombait sur l'onglet ou le bouton apparu au même endroit.
 * On l'ignore si elle suit de près, au même endroit, sur un autre élément. Le même
 * bouton touché deux fois (+, +) passe normalement.
 */
const DELAI = 350;
const RAYON = 30;
let avant: { t: number; x: number; y: number; cible: Element | null } | null = null;

const agissant = (e: EventTarget | null) => (e instanceof Element ? e.closest('button,a,input,select,textarea,summary,label') : null);

export function ignorerDoubleTouche() {
  addEventListener('click', (e) => {
    // Une touche du clavier ou un lecteur d'écran n'a pas de position.
    if (e.detail === 0) return;
    const cible = agissant(e.target);
    const p = avant;
    if (p && p.cible && cible !== p.cible && e.timeStamp - p.t < DELAI && Math.hypot(e.clientX - p.x, e.clientY - p.y) < RAYON) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    avant = { t: e.timeStamp, x: e.clientX, y: e.clientY, cible };
  }, true);
}
