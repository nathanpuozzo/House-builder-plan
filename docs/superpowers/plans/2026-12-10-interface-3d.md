# Interface centrée sur la 3D Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ouvrir un plan en 3D, vignettes 3D, image du plan masquable, coins de pièces déplaçables.

**Architecture:** `PlanViewer` choisit la vue de départ et fournit le sélecteur 3D/Plan. La vignette est capturée par `View3D` et rangée dans une table Dexie à part. Les coins de pièces utilisent le mécanisme `grab` de `useZoomPan`.

**Tech Stack:** React 19, TypeScript, Vite, Dexie 4, three.js (chargé à la demande), Vitest (tests purs, pas de DOM).

**Spec:** `docs/superpowers/specs/2026-12-10-interface-3d-design.md`

## Global Constraints

- Textes de l'interface en français.
- Format de sauvegarde `petits-travaux-sauvegarde` version 1 inchangé.
- Aucune nouvelle dépendance ; `three` reste importé à la demande dans `View3D`.
- Vérification de chaque tâche : `npm test`, `npx tsc -b`, `npm run lint`, `npm run build`.
- Vérification navigateur (375 px et 1400 px) avec un plan d'essai, supprimé ensuite ; le plan existant n'est pas modifié.
- Push seulement avec l'accord de l'utilisateur.

## Review Focus

1. Enregistrer la vignette ne doit pas reconstruire la 3D en boucle (`App` relit les plans à chaque écriture dans `plans`) : d'où la table séparée.
2. Après « Importer une sauvegarde », aucune vignette d'une ancienne maison ne doit rester.
3. Touche retour depuis la 3D ou le Plan : un seul appui ramène à l'accueil.
4. Un toucher (sans glisser) sur un coin existant doit toujours pouvoir commencer une nouvelle pièce à ce point.
5. Un plan dont tous les murs ont été effacés : s'ouvre sur « Plan » et sa vignette 3D disparaît.

---

### Task 1: Ouvrir un plan en 3D

**Files:**
- Create: `src/model/viewMode.ts`, `src/model/viewMode.test.ts`
- Modify: `src/PlanViewer.tsx`, `src/model/View3D.tsx`, `src/index.css`

**Interfaces:**
- Produces: `startMode(model: PlanModel | undefined): 'view3d' | 'plan'` ; `View3D` reçoit `switcher: ReactNode` (affiché sous sa barre du haut), son titre devient `plan.name`.

- [ ] **Step 1: Test** `startMode(undefined) === 'plan'` ; `startMode(emptyModel()) === 'plan'` ; avec un mur `=== 'view3d'`.
- [ ] **Step 2:** `npx vitest run src/model/viewMode.test.ts` → FAIL (module absent).
- [ ] **Step 3:** Écrire `startMode`. Dans `PlanViewer` : état initial `startMode(plan.model)` ; sélecteur `<div className="chips view-switch">` avec « 3D », « Plan », « 🧱 Modifier », rendu dans les deux vues (remplace la barre « Murs et pièces / Vue 3D ») ; `View3D onClose={onBack}` ; fermeture de l'éditeur → `setMode(startMode(plan.model))`.
- [ ] **Step 4:** Dans `View3D`, retirer `useBackButton(onClose)` (celui de `PlanViewer` suffit) ; le message « Aucun mur tracé » garde « Tracer les murs » et affiche le sélecteur.
- [ ] **Step 5:** Tests et vérification : ouverture avec murs → 3D ; sans murs → Plan ; 3D → Plan → 3D → éditeur → Fermer ; retour depuis chaque vue → accueil ; sélecteur dans la colonne de gauche sur PC.
- [ ] **Step 6:** Commit `Un plan s'ouvre directement en 3D`.

### Task 2: Case « Image du plan » dans la légende

**Files:**
- Modify: `src/model/legend.ts`, `src/model/legend.test.ts`, `src/model/View3D.tsx`

**Interfaces:**
- Produces: `LegendSettings.planImage: boolean` (défaut `true`).

- [ ] **Step 1: Test** `DEFAULT_LEGEND` vaut `{ objectNames: false, taskPins: true, lowerFrontWalls: true, planImage: true }` ; d'anciens réglages sans `planImage` le lisent à `true` ; `planImage: false` survit à sauvegarde puis relecture. Mettre à jour les objets attendus existants.
- [ ] **Step 2:** `npx vitest run src/model/legend.test.ts` → FAIL.
- [ ] **Step 3:** Ajouter le champ ; dans `View3D`, contrôle `setPlanImageVisible(visible: boolean)` qui règle `floor.visible`, et ligne `['planImage', 'Image du plan']`.
- [ ] **Step 4:** Tests et vérification (décocher, fermer, rouvrir : reste décoché).
- [ ] **Step 5:** Commit `Légende : afficher ou masquer l'image du plan`.

### Task 3: Vignettes 3D sur l'accueil

**Files:**
- Create: `src/model/thumb.ts`, `src/model/thumb.test.ts`
- Modify: `src/db.ts`, `src/backup.ts`, `src/model/View3D.tsx`, `src/App.tsx`

**Interfaces:**
- Produces: `db.thumbs` (`interface Thumb { planId: number; image: Blob }`, `db.version(5)` avec `thumbs: 'planId'`, les autres tables inchangées) ; `squareCrop(width: number, height: number): { x: number; y: number; side: number }` ; `saveThumb(planId: number, canvas: HTMLCanvasElement): Promise<void>` (carré centré, 300×300 JPEG) ; `useThumb(planId: number): Blob | undefined`.

- [ ] **Step 1: Test** `squareCrop(800, 600)` → `{ x: 100, y: 0, side: 600 }` ; `squareCrop(400, 900)` → `{ x: 0, y: 250, side: 400 }`.
- [ ] **Step 2:** `npx vitest run src/model/thumb.test.ts` → FAIL.
- [ ] **Step 3:** Écrire `thumb.ts` ; table `thumbs` ; `deletePlan` supprime la vignette (table ajoutée à la transaction) ; `importBackup` vide `thumbs` ; l'export ne la contient pas.
- [ ] **Step 4:** Dans `View3D`, quand `levels` est connu et la texture du sol chargée : rendre une fois la vue de départ (lacet initial, zoom 1, centrée, niveau du plan, sans épingles, noms ni sélection), copier le canvas **dans la même tâche** (avant que le tampon WebGL soit vidé), puis revenir à la vue en cours. Sans murs : `db.thumbs.delete(plan.id)`.
- [ ] **Step 5:** `PlanCard` affiche `useThumb(plan.id) ?? plan.image`.
- [ ] **Step 6:** Tests et vérification : la vignette apparaît après ouverture puis retour ; la 3D n'est construite qu'une fois par ouverture (pas de boucle) ; suppression du plan et import vident la vignette (import essayé avec la sauvegarde du même jeu de données).
- [ ] **Step 7:** Commit `Accueil : vignettes en 3D`.

### Task 4: Déplacer les coins des pièces

**Files:**
- Modify: `src/model/rooms.ts`, `src/model/rooms.test.ts`, `src/model/ModelEditor.tsx`, `src/index.css`

**Interfaces:**
- Produces: `roomCornerAt(p: Point, rooms: Room[], plan: PlanSize, radiusPx: number): Point | undefined` (coin le plus proche) ; `moveRoomCorner(model: PlanModel, from: Point, to: Point, plan: PlanSize): PlanModel` (déplace tous les points de pièces à moins de 4 px image de `from` ; rend le même objet si aucun).

- [ ] **Step 1: Tests** : coin trouvé dans le rayon, `undefined` au-delà, le plus proche gagne ; deux pièces partageant un coin (à 2 px près) bougent ensemble, les autres points et les murs sont inchangés ; `moveRoomCorner` loin de tout coin rend `model` lui-même.
- [ ] **Step 2:** `npx vitest run src/model/rooms.test.ts` → FAIL.
- [ ] **Step 3:** Écrire les deux fonctions.
- [ ] **Step 4:** Dans `ModelEditor`, `grab` pour l'onglet `pieces` quand on ne nomme pas et qu'aucun tracé n'est en cours (`corners.length === 0`) : aimantation avec `snapPoint` sur les extrémités de murs ; un seul pas d'historique au relâchement ; relâché sans avoir bougé → le point devient le premier coin d'une nouvelle pièce. Afficher les coins des pièces en points (classe `endpoint room-corner`) dans cet onglet. Aide : « Glisse un coin pour le déplacer, ou touche le plan pour une nouvelle pièce ».
- [ ] **Step 5:** Tests et vérification à la souris et au doigt simulé : déplacer, Annuler, commencer une pièce sur un coin existant.
- [ ] **Step 6:** Commit `Pièces : les coins se déplacent`.
