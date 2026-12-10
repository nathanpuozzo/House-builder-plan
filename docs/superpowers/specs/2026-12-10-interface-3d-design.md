# Interface centrée sur la 3D (approuvé le 2026-12-10)

## Pourquoi
L'utilisateur veut voir sa maison en 3D d'abord (accueil et ouverture d'un plan) et pouvoir corriger les pièces.
Public : lui, sur GSM et sur PC.

## Ce qui est voulu
1. **Ouvrir un plan = voir la 3D.** En haut : retour, nom du plan, Légende ; puis `3D | Plan | 🧱 Modifier`.
   « Plan » montre l'image, où l'on ajoute les tâches comme avant. Un plan sans murs s'ouvre sur « Plan ».
   « Retour » (bouton ou touche du téléphone) ramène à l'accueil depuis les deux vues.
   En quittant l'éditeur, on arrive sur la 3D s'il y a des murs.
2. **Vignettes de l'accueil en 3D.** Une « photo » de la 3D (vue de départ, sans épingles ni noms) est prise quand
   on ouvre le plan, et sert de vignette. Sans photo, on garde l'image du plan.
3. **Légende : case « Image du plan »** pour afficher ou masquer le dessin d'origine sous la maquette (cochée par défaut).
4. **Coins des pièces déplaçables** dans l'onglet « Pièces » : souris directe, appui long au doigt. Les coins partagés
   bougent ensemble. Un seul « Annuler » par déplacement. Les murs ne bougent pas.

## Non voulu
Renommer une pièce, déplacer des murs, une vraie 3D animée dans les vignettes, changer le format de sauvegarde.

## Approches envisagées
- **Photo prise à l'ouverture (choisie)** : léger, fidèle à la vraie 3D. Un plan jamais rouvert garde son image.
- 3D vivante dans chaque vignette : lourd sur GSM, nombre de scènes limité par le navigateur.
- Dessin isométrique simplifié : toujours à jour, mais ne ressemble pas à la vraie 3D.

## Contraintes
Données sur l'appareil ; sauvegarde `petits-travaux-sauvegarde` version 1 inchangée (les vignettes se recréent).
Interface en français.
