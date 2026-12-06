# Rendu stylisé, déplacement d'objets et version PC — Plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (exécution native, une seule session). Étapes en cases à cocher.

**Goal:** légende cochable en 3D, objets déplaçables et aimantés, rendu stylisé (murs de devant abaissés, ombres, couleurs, portes/fenêtres, meubles composés), puis version PC.

**Architecture:** fonctions pures testées (`legend.ts`, `objects.ts`, `snap.ts`, `scene3d.ts`, `openings.ts`) ; l'interface (`ModelEditor`, `View3D`, `useZoomPan`) les appelle. Tout reste en % de l'image ; nouveaux champs de la maquette optionnels.

**Tech Stack:** React 19, TypeScript strict (`erasableSyntaxOnly`, pas d'enum), three.js 0.187 (import dynamique), Dexie, vitest (pur, environnement node), oxlint.

**Spec:** `docs/superpowers/specs/2026-12-06-rendu-stylise-design.md`

## Global Constraints
- Interface en français simple, tutoiement dans les messages à l'utilisateur ; gros boutons (≥ 44 px) sur GSM.
- Coordonnées en % de l'image ; conversions mètres via `toWorld` / `metersPerPixel`.
- Sauvegarde JSON version 1 inchangée ; champs ajoutés à `PlanModel` optionnels (`openings?`).
- Dimensions : `import type` pour les types ; pas d'enum ; `npx tsc -b`, `npx oxlint`, `npx vitest run`, `npm run build` verts avant chaque commit.
- Commits : `git -c user.name=nathanpuozzo -c user.email=24385168+nathanpuozzo@users.noreply.github.com`, message terminé par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` ; push sur `origin main` après les tâches 3, 6, 8 et 10 pour test GSM.

## Review Focus
- Déplacer un objet pendant un zoom/pincement ne doit pas le saisir (deux doigts = zoom).
- Un appui prolongé hors objet doit continuer à déplacer le plan normalement.
- Un objet aimanté ne doit pas « sauter » hors de portée ni sortir du plan.
- Anciennes maquettes sans `openings` ouvrent sans erreur.
- Réglages de légende invalides/absents dans `localStorage` → valeurs par défaut.

---

### Task 1: Légende cochable dans la 3D

**Files:** Create `src/model/legend.ts`, `src/model/legend.test.ts` ; Modify `src/model/View3D.tsx`, `src/index.css`.

**Interfaces:** Produces `interface LegendSettings { objectNames: boolean; taskPins: boolean; lowerFrontWalls: boolean }` · `DEFAULT_LEGEND` (`objectNames:false, taskPins:true, lowerFrontWalls:true`) · `loadLegend(storage?: Pick<Storage,'getItem'>): LegendSettings` · `saveLegend(s: LegendSettings, storage?: Pick<Storage,'setItem'>): void` (clé `petits-travaux-legende`).

- [ ] Test : `loadLegend` renvoie `DEFAULT_LEGEND` si rien / JSON invalide ; complète les clés manquantes ; `saveLegend` puis `loadLegend` redonne les mêmes valeurs (faux storage en mémoire).
- [ ] `npx vitest run src/model/legend.test.ts` → FAIL.
- [ ] Implémenter `legend.ts`. Dans `View3D` : état `legend`, bouton « Légende » (dans la barre du bas) ouvrant un panneau de cases à cocher (3 lignes de ≥ 44 px) ; `controls.setLabelsVisible(bool)` et `setPinsVisible(bool)` (propriété `visible` des sprites/épingles) ; `lowerFrontWalls` est stocké mais ne sert qu'à la tâche 4.
- [ ] `npx vitest run` → PASS ; navigateur : noms cachés par défaut, cochés → visibles ; commit « Légende de la vue 3D ».

### Task 2: Déplacer un objet (appui prolongé / souris)

**Files:** Modify `src/model/objects.ts`, `src/model/objects.test.ts`, `src/useZoomPan.ts`, `src/model/ModelEditor.tsx`, `src/index.css`.

**Interfaces:** Produces `moveObject(model: PlanModel, objectId: number, p: Point): PlanModel` (même objet si l'id est inconnu) · `useZoomPan(natW, natH, onTap?, grab?: { at(pos): boolean; drag(pos): void; drop(): void })` : sur toucher, appui ≥ 400 ms sans bouger (> 10 px annule) puis `grab.at(pos)` ; sur souris, `grab.at(pos)` dès l'appui ; si `at` renvoie vrai, les déplacements appellent `drag` (le plan ne bouge plus) et le relâchement `drop`. Un deuxième doigt annule la saisie.

- [ ] Tests `moveObject` : change x/y de l'objet visé seulement ; id inconnu → même objet.
- [ ] RED, puis implémenter `moveObject`.
- [ ] Implémenter la saisie dans `useZoomPan` (minuteur d'appui, état `grabbing`, annulation sur 2ᵉ doigt/mouvement) ; l'éditeur (onglet Objets seulement) : `at` = `objectAt` sous le doigt (sélectionne l'objet), `drag` = `setModel` local sans historique, `drop` = `commit` du modèle final (une seule entrée d'historique). Retour haptique léger `navigator.vibrate?.(15)` à la saisie.
- [ ] Navigateur : souris glisse un objet ; le plan ne bouge pas pendant ; Annuler ramène l'objet. Commit « Déplacer les objets ».

### Task 3: Aimantation des objets

**Files:** Create `src/model/snap.ts`, `src/model/snap.test.ts` ; Modify `src/model/ModelEditor.tsx`.

**Interfaces:** Produces `objectHalfExtents(type: ObjectType, rotation: number): { hx: number; hz: number }` (mètres ; rotations 90/270 échangent w et d) · `snapObject(args: { type: ObjectType; rotation: number; p: Point; walls: Wall[]; objects: ModelObject[]; ignoreId?: number; plan: PlanSize; model: PlanModel; radiusPx: number }): Point` (point en %, inchangé si rien à portée).

Règles : rayon en mètres = `radiusPx × metersPerPixel(plan, model.widthMeters)` ; murs horizontaux/verticaux (|écart| < 1 % de la longueur) : centre de l'objet à `mur ± (épaisseur/2 + demi-étendue)` si le recouvrement le long du mur est non nul ; autres objets (sauf `ignoreId`, et sauf supports pour un objet empilable) : adjacents (`±(ohx+hx)`), arêtes alignées (`±(ohx−hx)`), centres alignés ; on prend sur chaque axe le candidat le plus proche dans le rayon ; résultat borné à 0–100 %.

- [ ] Tests (plan 1000×500, 10 m) : objet près d'un mur vertical → collé à la face ; loin → inchangé ; deux candidats → le plus proche ; contre un autre objet (adjacent) ; arêtes alignées ; `ignoreId` ignore l'objet lui-même ; rotation 90° échange les demi-étendues ; mur en biais ignoré ; bornage 0–100 %.
- [ ] RED ; implémenter `snap.ts` ; brancher dans l'éditeur (placement d'un nouvel objet et `drag`).
- [ ] Navigateur : un lit lâché près d'un mur se colle ; commit « Aimantation des objets » ; push ; **test GSM** : légende, appui prolongé + glisser, aimantation.

### Task 4: Murs de devant abaissés

**Files:** Modify `src/model/scene3d.ts`, `src/model/scene3d.test.ts`, `src/model/View3D.tsx`.

**Interfaces:** Produces `FRONT_WALL_FACTOR = 0.15/2.5`-like via `frontWallScale(wall: Wall, plan: PlanSize, model: PlanModel, yaw: number): number` renvoyant `1` (mur entier) ou `LOWERED_WALL_HEIGHT / model.wallHeightMeters` (0,15 m) : un mur est « de devant » si son milieu est du côté de la caméra par rapport au centre de la maquette (produit scalaire avec la direction horizontale vers la caméra > 0,25 × demi-étendue) et si sa normale est à moins de 60° de cette direction.

- [ ] Tests : mur de devant selon `yaw` 0 ; même mur à `yaw = π` → entier ; mur perpendiculaire à la vue → entier ; mur du fond → entier.
- [ ] RED ; implémenter ; `View3D` : à chaque rendu, applique l'échelle verticale (et la position `y`) aux murs ; désactivable par `legend.lowerFrontWalls`.
- [ ] Navigateur : tourner la vue fait descendre/monter les murs de devant. Commit « Murs de devant abaissés ».

### Task 5: Ambiance (fond, lumière, ombres, sols)

**Files:** Modify `src/model/scene3d.ts`, `src/model/scene3d.test.ts`, `src/model/rooms.ts`, `src/model/View3D.tsx`.

**Interfaces:** Produces `floorColor(type: RoomType): string` (parquet chaud pour salon/chambre/couloir/autre ; carrelage clair pour cuisine/salle de bain/WC) · `STYLE` (constantes : fond `#f4ecdc`, murs `#f7f0e3`, arête haute `#ffffff`).

- [ ] Test `floorColor` : couleur distincte pour carrelage et parquet, valeurs hex valides.
- [ ] RED ; implémenter ; `View3D` : fond clair, lumière ambiante + directionnelle avec `castShadow`, `renderer.shadowMap.enabled`, murs/objets `castShadow`+`receiveShadow`, sols de pièces à `floorColor`, plan en transparence légère.
- [ ] Navigateur : captures avant/après. Commit « Ambiance claire et ombres ».

### Task 6: Modèle des portes et fenêtres

**Files:** Create `src/model/openings.ts`, `src/model/openings.test.ts` ; Modify `src/model/types.ts`, `src/model/scene3d.ts`, `src/model/View3D.tsx`.

**Interfaces:** `type OpeningKind = 'porte' | 'fenetre'` · `interface Opening { id: number; wallId: number; t: number; width: number; kind: OpeningKind }` (`t` 0–1 le long du mur, `width` en mètres) · `PlanModel.openings?: Opening[]` · `OPENING_SPECS: Record<OpeningKind,{label,width,sill,height}>` (porte 0,9×2,05 seuil 0 ; fenêtre 1,2×1,1 allège 0,9) · `addOpening(model, wallId, t, kind)` (id = `nextId`, `t` borné pour rester dans le mur) · `removeOpening(model, id)` · `openingAt(p: Point, model, plan, radiusPx): {wallId:number; t:number} | undefined` (projection sur le mur le plus proche) · `wallPieces(wall: Wall, openings: Opening[], plan, model): Box[]` (segments pleins + linteau / allège ; sans ouverture = comportement de `wallBox`).

- [ ] Tests : mur sans ouverture → 1 pièce identique à `wallBox` ; une porte au milieu → 2 segments pleins + 1 linteau, hauteur du linteau = `wallHeight − height` ; fenêtre → 2 segments + allège + linteau ; `addOpening` borne `t` ; ancienne maquette sans `openings` accepte `wallPieces`.
- [ ] RED ; implémenter ; `View3D` utilise `wallPieces` ; `addOpening` pris en charge dans `emptyModel`-compatible (champ optionnel).
- [ ] Commit « Portes et fenêtres dans le modèle et la 3D ».

### Task 7: Éditeur des portes et fenêtres

**Files:** Modify `src/model/ModelEditor.tsx`, `src/index.css`.

- [ ] Onglet « Ouvertures » : puces Porte / Fenêtre / 🗑 Supprimer ; un toucher près d'un mur place l'ouverture (`openingAt` + `addOpening`), un toucher sur une ouverture existante la sélectionne ; dessin 2D : trait épais clair sur le mur ; Annuler fonctionne.
- [ ] Navigateur : placer porte + fenêtre, vue 3D montre les ouvertures. Commit « Éditeur des ouvertures » ; push ; **test GSM**.

### Task 8: Meubles composés

**Files:** Modify `src/model/objects.ts`, `src/model/objects.test.ts`.

- [ ] Tests : TV = écran + pied (2 boîtes, écran plus haut que le pied) ; lit = base + matelas + 2 oreillers (≥ 3 boîtes) ; table basse = plateau + 4 pieds ; commode/meuble TV = corps + plateau ; chaque boîte reste dans l'empreinte `w × d` de l'objet ; `elevationOf` inchangé.
- [ ] RED ; implémenter dans `objectBoxes` ; commit « Meubles plus soignés » ; push ; **test GSM**.

### Task 9: Mise en page PC et haute résolution

**Files:** Modify `src/model/View3D.tsx`, `src/model/ModelEditor.tsx`, `src/index.css`, `src/model/scene3d.ts`, `src/model/scene3d.test.ts`.

**Interfaces:** Produces `pixelRatioFor(devicePixelRatio: number, isDesktop: boolean): number` (GSM : min(dpr,2) ; PC : min(dpr,3), au moins 1).

- [ ] Test `pixelRatioFor` (GSM 3→2, PC 3→3, PC 1→1).
- [ ] RED ; implémenter ; CSS `@media (min-width: 900px) and (pointer: fine)` : barre d'outils de l'éditeur et de la 3D en panneau latéral gauche (largeur 320 px), zone de plan/3D à droite, ombres plus fines (`shadow.mapSize` 4096).
- [ ] Navigateur en 1280×800 : mise en page correcte, GSM inchangé. Commit « Version PC : mise en page et résolution ».

### Task 10: PC — propriétés et clavier

**Files:** Modify `src/model/types.ts`, `src/model/objects.ts`, `src/model/objects.test.ts`, `src/model/ModelEditor.tsx`, `src/index.css`, `README.md`.

**Interfaces:** `Rotation` devient `number` (angle en degrés ; anciennes valeurs 0/90/180/270 valides) · `ModelObject.size?: { w?: number; d?: number; h?: number }` (surcharge en mètres) · `effectiveSize(obj): { w: number; d: number; h: number }` · `updateObject(model, id, patch: Partial<Pick<ModelObject,'x'|'y'|'rotation'|'size'>>): PlanModel` ; `objectBoxes`, `elevationOf`, `objectHalfExtents` utilisent `effectiveSize` et l'angle libre.

- [ ] Tests : `effectiveSize` surcharge partielle ; `updateObject` ; `objectBoxes` avec `size.w` double → boîte deux fois plus large ; rotation libre 45° (`rotY = −π/4`) ; `rotateObject` conserve +90 modulo 360.
- [ ] RED ; implémenter ; éditeur (écran PC) : panneau « Propriétés » (rotation en degrés, largeur/profondeur/hauteur en mètres) ; raccourcis `Suppr` (supprimer), `R` (tourner de 15°), `Ctrl+Z` (annuler), flèches (déplacer de 5 cm, `Maj` = 25 cm) ; README mis à jour.
- [ ] `npx vitest run && npm run build && npx oxlint` ; navigateur ; commit « Version PC : propriétés et raccourcis » ; push ; **test PC par l'utilisateur**.

---

## Auto-relecture
- Couverture du spec : légende (1), déplacement (2), aimantation (3), murs abaissés (4), ambiance (5), ouvertures (6–7), meubles (8), PC (9–10).
- Cohérence des types : `Rotation` généralisé en tâche 10 — les tâches 2–3 utilisent `number` pour `rotation` dans leurs signatures ; `legend.lowerFrontWalls` créé en tâche 1, consommé en tâche 4.
