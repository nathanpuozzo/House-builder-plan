# Éditeur « Murs et pièces » : interface GSM allégée

## Pourquoi
Sur GSM la barre d'outils occupe ~60 % de l'écran (onglets, IA, annuler, outils, réglages rares, une ligne par bouton) : il ne reste qu'une bande de plan, et les noms de meubles se chevauchent sur le dessin. Le PC (panneau de gauche) est correct et ne change pas.

## Objectifs
- Plan visible sur ~70 % de l'écran en GSM, gestes au pouce.
- Une seule rangée d'outils à la fois ; les réglages rares sortent de l'écran principal.
- Aucune fonction retirée ; PC inchangé.

## Non-objectifs
Pas de nouvelle fonction, pas de changement du modèle de données, pas de refonte de la vue 3D.

## Approches
1. **Onglets en bas + feuille « Réglages » (retenue, choisie par l'utilisateur)** : plan plein écran, onglets et outils en bas.
2. Outils en haut mais repliables : écarté (gestes au pouce moins bons, le plan reste décalé).

## Design (GSM, écran < 900 px ou sans souris)
- **Barre du haut fine** : ← Fermer · titre · « ✨ IA » · « ⋯ » (ouvre Réglages).
- **Plan** au centre ; boutons − / Recentrer / + en petit, flottants dans un coin du plan (plus de rangée dédiée).
- **Bas de l'écran**, de haut en bas : consigne d'une ligne (ex. « Touchez les coins de la pièce ») · une rangée d'outils de l'onglet, qui défile horizontalement (Mur / Cloison / 🗑 / ↩ ; Pièces : ↩ point / ✓ Terminer ; Objets : types ; Ouvertures : porte/fenêtre/baie) · rangée d'onglets Murs · Pièces · Objets · Ouvertures · (Calage si étage).
- **« ↩ Annuler »** reste toujours dans la rangée d'outils.
- **Feuille « Réglages »** (ouverte par ⋯, se ferme au toucher dehors) : largeur de la maison, étage au-dessus de, Créer avec l'IA, Clé IA.
- **Objet ou ouverture choisi** : sa ligne (taille, rotation, supprimer) apparaît au-dessus des outils, compacte.
- **Noms des meubles sur le plan 2D** : visibles seulement pour l'objet touché, ou si zoom ≥ 2.
- **Liste des pièces à supprimer** (🗑 Salon…) : dans l'onglet Pièces, sous forme d'une rangée qui défile, pas de ligne en plus.
- **PC** : disposition actuelle (panneau gauche) ; la feuille Réglages y est affichée en permanence dans le panneau.

## Laissé au réalisateur
Tailles exactes, animations, ordre fin des rangées. Vérification en navigateur à 390×844 et sur le GSM de l'utilisateur.
