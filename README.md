# Salle

Carnet de musculation, forme du jour, repas et coach, pour iPhone. Application
web installable (PWA) : pas d'App Store, pas de compte, pas de serveur. Les
données restent dans le téléphone, l'hébergement est gratuit.

Cible : **iPhone 17 / 17 Pro** (402 × 874 pt), thème sombre uniquement.

## Le fil rouge

**Où j'en suis, quoi faire, c'est noté, ce que ça change.** Un écran qui ne sert
aucune de ces quatre étapes n'a rien à faire ici.

| Onglet | Ce qu'on y fait |
|---|---|
| **Jour** | La forme sur 100 et son calcul, la séance conseillée, les calories qui restent, le sommeil, le stress et l'énergie |
| **Séance** | La séance proposée en trois versions (prévue, courte, légère), les autres modèles, une séance libre, une séance déjà faite à noter après coup |
| **Manger** | Les repas d'habitude en un geste, la recherche d'aliment, le code-barres, l'eau et le café |
| **Coach** | Ce qui monte, ce qui bloque, six questions, un résumé à envoyer soi-même à Claude |
| **Moi** | Progrès, historique, corps, journal d'habitudes, prises de sang, montre, profil, réglages |

Pendant une série, un seul geste : **Facile**, **Juste** ou **À fond**. Il valide la
série et lance le repos. La charge suivante en découle. Un sport (badminton, course)
se note en une durée.

## Ce que l'app calcule, et comment

Tout est dans `src/data/`, sans réseau, avec des tests. Chaque chiffre estimé
s'affiche avec sa marge, et sans donnée l'app dit ce qu'il manque.

| Calcul | Règle | Appui |
|---|---|---|
| Forme (`forme.ts`) | Sommeil 40, VFC 30, pouls au repos 15, muscles 15. VFC et pouls comparés à l'habitude de la personne, VFC en logarithme. Niveau habituel : médiane de 14 jours | [Guide VFC de l'AIS](https://www.ais.gov.au/__data/assets/pdf_file/0013/1130260/HRV-BPG_FINAL.pdf) pour le logarithme. Les poids sont un choix |
| Récupération des muscles | 72 h pour un repos complet. Une heure de sport compte comme 6 séries pour les muscles qu'il fatigue | Conventions, les mêmes pour tous |
| Repos ou séance | Repos conseillé si la forme reste sous 35 même au mieux de sa marge ; séance remise au lendemain si elle finit à moins d'une heure du coucher | Conventions |
| Progression (`coach.ts`) | Les répétitions d'abord, puis un cran de charge | Double progression, convention |
| Volume | Pectoraux, dos et jambes : 10 séries par semaine, 6 avec deux séances ou moins | Repère courant, et convention pour 6. La relation dose-effet est décrite par [Pelland et al.](https://sportrxiv.org/index.php/server/preprint/download/460/967/908), en prépublication |
| Calories (`nutrition.ts`) | Mifflin-St Jeor, puis l'activité et l'objectif. Un sport noté s'ajoute, en MET | [À 10 % près chez environ 82 % des 337 adultes d'une étude](https://pubmed.ncbi.nlm.nih.gov/23631843/), moins bien dans d'autres |
| Protéines | 1,6 g par kg | [Morton et al. 2018](https://pubmed.ncbi.nlm.nih.gov/28698222/) |
| Café | Dernier café 8 h 45 avant le coucher | Convention |
| Coucher | Du sommeil en retard avance le coucher, d'une demi-heure au plus. Moins de 20 min d'écart ne compte pas : c'est la précision de la montre. Si tu t'endors plus de 45 min après l'idéal, on avance d'une demi-heure à la fois | Conventions |
| Matériel (`programme.ts`) | Le coach laisse de côté les séances qui demandent un matériel absent. Rien n'est supprimé | Convention |
| Forme du jour | Calculée au réveil. La séance du jour compte dans la forme du lendemain. Sans nuit reçue, pas de forme | Convention |
| Dépense de la montre | Remplace la formule après 5 jours complets | Convention |
| Stress et énergie (`stress.ts`) | Écart entre le pouls du moment et le pouls au repos, hors séance | Estimation maison, pas une mesure |

Rien de tout cela n'est un avis médical.

## La montre

iOS n'ouvre pas l'app Santé aux apps web. Un raccourci iPhone lit Santé et copie
un texte, que **Moi → Ma montre** sait lire :
[docs/raccourci-ma-journee.md](docs/raccourci-ma-journee.md).

## Direction visuelle — « Noir & Fluo »

Deux couleurs portent tout le sens. Le **vert fluo** dit « action » et
« au-dessus », le **corail** dit « en dessous ». Tout le reste est noir, blanc et
gris — y compris dans les graphiques, où l'identité d'une série vient toujours
de son étiquette, jamais d'une teinte.

Les illustrations d'exercices sont **vertes** partout : sur le noir, le trait
gris se devinait plus qu'il ne se lisait. Le rail de l'écran de séance fait
exception et retient les siennes d'un palier de la rampe, pour que l'exercice
en cours reste le seul franchement vert.

Tous les jetons sont dans [`src/ui/tokens.css`](src/ui/tokens.css). Typographie :
**Geist** pour l'interface et les grands chiffres, **Geist Mono** pour les
colonnes de saisie et les minuteurs. Icônes : tracés **Lucide** en ligne, sans
dépendance.

## Développement

```bash
npm install
npm run dev      # http://localhost:5173/salle/
npm test         # les calculs
npm run build    # vérification des types puis build de production
```

Le dossier `public/ex/` (906 SVG, ~15 Mo) est versionné : l'application doit
fonctionner hors-ligne en salle. Pour le régénérer :

```bash
npm run catalog           # n'écrase pas l'existant
npm run catalog -- --force
npm run fonts             # re-télécharge et auto-héberge les polices
npm run icones            # redessine les icônes de l'app
npm run aliments          # refait public/aliments.json depuis le fichier Ciqual
```

> Sur cette machine, `node` n'est pas dans le `PATH` système, ce qui casse les
> scripts npm lancés hors d'un terminal configuré. `.claude/launch.json` appelle
> `node.exe` par son chemin complet pour contourner le problème.

## État

Tout est enregistré dans IndexedDB (`base.ts`, version 3). La version 3 ajoute
des tables sans toucher aux anciennes : un carnet de la version précédente
s'ouvre tel quel, et l'ancienne application sait encore lire la base.

Au premier lancement, trois écrans demandent l'objectif, le corps et le sommeil,
et un programme est proposé. Un carnet qui contient déjà des séances n'est jamais
modifié. Pour voir les écrans remplis, les réglages versent des données d'essai à
la demande.

[`magasin.ts`](src/data/magasin.ts) est le seul module qui écrit dans la base ;
les écrans lisent des signaux, et [`etat.ts`](src/data/etat.ts) en dérive tout ce
que plusieurs écrans partagent.

La table des aliments (240 ko) se charge dans Manger, le lecteur de codes-barres
au premier scan.

## Déploiement

Pousser sur `main` déclenche `.github/workflows/pages.yml`, qui construit et
publie sur GitHub Pages. Le chemin de base suit le nom du dépôt.

Côté dépôt, une fois : **Settings → Pages → Source : GitHub Actions**.

## Installer sur l'iPhone

Ouvrir l'adresse dans **Safari** (pas Chrome), puis **Partager → Sur l'écran
d'accueil**. L'app s'ouvre en plein écran et fonctionne sans réseau.

Trois limites d'iOS, assumées :

1. **Les données vivent dans l'app installée.** Supprimer l'icône efface
   l'historique. D'où l'export `.json`, et son rappel après un mois.
2. **Pas de vibration** : Safari n'implémente pas la Vibration API. La fin du
   repos se signale donc par un son — que le bouton silencieux de l'iPhone
   coupe, puisque l'audio web passe par la voie sonnerie. L'anneau qui vire au
   vert reste le signal de secours.
3. **Le minuteur de repos n'est fiable qu'au premier plan.** Le temps restant
   est recalculé depuis son horodatage au retour de l'arrière-plan.

En séance, l'écran reste allumé (Screen Wake Lock), et le verrou est repris
automatiquement au retour d'arrière-plan — iOS le relâche à chaque fois.

### Hors-ligne

La coquille de l'app (HTML, JS, CSS, les deux polices, les icônes) est
préchargée à la première visite. Les 906 illustrations, elles, ne le sont pas :
15 Mo d'un coup n'auraient aucun sens. Elles sont tirées à trois moments
choisis — au démarrage pour les séances favorites, à l'enregistrement d'un
modèle, et au départ d'une séance — pendant qu'il y a encore du réseau.

> Le hors-ligne n'a **pas** été vérifié ici : le navigateur intégré de l'atelier
> refuse d'enregistrer un service worker. Le test se fait sur l'iPhone, en mode
> avion, après une première visite en ligne.

## Le suivi du corps

Dix chiffres et une photo, tous indépendants : **poids**, puis les tours de
**poitrine**, **épaules**, **bras**, **avant-bras**, **taille**, **hanches**,
**cuisse**, **mollet** et **cou**. Aucun n'est obligatoire — un relevé où seul
le poids est rempli vaut mieux qu'un relevé qu'on a renoncé à saisir, et chaque
mesure a sa propre courbe, qui ne compte que les relevés où elle figure.

Le tonnage seul ment un peu : il monte aussi quand le poids de corps monte. La
vue **Corps** est là pour trancher.

Les photos passent par un canvas avant d'être gardées — 1080 px sur le grand
côté, JPEG 0,7, soit une centaine de kilo-octets au lieu de quatre mégas. Elles
voyagent dans le fichier de sauvegarde, qui grossit en conséquence.

## Les feuilles

Leur action principale vit dans un pied qui ne défile pas : à dix champs, un
bouton posé en fin de contenu passe sous la ligne de flottaison et on cherche
comment valider.

Et tant qu'une feuille est ouverte, **la barre d'onglets n'est plus rendue**.
Les deux se disputaient les mêmes pixels au bas de l'écran — le bouton
« Enregistrer » tombait dans la bande de la barre — et `.onglets` porte un
`backdrop-filter`, ce qui suffit à Safari pour la peindre par-dessus. Plutôt
que de parier sur l'ordre d'empilement : ce qui n'est pas peint ne masque rien.

## Les confirmations

Aucun appel à `window.confirm` : certains navigateurs embarqués suppriment les
boîtes natives et renvoient `false` sans rien afficher — l'appui tombait dans
le vide, et plus rien ne se supprimait. Les six gestes irréversibles passent
par [`Confirmation`](src/ui/Confirmation.tsx), une feuille de l'app dont le
bouton nomme ce qu'il fait au lieu de dire « OK ».

## Les bandes qui défilent

Une bande horizontale répond au doigt sans qu'on ait rien à faire, mais à rien
d'autre : une molette verticale posée dessus ne produit aucun effet, et un
glissement pressé-tiré ne fait défiler aucun conteneur. Le composant
[`BandeH`](src/ui/BandeH.tsx) branche ces deux gestes, laisse le tactile au
navigateur, et pose le `data-bord` dont la feuille de style tire le dégradé qui
annonce qu'il reste du contenu. Un glissement de plus de six pixels avale le
clic qui le suit : tirer une carte favorite ne démarre pas la séance.

## Comment se calcule le tonnage

`Σ(répétitions × charge)` sur les **séries de travail** :

- l'échauffement est enregistré, mais exclu ;
- le poids du corps est exclu — sur une traction ou des dips lestés, seul le
  **lest** compte en kilos ; les répétitions sont comptées à part ;
- un exercice au poids du corps, en durée ou en distance ne produit pas de
  tonnage : il compte en répétitions et en séries dures.

Une seule définition, dans [`src/data/metriques.ts`](src/data/metriques.ts).

## Organisation

```
src/app/            coquille, routeur (pushState), état de l'application
src/ui/             tokens, icônes, composants partagés
src/screens/        un fichier par écran
src/charts/         graphiques faits main, sans librairie
src/data/
  modele.ts         les formes de données
  base.ts           IndexedDB (Dexie), export et import
  magasin.ts        l'état de l'app — seul à écrire dans la base
  etat.ts           ce que plusieurs écrans partagent
  suivi.ts          jours, repas, journal, profil
  sante.ts          lit le texte du raccourci
  forme.ts          forme, dette de sommeil, coucher
  stress.ts         stress et énergie
  coach.ts          progression, choix de la séance, bilan, habitudes
  nutrition.ts      besoins, repas, recherche, Open Food Facts
  programme.ts      le programme de départ selon le profil
  metriques.ts      tonnage, 1RM Epley, comparaisons, alertes
  selection.ts      les questions que les écrans posent aux données
  disques.ts        calculateur de chargement de barre
  photo.ts          réduit une photo de suivi avant de la garder
  precache.ts       tire les illustrations pendant qu'il y a du réseau
  demarrage.ts      modèles semés + jeu d'essai engendré
tests/              les calculs (Vitest)
scripts/            catalogue d'exercices, aliments, polices, icônes
```

Attributions des illustrations, aliments, polices et icônes : [CREDITS.md](CREDITS.md).
