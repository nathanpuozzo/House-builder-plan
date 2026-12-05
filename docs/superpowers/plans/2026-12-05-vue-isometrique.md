# Vue isométrique 3D Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tracer les murs, pièces et meubles repères d'un plan à la main, puis les voir en 3D isométrique (rotation, zoom léger, déplacement au doigt, surbrillance d'une pièce, épingles de tâches).

**Architecture:** Un champ optionnel `model` (`PlanModel`) sur chaque `Plan` stocke murs, pièces et objets en **pourcentage de l'image du plan** (mêmes coordonnées que les épingles). Une logique pure (`src/model/*.ts`, testée avec vitest) fait la géométrie ; deux écrans la consomment : `ModelEditor` (tracé 2D réutilisant `useZoomPan`) et `View3D` (three.js chargé à la demande, caméra orthographique).

**Tech Stack:** React 19, TypeScript (`erasableSyntaxOnly`, `verbatimModuleSyntax` : pas d'enum, `import type`), Vite, Dexie, vitest (environnement node, tests de fonctions pures uniquement), three.js + `@types/three`.

**Spec:** `docs/superpowers/specs/2026-12-05-vue-isometrique-design.md`

## Global Constraints

- Android Chrome, PWA **hors ligne**, aucune dépendance serveur ni clé d'API ; interface en français ; boutons ≥ 56 px, texte ≥ 18 px, peu de saisie (touches rapides).
- Coordonnées de `walls`/`rooms`/`objects` en **% de l'image** (x en % de la largeur, y en % de la hauteur) ; conversion 3D : `X = x/100 × largeurPx`, `Z = y/100 × hauteurPx`, puis `× mètresParPixel`, `mètresParPixel = widthMeters / largeurPx`.
- Valeurs : `widthMeters` par défaut **12 m** (puces 8/10/12/15/20) ; hauteur de mur **2,5 m** ; épaisseur **0,20 m** (mur) / **0,10 m** (cloison) ; rayon d'aimantation **24 px écran** ; angles aimantés **0°/90°** (désactivable) ; zoom 3D **0,7×–2×** ; opacité des éléments estompés **0,25**.
- three.js chargé par **import dynamique** (`await import('three')`) : le bundle initial ne grossit pas ; le chunk est mis en cache par le service worker.
- Caméra **orthographique**, élévation fixe `ISO_ELEVATION = Math.atan(1 / Math.SQRT2)`, rotation autour de l'axe vertical.
- Pas de nouvel index Dexie ni de nouvelle version de base : `model` est un champ non indexé. Format de sauvegarde inchangé (`version: 1`).
- Hors périmètre : détection IA, portes/fenêtres, étages empilés, calques électriques, cotes affichées.
- Un commit par tâche. Après les tâches 2 à 6, `git push origin main` (déploiement GitHub Pages automatique, déjà approuvé par l'utilisateur) puis donner un test GSM à l'utilisateur.

## Review Focus

1. Plan **sans `model` ou sans mur** (tous les plans existants) : l'éditeur et la 3D s'ouvrent avec `emptyModel()` ; la 3D affiche un message clair, pas un écran vide.
2. **Double toucher** (mur de longueur ~0) et **mur en double** : ignorés, sans erreur.
3. **WebGL absent** : message + retour ; ouvrir/fermer la 3D plusieurs fois ne doit pas faire fuir de contextes WebGL.
4. **Mur ou objet hors de la pièce sélectionnée** (y compris hors de toute pièce) : estompé à 0,25.
5. **Restauration d'une ancienne sauvegarde sans `model`**, et aller-retour sauvegarde/restauration avec `model`.

---

## File Structure

| Fichier | Responsabilité |
| --- | --- |
| `src/model/types.ts` | Types `PlanModel`, `Wall`, `Room`, `ModelObject`, constantes par défaut, `emptyModel()` |
| `src/model/geometry.ts` | Aimantation, détection d'un mur touché, `addWall`/`removeWall` (pur) |
| `src/model/store.ts` | `saveModel(planId, model)` (écriture Dexie) |
| `src/model/ModelEditor.tsx` | Écran de tracé 2D : onglets Murs / Pièces / Objets |
| `src/model/scene3d.ts` | Maths 3D pures : `Box`, `wallBoxes`, caméra, déplacement, `hasWebGL`, `pinPosition` |
| `src/model/rooms.ts` | Pièces : `pointInPolygon`, `wallTouchesRoom`, `itemOpacity`, `addRoom`… |
| `src/model/objects.ts` | Meubles : `OBJECT_SPECS`, `objectBoxes`, `addObject`… |
| `src/model/View3D.tsx` | Écran 3D (three.js, gestes, étiquettes, épingles) |
| `src/useTasks.ts` | `useTasks` extrait de `PlanViewer` (tâche 6) |
| Modifiés | `src/db.ts`, `src/PlanViewer.tsx`, `src/status.ts`, `src/index.css`, `README.md`, `package.json` |

---

### Task 1: Modèle de données et géométrie 2D

**Files:**
- Create: `src/model/types.ts`, `src/model/geometry.ts`, `src/model/store.ts`
- Modify: `src/db.ts` (ajouter `model?: PlanModel` à `Plan`, via `import type { PlanModel } from './model/types'`)
- Test: `src/model/geometry.test.ts`

**Interfaces:**
- Produces (`types.ts`) :
  `interface Point { x: number; y: number }` · `interface PlanSize { width: number; height: number }` (pixels de l'image stockée) ·
  `type WallKind = 'mur' | 'cloison'` · `interface Wall { id: number; x1: number; y1: number; x2: number; y2: number; kind: WallKind }` ·
  `type RoomType = 'cuisine' | 'salon' | 'salle-a-manger' | 'chambre' | 'salle-de-bain' | 'wc' | 'couloir' | 'autre'` · `interface Room { id: number; name: string; type: RoomType; points: Point[] }` ·
  `type ObjectType = 'escalier' | 'cuisine' | 'canape' | 'tv' | 'table' | 'lit' | 'baignoire' | 'douche' | 'wc'` · `type Rotation = 0 | 90 | 180 | 270` · `interface ModelObject { id: number; type: ObjectType; x: number; y: number; rotation: Rotation }` ·
  `interface PlanModel { widthMeters: number; wallHeightMeters: number; nextId: number; walls: Wall[]; rooms: Room[]; objects: ModelObject[] }` ·
  `DEFAULT_WIDTH_METERS = 12`, `DEFAULT_WALL_HEIGHT_METERS = 2.5`, `WALL_THICKNESS_METERS: Record<WallKind, number>` (`mur 0.2`, `cloison 0.1`), `emptyModel(): PlanModel` (`nextId: 1`, tableaux vides).
- Produces (`geometry.ts`) :
  `MIN_WALL_PX = 4` · `toPixels(p: Point, plan: PlanSize): Point` ·
  `snapPoint(p: Point, walls: Wall[], plan: PlanSize, radiusPx: number, anchor?: Point, orthogonal = true): Point` ·
  `wallAt(p: Point, walls: Wall[], plan: PlanSize, radiusPx: number): Wall | undefined` ·
  `addWall(model: PlanModel, a: Point, b: Point, kind: WallKind, plan: PlanSize): PlanModel` (retourne **le même objet** si refusé) · `removeWall(model: PlanModel, wallId: number): PlanModel`.
- Produces (`store.ts`) : `saveModel(planId: number, model: PlanModel): Promise<void>` (`db.plans.update(planId, { model })`).

- [ ] **Step 1: Écrire les tests** dans `geometry.test.ts` (plan `{width: 1000, height: 500}`, mur `{x1:10,y1:10,x2:50,y2:10}`) :
  - `snapPoint` : `{x:10.5,y:10.4}` avec `radiusPx 24` → `{x:10,y:10}` (distance 5,4 px) ; `{x:30,y:40}` loin → inchangé ; avec `anchor {x:20,y:20}` et `p {x:60,y:21.5}` (écart d'angle ≈ 1°) → `{x:60,y:20}` ; avec `p {x:60,y:40}` → inchangé ; `orthogonal=false` → inchangé ; une extrémité à portée **l'emporte** sur l'alignement orthogonal.
  - `wallAt` : point `{x:30,y:10.5}` → le mur ; point `{x:30,y:30}` → `undefined`.
  - `addWall` sur `emptyModel()` : 1 mur d'`id 1`, `nextId 2`, original non modifié ; **Review Focus 2** : `a` = `b` ou longueur < `MIN_WALL_PX` → retourne le même objet (`toBe`) ; mur identique en sens inverse → même objet.
  - `removeWall` retire le mur par id ; id inconnu → modèle inchangé en contenu.
- [ ] **Step 2:** `npx vitest run src/model/geometry.test.ts` → FAIL (module introuvable).
- [ ] **Step 3: Implémenter** `types.ts`, `geometry.ts` (angle aimanté si l'écart à l'horizontale/verticale est < 8°, calculé en pixels image ; distance point-segment en pixels), `store.ts`, et le champ `Plan.model`.
- [ ] **Step 4:** `npx vitest run` → tous les tests passent ; `npm run build` sans erreur ; `npx oxlint` sans avertissement.
- [ ] **Step 5: Commit** — `git add src/model src/db.ts && git commit -m "Modèle de plan et géométrie des murs"`.

---

### Task 2: Éditeur de murs (onglet Murs) et accès depuis le plan

**Files:**
- Create: `src/model/ModelEditor.tsx`
- Modify: `src/PlanViewer.tsx`, `src/index.css`

**Interfaces:**
- Consumes: `useZoomPan(natW, natH, onTap)` (retourne `box, view, size, w, h, zoomBy, recenter, handlers`), `ZoomBar`, `percentToScreen`/`screenToPercent` (`src/zoom.ts`), `useBackButton`, `confirmDialog`, tout `src/model/geometry.ts` et `saveModel`.
- Produces: `ModelEditor({ plan, onClose }: { plan: Plan; onClose: () => void }): JSX.Element` — écran plein écran (`.viewer`). Source de vérité : état local `model` initialisé à `plan.model ?? emptyModel()`, enregistré par `saveModel` à chaque modification. `type EditorTab = 'murs'` (étendu aux tâches 4 et 5).

- [ ] **Step 1: Implémenter `ModelEditor`** (mode Murs) :
  - Plan en fond via `useZoomPan(plan.width, plan.height, onTap)` ; couche `<svg viewBox="0 0 100 100" preserveAspectRatio="none">` au-dessus du plan, traits `vector-effect: non-scaling-stroke` (mur 5 px, cloison 3 px, couleurs distinctes) ; extrémités affichées par des `div` de taille constante (14 px, contre-échelle `1/view.k` comme les épingles).
  - Outils : puces **Mur / Cloison** ; **↩ Annuler** (historique en mémoire de 50 états) ; **🗑 Effacer un mur** (bascule : un toucher sur un mur le supprime via `wallAt`) ; **Terminer** (met fin à la chaîne) ; puces de largeur **8 / 10 / 12 / 15 / 20 m** (règlent `model.widthMeters`) ; **Fermer**.
  - Toucher en mode tracé : `p = snapPoint(pct, model.walls, plan, 24 / (w * view.k / plan.width), anchor, true)` ; sans ancre → `p` devient l'ancre ; avec ancre → `addWall(model, anchor, p, kind, plan)` puis `p` devient la nouvelle ancre (chaîne continue). Un toucher hors du plan est ignoré.
  - `useBackButton(onClose)`.
- [ ] **Step 2: Modifier `PlanViewer`** : état `mode: 'plan' | 'editor'` ; bouton **🧱 Murs et pièces** (au-dessus de la `ZoomBar`, visible seulement si `!draft && !moving`) ; si `mode === 'editor'` retourner `<ModelEditor plan={plan} onClose={() => setMode('plan')} />`.
- [ ] **Step 3: Vérifier dans le navigateur** (`npm run dev`, viewport mobile 375×812) : tracer 4 murs en chaîne sur le plan de test → les extrémités s'aimantent ; un mur presque horizontal devient horizontal ; **Annuler** retire le dernier ; **Effacer** supprime un mur touché ; recharger la page → les murs sont toujours là ; puces de largeur mémorisées.
- [ ] **Step 4: Review Focus 5 — compatibilité des sauvegardes.** Dans la console du navigateur de test (`/src/backup.ts` et `/src/db.ts` importables en dev) : (a) `exportBackup()` → vider les 4 tables → `importBackup(blob)` → le plan retrouve exactement son `model` (`walls.length` identique) ; (b) construire un fichier d'ancien format (JSON exporté dont on retire la clé `model` de chaque plan) → `importBackup` réussit et le plan s'ouvre dans l'éditeur sans mur.
- [ ] **Step 5:** `npx vitest run && npm run build && npx oxlint` propres. Commit — `git commit -am "Éditeur de murs 2D"` ; push ; **test GSM** : tracer les murs d'une pièce au doigt, annuler, effacer, fermer/rouvrir l'app.

---

### Task 3: Vue 3D de base

**Files:**
- Create: `src/model/scene3d.ts`, `src/model/scene3d.test.ts`, `src/model/View3D.tsx`
- Modify: `src/PlanViewer.tsx`, `src/index.css`, `package.json` (`npm install three` ; `npm install -D @types/three`)

**Interfaces:**
- Consumes: `PlanModel`, `Wall`, `Point`, `PlanSize`, `WALL_THICKNESS_METERS` (tâche 1).
- Produces (`scene3d.ts`, unités = mètres, Y vers le haut) :
  `interface Box { cx: number; cy: number; cz: number; sx: number; sy: number; sz: number; rotY: number; color: string }` (centre, dimensions, rotation autour de Y) ·
  `ISO_ELEVATION`, `ZOOM3D_MIN = 0.7`, `ZOOM3D_MAX = 2` ·
  `metersPerPixel(plan: PlanSize, widthMeters: number): number` · `toWorld(p: Point, plan: PlanSize, widthMeters: number): { x: number; z: number }` ·
  `wallBox(wall: Wall, plan: PlanSize, model: PlanModel): Box` · `wallBoxes(plan: PlanSize, model: PlanModel): Box[]` ·
  `cameraOffset(yaw: number, distance: number): { x: number; y: number; z: number }` ·
  `panTarget(target: { x: number; z: number }, dxPx: number, dyPx: number, yaw: number, metersPerScreenPx: number): { x: number; z: number }` ·
  `clampZoom3d(z: number): number` · `hasWebGL(createCanvas?: () => { getContext(id: string): unknown }): boolean`.
- Produces: `View3D({ plan, onClose, onEditModel }: { plan: Plan; onClose: () => void; onEditModel: () => void }): JSX.Element` — rend sa propre barre du haut et remplit la hauteur (`flex: 1`) dans un `.viewer`.

- [ ] **Step 1: Écrire les tests** (`scene3d.test.ts`, plan 1000×500, `widthMeters 10`) :
  - `metersPerPixel` → `0.01` ; `toWorld({x:50,y:50})` → `{x:5, z:2.5}`.
  - `wallBox` mur horizontal `(0,0)→(50,0)` kind `mur` : `sx 5.2` (longueur 5 m + épaisseur, pour fermer les angles), `sz 0.2`, `sy 2.5`, `cy 1.25`, `cx 2.5`, `cz 0`, `rotY 0` ; mur vertical `(0,0)→(0,100)` : `rotY` ≈ `-Math.PI / 2` ; une cloison a `sz 0.1`.
  - **Review Focus 1** : `wallBoxes(plan, emptyModel())` → `[]`.
  - `cameraOffset(0, 10)` → `x≈0, y≈5.7735, z≈8.165` ; `cameraOffset(Math.PI/2, 10)` → `x≈8.165, z≈0`.
  - `panTarget({x:0,z:0}, 10, 0, 0, 0.01)` → `x≈-0.1` ; `(…, 0, 10, 0, 0.01)` → `z ≈ -0.1 / Math.sin(ISO_ELEVATION)` (≈ -0.1732) ; à `yaw = π/2` un glissé horizontal déplace `z` (pas `x`).
  - `clampZoom3d(0.2)=0.7`, `(5)=2`, `(1.2)=1.2`.
  - **Review Focus 3** : `hasWebGL(() => ({ getContext: () => null }))` → `false` ; contexte non nul → `true` ; fabrique qui lève une exception → `false`.
- [ ] **Step 2:** `npx vitest run src/model/scene3d.test.ts` → FAIL.
- [ ] **Step 3: Implémenter `scene3d.ts`** (rotation d'un mur : `rotY = -Math.atan2(dz, dx)` dans la convention three.js ; `cameraOffset` : élévation `ISO_ELEVATION`, `x = d·cos(elev)·sin(yaw)`, `y = d·sin(elev)`, `z = d·cos(elev)·cos(yaw)` ; `panTarget` : vecteur « droite » `(cos yaw, -sin yaw)` et « avant » `(-sin yaw, -cos yaw)` en (x, z), le contenu suit le doigt, déplacement vertical divisé par `sin(ISO_ELEVATION)`).
- [ ] **Step 4: Implémenter `View3D.tsx`** : `await import('three')` dans un `useEffect` ; `WebGLRenderer` + `OrthographicCamera` + lumière ambiante et directionnelle ; sol = plan avec l'image du plan en texture (opaque à 60 %, pour contrôler l'alignement) ; un `BoxGeometry` par `Box` de `wallBoxes` (mur `#e7e5e4`, cloison `#d6d3d1`) ; rendu **à la demande** (pas de boucle permanente) ; gestes par `pointer events` (`touch-action: none`) : **un doigt** = rotation (`yaw += dx × 0.01`), **pincement** = zoom (`clampZoom3d`), **deux doigts** = déplacement via `panTarget` ; boutons **◀ Tourner**, **Tourner ▶** (±15°), **Recentrer** ; nettoyage au démontage (géométries, matériaux, texture, `renderer.dispose()`, `forceContextLoss()`). Messages : sans mur → « Aucun mur tracé. » + bouton **Tracer les murs** (`onEditModel`) ; sans WebGL (`hasWebGL()`) → « Votre téléphone ne permet pas d'afficher la 3D. » + **Retour**. `useBackButton(onClose)`.
- [ ] **Step 5: Modifier `PlanViewer`** : `mode` devient `'plan' | 'editor' | 'view3d'` ; bouton **🏠 Vue 3D** à côté de **🧱 Murs et pièces** ; en `'view3d'`, retourner un `.viewer` contenant `<View3D … />` ; `onEditModel` passe en `'editor'`.
- [ ] **Step 6: Vérifier** : `npx vitest run` ; `npm run build` — **comparer la taille du bundle principal** (`dist/assets/index-*.js`) avec celle d'avant la tâche (noter la valeur avant d'installer three) : écart < 5 Ko, et un chunk séparé pour three.js présent dans `precache` du service worker ; dans le navigateur de test, ouvrir la 3D avec et sans murs (si WebGL indisponible dans ce navigateur, le message de repli doit s'afficher) ; ouvrir/fermer la 3D 10 fois (Review Focus 3) sans erreur de console ni avertissement « Too many active WebGL contexts ».
- [ ] **Step 7:** commit — `git add -A && git commit -m "Vue 3D isométrique de base"` ; push ; **test GSM** : la maquette s'affiche, tourne à un doigt, zoome léger au pincement, se déplace à deux doigts ; mode avion ; vérifier que les murs 3D coïncident avec le plan sous-jacent.

---

### Task 4: Pièces et surbrillance

**Files:**
- Create: `src/model/rooms.ts`, `src/model/rooms.test.ts`
- Modify: `src/model/ModelEditor.tsx` (onglet **Pièces**), `src/model/View3D.tsx`

**Interfaces:**
- Consumes: `Room`, `Wall`, `Point`, `PlanSize`, `toPixels`/`snapPoint` (tâche 1), `Box` (tâche 3).
- Produces (`rooms.ts`) :
  `ROOM_PRESETS: { type: RoomType; label: string; color: string }[]` (Cuisine, Salon, Salle à manger, Chambre, Salle de bain, WC, Couloir) · `DIMMED_OPACITY = 0.25` ·
  `pointInPolygon(p: Point, polygon: Point[]): boolean` · `roomOfPoint(p: Point, rooms: Room[]): Room | undefined` ·
  `wallTouchesRoom(wall: Wall, room: Room, plan: PlanSize, tolerancePx = 12): boolean` (milieu du mur à moins de `tolerancePx` d'un côté du polygone) ·
  `itemOpacity(selected: Room | undefined, inSelected: boolean): number` ·
  `addRoom(model: PlanModel, points: Point[], name: string, type: RoomType): PlanModel` (moins de 3 points → même objet) · `removeRoom(model: PlanModel, roomId: number): PlanModel`.

- [ ] **Step 1: Écrire les tests** (plan 1000×500, pièce carrée `(10,10),(50,10),(50,50),(10,50)`) : `pointInPolygon({30,30})` vrai, `({60,30})` faux ; `wallTouchesRoom` vrai pour le mur `(10,10)→(50,10)` (côté haut), faux pour `(70,70)→(90,70)` ; un mur commun touche les **deux** pièces voisines ; `itemOpacity(undefined, false)` → `1` ; `itemOpacity(room, true)` → `1` ; **Review Focus 4** : `itemOpacity(room, false)` → `0.25` — y compris pour un point qui n'appartient à aucune pièce (`roomOfPoint` → `undefined` ⇒ `inSelected` faux) ; `addRoom` avec 2 points → même objet (`toBe`), avec 3 → pièce d'id `nextId`.
- [ ] **Step 2:** `npx vitest run src/model/rooms.test.ts` → FAIL.
- [ ] **Step 3: Implémenter `rooms.ts`** (lancer de rayon pour `pointInPolygon`).
- [ ] **Step 4: Onglet Pièces** dans `ModelEditor` (`EditorTab = 'murs' | 'pieces'`, onglets en haut) : toucher les coins (aimantés aux extrémités de murs par `snapPoint`, rayon 24 px) ; aperçu du polygone ; **↩ Retirer le dernier point** ; **Terminer la pièce** (actif à partir de 3 points) → puces `ROOM_PRESETS` pour le nom/type → `addRoom` ; liste des pièces avec suppression (`confirmDialog`).
- [ ] **Step 5: `View3D`** : sol coloré par pièce (`ShapeGeometry`, couleur du préréglage, légèrement au-dessus du sol du plan) ; rangée de puces **Toutes** + une puce par pièce ; sélection → murs (`wallTouchesRoom`) et sols des autres pièces avec `itemOpacity`, matériaux `transparent` et `depthWrite: false` ; la pièce choisie garde son opacité et une couleur d'accent.
- [ ] **Step 6:** `npx vitest run && npm run build && npx oxlint` ; navigateur de test : définir deux pièces, vérifier la surbrillance (si WebGL indisponible, valider l'éditeur et la logique par les tests). Commit — `git commit -am "Pièces et surbrillance"` ; push ; **test GSM** : sélectionner une pièce → les autres s'estompent.

---

### Task 5: Objets repères

**Files:**
- Create: `src/model/objects.ts`, `src/model/objects.test.ts`
- Modify: `src/model/ModelEditor.tsx` (onglet **Objets**), `src/model/View3D.tsx`

**Interfaces:**
- Consumes: `ModelObject`, `ObjectType`, `Rotation`, `PlanModel`, `toWorld`, `Box` (tâches 1 et 3), `roomOfPoint`/`itemOpacity` (tâche 4).
- Produces (`objects.ts`) :
  `OBJECT_SPECS: Record<ObjectType, { label: string; w: number; d: number; h: number; color: string }>` (mètres, valeurs indicatives : escalier 1,0×2,8×2,5 ; cuisine 2,4×0,6×0,9 ; canapé 2,0×0,9×0,8 ; TV 1,2×0,4×0,6 ; table 1,6×0,9×0,75 ; lit 2,0×1,6×0,5 ; baignoire 1,7×0,75×0,55 ; douche 0,9×0,9×0,2 ; WC 0,4×0,7×0,4) ·
  `objectBoxes(obj: ModelObject, plan: PlanSize, model: PlanModel): Box[]` ·
  `addObject(model, type: ObjectType, p: Point): PlanModel` · `rotateObject(model, objectId: number): PlanModel` (0→90→180→270→0) · `removeObject(model, objectId: number): PlanModel` ·
  `objectAt(p: Point, objects: ModelObject[], plan: PlanSize, radiusPx: number): ModelObject | undefined`.

- [ ] **Step 1: Écrire les tests** : `objectBoxes` d'un escalier → **10** boîtes dont la hauteur `sy` croît de `0.25` à `2.5` (`cy = sy / 2`) ; un objet simple (TV) → 1 boîte ; `rotation 90` → `rotY ≈ -Math.PI / 2` ; `rotateObject` enchaîne `0 → 90 → 180 → 270 → 0` ; `objectAt` avec deux objets en `(20,20)` et `(60,60)` (plan 1000×500) et un toucher en `(21,21)`, rayon 24 → le premier ; toucher loin → `undefined`.
- [ ] **Step 2:** `npx vitest run src/model/objects.test.ts` → FAIL.
- [ ] **Step 3: Implémenter `objects.ts`** (`rotY = -rotation·π/180` ; marches de l'escalier décalées le long de la profondeur locale puis tournées : un décalage local `(lx, lz)` devient `(lx·cosθ + lz·sinθ, -lx·sinθ + lz·cosθ)` avec `θ = rotY` ; canapé = assise + dossier, cuisine = un plan de travail, les autres une boîte).
- [ ] **Step 4: Onglet Objets** dans `ModelEditor` (`EditorTab` + `'objets'`) : palette de puces (un type par puce) ; toucher le plan place l'objet (aimanté à rien, ignoré hors du plan) ; toucher un objet existant le sélectionne ; boutons **↻ Tourner** et **Supprimer** (`confirmDialog`) ; l'objet sélectionné est mis en évidence.
- [ ] **Step 5: `View3D`** : une `Mesh` par boîte de `objectBoxes` ; étiquette (sprite avec texte, `OBJECT_SPECS[type].label`) au-dessus de chaque objet, de taille d'écran constante (échelle `1/zoom`) ; opacité via `itemOpacity(selected, roomOfPoint(obj, [selected])  !== undefined)` quand une pièce est sélectionnée.
- [ ] **Step 6:** `npx vitest run && npm run build && npx oxlint` ; navigateur : placer un escalier, un canapé et une TV, les tourner, les supprimer. Commit — `git commit -am "Objets repères"` ; push ; **test GSM** : placer cuisine, salon, escalier ; la 3D les montre étiquetés.

---

### Task 6: Épingles de tâches dans la 3D

**Files:**
- Create: `src/useTasks.ts`
- Modify: `src/PlanViewer.tsx` (importer `useTasks`/`TaskWithStatus`, passer les tâches à `View3D`), `src/model/scene3d.ts`, `src/model/scene3d.test.ts`, `src/model/View3D.tsx`, `src/status.ts`, `README.md`

**Interfaces:**
- Consumes: `useTasks(planId: number): TaskWithStatus[]` (déplacé tel quel depuis `PlanViewer`), `toWorld`, `statusOf`.
- Produces:
  `STATUS_COLOR: Record<Status, string>` dans `status.ts` (`todo '#78716c'`, `doing '#d97706'`, `done '#15803d'`) ·
  `pinPosition(task: { x: number; y: number }, plan: PlanSize, model: PlanModel): { x: number; y: number; z: number }` (x/z = `toWorld`, `y = wallHeightMeters + 0.3`) ·
  `nearestPoint(points: Point[], tx: number, ty: number, radiusPx: number): number` (index du plus proche dans le rayon, sinon `-1`) ·
  `View3D` reçoit en plus `tasks: TaskWithStatus[]` et `onOpenTask(task: Task): void`.

- [ ] **Step 1: Écrire les tests** : `pinPosition({x:50,y:50}, plan 1000×500, model 10 m)` → `{x:5, y:2.8, z:2.5}` ; `nearestPoint([{x:100,y:100},{x:300,y:100}], 110, 105, 32)` → `0` ; `(200, 300)` → `-1`.
- [ ] **Step 2:** `npx vitest run src/model/scene3d.test.ts` → FAIL.
- [ ] **Step 3: Implémenter** `pinPosition`, `nearestPoint`, `STATUS_COLOR` ; déplacer `useTasks` dans `src/useTasks.ts` (aucun changement de comportement : l'écran du plan fonctionne comme avant).
- [ ] **Step 4: `View3D`** : pour chaque tâche, une sphère colorée (`STATUS_COLOR`) + un fin trait vertical jusqu'au sol (même x/z que sur le plan), taille d'écran constante ; un toucher sans glissement projette les épingles à l'écran et appelle `nearestPoint(…, 32)` → `onOpenTask`. `PlanViewer` ouvre alors la `TaskSheet` existante sous la 3D (`setDraft({ kind: 'edit', task })`).
- [ ] **Step 5:** README : ajouter la section « Vue 3D » (tracé des murs, pièces, objets, gestes) et les nouveaux fichiers au tableau ; `npx vitest run && npm run build && npx oxlint` ; navigateur : l'écran du plan 2D est inchangé (créer/ouvrir/déplacer une épingle) ; la 3D montre les épingles. Commit — `git add -A && git commit -m "Épingles de tâches dans la vue 3D"` ; push ; **test GSM** : toucher une épingle 3D ouvre la fiche ; cocher une étape change la couleur dans la 3D.

---

## Self-Review

- **Couverture du spec :** éditeur murs/cloisons, aimantation, échelle 1 réglage (tâches 1–2) ; 3D orthographique, gestes, repli WebGL, chargement à la demande (3) ; pièces + surbrillance/estompage (4) ; objets (5) ; épingles de tâches (6) ; sauvegarde compatible (tâche 2, step 4) ; README (6). Les portes/fenêtres, étages empilés, IA et calques sont hors périmètre comme dans le spec.
- **Cohérence des types :** `Point`, `PlanSize`, `PlanModel`, `Box`, `Rotation` définis en tâches 1/3 et utilisés tels quels ensuite ; `EditorTab` s'étend tâche par tâche ; `View3D` gagne des props (`tasks`, `onOpenTask`) en tâche 6 seulement.
- **Review Focus :** 1 → tâches 1 et 3 ; 2 → tâche 1 ; 3 → tâche 3 (test `hasWebGL` + contrôle d'ouvertures répétées) ; 4 → tâche 4 ; 5 → tâche 2 step 4.
- **Limite connue :** le rendu WebGL et les gestes multi-doigts ne sont pas vérifiables dans le navigateur de test : ils le sont sur le GSM (étapes « test GSM »).
