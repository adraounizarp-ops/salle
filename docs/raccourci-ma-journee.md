# Le raccourci « Ma journée »

Salle ne peut pas lire l'app Santé : iOS ne le permet pas à une app web. Un
raccourci iPhone fait le pont. Il lit Santé, écrit une ligne par relevé et copie
le tout. Dans Salle, **Moi → Ma montre → Recevoir ma journée** lit ce texte.

Rien ne part sur internet : le texte passe par le presse-papiers du téléphone.

## Le créer, une seule fois

1. Ouvre l'app **Raccourcis**, touche **+** et nomme-le « Ma journée ».
2. Ajoute **Rechercher des échantillons de santé**. Choisis le type (première
   colonne du tableau), et « Date de début » dans les 3 derniers jours.
3. Ajoute **Répéter avec chaque élément**. Dedans, une action **Texte** avec la
   ligne du tableau. Remplace `Valeur` et les dates par les variables de
   l'élément répété, dates au format **ISO 8601** avec l'heure.
4. Recommence 2 et 3 pour chaque type voulu.
5. À la fin, une action **Texte** qui réunit tous les « Résultats de la
   répétition », puis **Copier dans le presse-papiers**.
6. Lance-le une fois et accepte l'accès à Santé.

| Type dans Santé | Ligne à écrire | Sert à |
|---|---|---|
| Analyse du sommeil | `sommeil;Valeur;Date de début;Date de fin` | sommeil, forme |
| Variabilité de la fréquence cardiaque | `vfc;Valeur;Date de début` | forme |
| Fréquence cardiaque au repos | `repos;Valeur;Date de début` | forme, stress |
| Fréquence cardiaque | `pouls;Valeur;Date de début` | stress, énergie |
| Énergie active, groupée par jour | `actif;Valeur;Date de début` | calories |
| Énergie au repos, groupée par jour | `basal;Valeur;Date de début` | calories |
| Pas, groupés par jour | `pas;Valeur;Date de début` | activité |
| Poids | `poids;Valeur;Date de début` | corps |

Les trois premiers suffisent pour la forme du jour. Les noms varient un peu selon
la version d'iOS et la langue.

**Le lancer tout seul :** Raccourcis → Automatisation → « Réveil » ou « Sommeil »,
et choisir « Ma journée ». Il reste à ouvrir Salle et à toucher le bouton.

## Ce que Salle accepte

```
vfc;52;2026-12-29T03:12:00+01:00
repos;55;2026-12-29T08:00:00+01:00
sommeil;Profond;2026-12-29T00:12:00+01:00;2026-12-29T01:41:00+01:00
pouls;72;2026-12-29T10:00:00+01:00
pas;8412;2026-12-29
```

La lecture est tolérante : virgule ou point décimal, unité collée au nombre, date
en toutes lettres. Une ligne illisible ou une valeur impossible est ignorée et
montrée à l'écran, avec la raison. Recevoir deux fois le même texte ne compte rien
en double.

## Pas vérifié

Ce guide a été écrit sans iPhone sous la main : la lecture du texte est testée, le
raccourci lui-même ne l'est pas.
