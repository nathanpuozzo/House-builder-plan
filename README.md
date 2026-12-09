# Petits travaux

Application web pour suivre ses petits travaux (maison et jardin) depuis son GSM, pendant le chantier.
Elle s'installe comme une vraie app (PWA), marche **sans internet** et garde tout **sur le téléphone**.

**Adresse de l'app :** https://nathanpuozzo.github.io/House-builder-plan/

## Ce que fait la version 1

- Importer l'image d'un plan (photo d'un plan papier, capture…) : étage, jardin, etc.
- Toucher un point du plan pour créer une tâche (épingle), avec titre et description.
- Ajouter ses étapes à la main et les cocher. Le statut se calcule seul :
  **À faire** (gris) → **En cours** (orange) → **Terminé** (vert).
- Prendre des photos liées à chaque tâche (appareil photo ou galerie).
- Zoomer et déplacer le plan et les photos au doigt.
- Déplacer une épingle (bouton « 📍 Déplacer l'épingle » dans la fiche).
- Marquer « terminée » une tâche sans étape.
- Sauvegarder / restaurer toutes les données dans un fichier.

## Où sont mes données ?

Uniquement dans le navigateur du téléphone (IndexedDB). **Rien n'est envoyé sur internet.**
Pensez à faire une sauvegarde (bouton « 💾 Sauvegarde ») avant de changer de téléphone,
de vider les données de Chrome ou de désinstaller l'app.

## Développer

Il faut Node.js 20 ou plus récent.

```powershell
npm install        # installe les outils (une seule fois)
npm run dev        # lance l'app en local : http://localhost:5173
npm test           # tests automatiques (statut, zoom, positions)
npm run lint       # vérifie le code
npm run build      # fabrique la version finale dans dist/
npm run preview    # essaie la version finale en local : http://localhost:4173
```

## Mise en ligne

Automatique : à chaque envoi sur la branche `main`, GitHub construit l'app et la publie sur GitHub Pages
(voir `.github/workflows/deploy.yml`). Le mode « installable » et le mode hors ligne exigent le **HTTPS**,
que GitHub Pages fournit.

Quand une nouvelle version est publiée, un bandeau bleu « Nouvelle version disponible » apparaît sur l'accueil :
il suffit de le toucher (l'app ne se recharge jamais toute seule, pour ne rien perdre en cours de saisie).

## Organisation du code

| Fichier | Rôle |
| --- | --- |
| `src/db.ts` | Base de données : plans, tâches, étapes, photos |
| `src/App.tsx` | Écran d'accueil (liste des plans) et ajout d'un plan |
| `src/PlanViewer.tsx`, `src/zoom.ts` | Plan plein écran, épingles (créer, ouvrir, déplacer) |
| `src/useZoomPan.ts`, `src/ZoomBar.tsx` | Zoom et déplacement au doigt, partagés par les plans et les photos |
| `src/TaskSheet.tsx`, `src/status.ts` | Fiche d'une tâche, étapes, calcul du statut |
| `src/PhotoSection.tsx`, `src/images.ts` | Photos et réduction d'image |
| `src/backup.ts`, `src/BackupScreen.tsx`, `src/storage.ts` | Sauvegarde, espace de stockage |
| `src/backButton.ts`, `src/confirm.tsx` | Bouton retour du téléphone, confirmations |

## Vue 3D (version 2)

Depuis un plan, deux boutons en bas :

- **🧱 Murs et pièces** : on trace à la main les murs et cloisons (aimantation sur les extrémités et sur les angles droits), puis les pièces (on touche les coins, on choisit ou on écrit le nom), puis les objets repères (escalier, cuisine, canapé, TV, lit, meubles…). Les petits objets (TV, lampe, plante) se posent sur un meuble. Tout est enregistré sur le téléphone avec le plan.
- **🏠 Vue 3D** : la maison en vue isométrique. 1 doigt : tourner · 2 doigts : déplacer · pincer : zoom. Toucher un nom de pièce met cette pièce en valeur (les autres s'estompent). Les épingles de tâches apparaissent au-dessus des murs, avec leur couleur de statut ; toucher une épingle ouvre sa fiche.

**Sur PC (écran large + souris)** : les outils passent dans un panneau à gauche, la 3D est plus nette, et un objet choisi a ses propriétés : longueur, profondeur, hauteur et rotation libre en degrés. Raccourcis : `Suppr` supprime, `R` tourne de 15°, les flèches déplacent de 5 cm (`Maj` : 25 cm), `Ctrl+Z` annule. Les portes, fenêtres et baies vitrées ont une largeur réglable.

### Éditeur sur GSM

Le plan prend l'écran ; en bas, une rangée d'outils et les onglets Murs · Pièces · Objets · Ouvertures (· Calage). En haut, « ✨ IA » et « ⋯ » (Réglages : largeur de maison, étage au-dessus de, clé IA). Les noms de meubles n'apparaissent que pour l'objet touché ou en zoomant. Sur PC, le panneau de gauche garde tout visible.

### Étages et IA

- **Étages empilés** : dans l'éditeur, « Étage au-dessus de : … » relie un plan à celui du dessous. La 3D montre la pile avec un bouton par niveau et « Tout » ; les niveaux du dessous sont en gris translucide. L'onglet **Calage** (rez en pointillé bleu, glisser ou flèches) aligne l'étage sur le rez.
- **✨ Créer avec l'IA** : envoie l'image du plan à Claude (modèle Opus) et remplit murs, pièces, ouvertures et objets ; on corrige ensuite à la main (« Annuler » revient en arrière en un pas). Il faut **ta propre clé Anthropic** (bouton « Clé IA ») : elle reste dans le `localStorage` du téléphone, jamais dans les sauvegardes. Chaque appel coûte quelques centimes à ~1 € ; fixe une limite de dépense dans ta console Anthropic.
- Fichiers : `src/model/floors.ts` (pile), `aiKey.ts` (clé), `aiModel.ts` (schéma, consigne, conversion), `aiCall.ts` (appel, SDK chargé seulement à ce moment), `AiPanel.tsx`.

Les positions sont gardées en pourcentage de l'image du plan, comme les tâches : de futurs calques (électricité…) pourront s'y superposer. La 3D (three.js) ne se charge qu'à l'ouverture de la vue.

| Fichier | Rôle |
| --- | --- |
| `src/model/types.ts`, `geometry.ts`, `store.ts` | Modèle (murs, pièces, objets), calculs de tracé, enregistrement |
| `src/model/ModelEditor.tsx` | Éditeur 2D : murs, pièces, objets |
| `src/model/rooms.ts`, `objects.ts` | Pièces et surbrillance ; objets détaillés, tailles réglables, rotation libre, empilement |
| `src/model/snap.ts`, `openings.ts` | Aimantation et sens automatique des meubles ; portes, fenêtres, baies vitrées |
| `src/model/MeterField.tsx` | Champ de mesure en mètres (ou degrés), appliqué en quittant le champ |
| `src/model/scene3d.ts`, `View3D.tsx` | Calculs de la scène 3D, affichage et gestes |
| `src/useTasks.ts` | Tâches d'un plan avec leur statut (plan 2D et 3D) |

## Idées pour plus tard

Guides générés par IA, aide à partir d'une photo, vidéos YouTube, vue isométrique, calques (électricité).
