# Rendu stylisé, déplacement d'objets et version PC — conception

## Intention
La vue 3D (V2) fonctionne mais reste « techniquement correcte » : boîtes grises, noms qui encombrent, objets qu'on ne peut ni déplacer ni caler. L'utilisateur veut (1) un rendu stylisé proche d'une illustration d'intérieur (murs de devant coupés, sols colorés, ombres douces, portes/fenêtres, meubles soignés), (2) une légende cochable à la place des noms permanents, (3) des objets qui s'aimantent et se déplacent au doigt (appui prolongé), (4) une version PC avec plus de liberté à la souris, une meilleure résolution et plus de personnalisation.

## Non-objectifs
Rendu « dessiné à la main » exact (image IA, plus tard avec un serveur) ; modèles 3D artistiques ; étages empilés ; calques électriques.

## Approches (choisie : A)
- **A. Tout dans l'app, par phases** (choisie par l'utilisateur) : phase 1 usage (légende, déplacer, aimanter), phase 2 rendu (murs coupés, couleurs/ombres, portes-fenêtres, meubles), phase 3 PC.
- B. Rendu IA à partir d'une capture : image fixe, exige un serveur et une clé — repoussé.

## Décisions de conception (mes choix, à corriger si besoin)
- **Légende** : bouton « Légende » dans la 3D ouvrant un petit panneau de cases (Noms des objets — décoché par défaut ; Noms des pièces ; Épingles de tâches — coché ; Murs de devant abaissés — coché en phase 2). Réglages gardés dans `localStorage`.
- **Déplacer un objet** : appui prolongé (~0,4 s, sans bouger) sur un objet de l'onglet Objets le « saisit », puis le doigt le traîne ; sur PC (souris) on le traîne directement. Un seul pas d'historique (Annuler) par déplacement. Implémenté dans `useZoomPan` par deux rappels optionnels (`grabAt`, `onDrag`, `onDrop`).
- **Aimantation des objets** (en mètres, rayon ≈ 24 px d'écran) : face de l'objet contre la face d'un mur/cloison **horizontal ou vertical** (les murs en biais sont ignorés), contre la face d'un autre objet, ou arêtes alignées. Les petits objets posés sur un meuble ne s'aimantent qu'aux murs. S'applique aussi au placement.
- **Murs de devant abaissés** : un mur proche de la caméra et dont la face regarde la caméra est réduit à 0,15 m, recalculé à chaque rotation.
- **Rendu** : fond clair, ombres douces (lumière directionnelle), murs crème avec arête haute claire, sols par type de pièce (parquet / carrelage).
- **Portes et fenêtres** : nouveau tableau optionnel `openings` dans la maquette (`wallId`, position le long du mur, largeur, type) ; le mur est découpé (linteau au-dessus d'une porte, allège sous une fenêtre). Anciennes sauvegardes sans `openings` restent valides.
- **Meubles** : chaque objet composé de plusieurs boîtes (écran + pied, oreillers…), style simple.
- **PC** (écran ≥ 900 px) : barre d'outils en panneau latéral, 3D plus grande et plus nette (ratio de pixels jusqu'à 3, ombres plus fines), raccourcis clavier (Suppr, R, Ctrl+Z, flèches), panneau « Propriétés » d'un objet : position, rotation libre, largeur/profondeur/hauteur.
- **Compatibilité** : positions toujours en % de l'image ; nouveaux champs optionnels ; sauvegarde version 1 inchangée.

## Laissé au réalisateur
Palette exacte de couleurs, valeurs des rayons d'aimantation, détails des formes des meubles.
