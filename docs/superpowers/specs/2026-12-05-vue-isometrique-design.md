# Vue isométrique 3D — conception

Date : 2026-12-05 · Projet : « Petits travaux » (PWA React + Vite + Dexie, voir README)

## Intention

Offrir une maquette 3D isométrique de la maison (murs, cloisons, pièces, meubles repères) pour **se repérer et visualiser**
pendant les travaux. Les mesures précises ne sont pas une priorité.

Raison profonde : l'utilisateur prévoit d'ajouter ensuite des **plans électriques en calques**. La 3D, les épingles de tâches
et ces futurs calques doivent donc **partager exactement les mêmes coordonnées** que le plan image.

## Buts

- Tracer les murs et cloisons à la main sur l'image du plan, en 2D, de façon rapide et tolérante (aimantation).
- Générer une vue 3D isométrique que l'on **fait tourner**, **zoome légèrement** et **déplace** au doigt.
- Définir des pièces (nom, type) ; en sélectionner une la met en surbrillance et estompe les autres.
- Représenter des éléments repères simples : escalier, cuisine, salon/TV, salle à manger, salle de bain, etc.
- Afficher dans la 3D les épingles de tâches existantes, au même endroit que sur le plan.
- Rester **hors ligne**, données **sur le téléphone**, gros boutons, peu de saisie (comme le reste de l'app).

## Non-buts (pour cette fonctionnalité)

- Pas de détection automatique des murs (IA) dans la première version.
- Pas de précision de mesure garantie, pas de cotes affichées, pas de calibrage à deux points.
- Pas de modèles 3D détaillés de meubles ; pas de textures photoréalistes.
- Pas de portes/fenêtres dans la première coupe (prévues ensuite).
- Pas d'étages empilés dans la première version (un modèle par plan ; l'empilement viendra plus tard).
- Pas de calques électriques ici (c'est la suite) ; seulement une structure qui leur est compatible.

## Anti-buts (ce qui serait un échec même si ça « marche »)

- Un éditeur de murs pénible au doigt (cibles minuscules, pas d'annulation).
- Une 3D qui rame ou fait grossir fortement le chargement initial de l'app.
- Des murs 3D qui ne coïncident pas avec le plan image ou avec les épingles.
- Casser la sauvegarde/restauration ou les données existantes.

## Contraintes

- Mobile Android Chrome, PWA hors ligne ; aucune dépendance serveur ni clé d'API.
- La bibliothèque 3D (three.js) doit être chargée **à la demande** (import dynamique) et mise en cache par le service worker.
- WebGL est requis : afficher un message clair si indisponible.
- Les données restent dans IndexedDB (Dexie) et dans le fichier de sauvegarde (format inchangé, champ ajouté optionnel).

## Approches envisagées

| Voie | Principe | Compromis |
| --- | --- | --- |
| **A — tracé à la main + extrusion 3D (choisie)** | L'utilisateur touche début/fin de chaque mur sur le plan ; la 3D est générée ensuite | Fiable, hors ligne, sans coût ni serveur, coordonnées partagées avec épingles et futurs calques. Demande un tracé unique par plan. |
| B — détection IA puis correction | Une IA de vision propose les murs, l'utilisateur corrige | Peu de tracé au départ, mais serveur intermédiaire, clé d'API cachée, coût par plan, résultats incertains sur photo de papier ; l'éditeur de correction est nécessaire de toute façon. Reste une **extension possible** de A. |
| C — pseudo-isométrique en 2D | Projection dessinée sans bibliothèque 3D | Léger, mais rotation libre, surbrillance des pièces et calques en relief difficiles. |

Choix de l'utilisateur : **voie A**.

## Décisions de conception

*Décisions prises avec l'utilisateur :* voie A ; priorité repérage/visualisation ; compatibilité avec de futurs calques électriques ;
rotation du modèle entier, zoom léger, déplacement au doigt ; surbrillance de pièce avec estompage des autres.

*Mes décisions (à relire, non validées explicitement) :*

1. **Système de coordonnées.** Tout est exprimé en **pourcentage de l'image du plan** (x en % de la largeur, y en % de la hauteur),
   comme les épingles actuelles. Pour la 3D, conversion : `X = x/100 × largeurPx`, `Z = y/100 × hauteurPx`, puis multiplication par
   `mètresParPixel`. Les futurs calques réutilisent ces mêmes coordonnées.
2. **Échelle.** Un seul réglage facultatif par plan : « largeur approximative du plan en mètres » (valeur par défaut : 12 m).
   Il sert seulement à donner des hauteurs et épaisseurs crédibles. Pas de calibrage à deux points.
3. **Stockage.** Un champ optionnel `model` sur l'enregistrement du plan (pas de nouvel index Dexie) :
   `{ widthMeters, wallHeightMeters (défaut 2,5), walls[], rooms[], objects[] }`.
   - mur : `{ id, x1, y1, x2, y2, kind: 'mur' | 'cloison' }` ; épaisseur par défaut 20 cm (mur) / 10 cm (cloison).
   - pièce : `{ id, name, type, points: {x,y}[] }`.
   - objet : `{ id, type, x, y, rotation }` ; dimensions par défaut selon le type.
   La sauvegarde existante l'inclut automatiquement (JSON simple) ; le numéro de version du fichier reste 1.
4. **Éditeur de murs (2D, sur le plan).** Réutilise le zoom/déplacement existant (`useZoomPan`). Mode « Murs » :
   toucher le début puis la fin ; la chaîne continue depuis la fin du mur précédent ; aimantation aux extrémités existantes
   (rayon ~24 px) et aux angles 0°/90° (désactivable) ; boutons grands : Mur / Cloison, Annuler le dernier, Supprimer un mur
   (toucher un mur puis confirmer), Terminer.
5. **Pièces.** Définies en touchant les coins (aimantés aux extrémités de murs), puis nom par touches rapides (Cuisine, Salon,
   Chambre, Salle de bain…). Pas de détection automatique de pièce fermée.
6. **Vue 3D.** three.js, **caméra orthographique** (vrai rendu isométrique), élévation fixe, **rotation autour de l'axe vertical**.
   Gestes : un doigt qui glisse = rotation ; pincement = zoom léger (bornes ~0,7×–2×) ; deux doigts qui glissent = déplacement
   (haut/bas/gauche/droite) ; boutons « Recentrer » et « Tourner ◀ ▶ » en secours.
7. **Surbrillance.** Choisir une pièce : sol et mobilier de cette pièce à pleine opacité/couleur d'accent ; murs, sols et mobilier des
   autres pièces à opacité réduite (~0,25).
8. **Objets repères.** Blocs simples paramétrés avec une étiquette : escalier (marches), cuisine (plan de travail), canapé/salon,
   TV, table (salle à manger), lit, baignoire/douche, WC. Placement par toucher sur le plan, rotation par pas de 90°.
9. **Épingles de tâches en 3D.** Mêmes positions que sur le plan ; toucher une épingle ouvre la fiche de tâche existante.
10. **Entrée dans l'app.** Bouton « Vue 3D » dans l'écran du plan ; un modèle par plan (RDC, étage, jardin…).

## Étapes prévues (à détailler dans le plan d'implémentation)

1. Modèle de données + éditeur de murs 2D (avec aimantation, annuler, supprimer, mur/cloison, échelle).
2. Vue 3D de base : extrusion des murs, caméra isométrique, rotation/zoom/déplacement au doigt, repli sans WebGL.
3. Pièces : définition, noms, sélection avec surbrillance et estompage.
4. Objets repères (escalier, cuisine, salon, TV, salle à manger, salle de bain…).
5. Épingles de tâches dans la 3D.
6. Plus tard (hors de ce document) : portes/fenêtres, étages empilés, suggestion de murs par IA, calques électriques.

## Vérification

- Tests unitaires : aimantation (extrémités, angles), conversion % → mètres → 3D, génération des boîtes de murs, règles d'opacité par pièce.
- Essai dans le navigateur au format téléphone ; **le rendu WebGL et les gestes à plusieurs doigts sont à valider sur le GSM**.
- Contrôle de la taille du chargement initial (la 3D ne doit pas alourdir le premier écran) et du mode hors ligne.
- Sauvegarde puis restauration : les modèles sont conservés ; une ancienne sauvegarde (sans `model`) se restaure encore.

## Laissé au constructeur

Couleurs et matériaux, dimensions exactes des objets, détails de l'interface, nommage des fichiers, choix fins de seuils (aimantation, bornes de zoom).

## Risques

- WebGL peut être absent ou lent sur certains téléphones : message clair et mode dégradé (affichage du plan 2D).
- Un plan photographié peut être déformé (perspective) : les murs tracés suivent l'image, pas la réalité ; acceptable pour se repérer.
