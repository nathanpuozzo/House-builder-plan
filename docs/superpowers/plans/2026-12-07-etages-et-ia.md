# Étages empilés et maquette par l'IA — plan de travail

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Empiler un étage sur le rez dans la vue 3D, et remplir une maquette à partir de l'image du plan grâce à Claude (clé de l'utilisateur), corrigeable ensuite à la main.

**Architecture:** Fonctions pures testées dans `src/model/` (`floors.ts` pour les niveaux, `aiModel.ts` pour convertir la réponse de l'IA, `aiKey.ts` pour la clé) ; `aiCall.ts` fait l'appel avec le SDK officiel chargé à la demande ; `View3D` construit chaque niveau dans un groupe three.js décalé en hauteur ; l'éditeur reçoit le réglage d'étage et le bouton IA.

**Tech Stack:** React 19, TypeScript strict, Dexie 4, three.js 0.187, `@anthropic-ai/sdk` (nouvelle dépendance), vitest, oxlint, Vite 8.

**Spec:** `docs/superpowers/specs/2026-12-07-etages-et-ia-design.md`

## Global Constraints

- Français simple dans l'interface, tutoiement ; GSM d'abord, mise en page PC conservée.
- La clé n'est jamais dans IndexedDB, dans la sauvegarde, dans une URL ni dans les journaux ; rangée dans `localStorage` sous `petits-travaux:cle-ia`.
- Modèle `claude-opus-5-5`, `output_config.effort: "high"`, streaming + `finalMessage()`, sortie structurée `output_config.format` (schéma JSON), `fallbacks: "default"` avec la bêta `server-side-fallback-2026-07-01`, `dangerouslyAllowBrowser: true`, SDK en `import()` dynamique.
- Un appel IA raté ne modifie rien ; une proposition réussie = un seul pas d'historique (« Annuler » la retire).
- Format de sauvegarde inchangé (version 1) ; pas de nouvelle version Dexie (`floorOf` non indexé).
- Bornes : largeur maison IA 4–40 m ; ouvertures 0,4–6 m ; tailles d'objets 0,2–8 m ; rotation 0–360 ; dalle d'étage 0,2 m.
- Commits avec `git -c user.name=nathanpuozzo -c user.email=24385168+nathanpuozzo@users.noreply.github.com`, message terminé par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` ; travail sur `main`, push après les tâches 3 et 6 pour les tests GSM.

## Review Focus

1. Deux plans déclarés « étage au-dessus » du même rez : la pile doit rester déterministe (le plus ancien gagne) et ne pas planter.
2. Réponse IA avec des murs hors image, des pièces de 2 coins ou des ouvertures sur un mur retiré : tout doit être filtré sans exception.
3. Lien d'étage vers un plan supprimé ou formant une boucle : le plan redevient une base, la 3D s'affiche.
4. Clé fausse, pas de réseau, arrêt en cours d'appel : message clair, maquette intacte, bouton de nouveau utilisable.
5. Étage sans murs mais rez avec murs (ou l'inverse) : la 3D s'ouvre quand même et montre ce qui existe.

---

### Task 1: Niveaux et pile d'étages (fonctions pures)

**Files:** Create `src/model/floors.ts`, `src/model/floors.test.ts`. Modify `src/db.ts` (champ `Plan.floorOf?: number`, commentaire en français).

**Interfaces:**
- Produces: `type FloorPlan = Pick<Plan, 'id' | 'name' | 'width' | 'height' | 'model' | 'floorOf' | 'createdAt'>`
- `levelOf(plans: FloorPlan[], planId: number): number` — 0 pour une base ; chaîne coupée par boucle ou plan manquant.
- `stackOf(plans: FloorPlan[], planId: number): FloorPlan[]` — de la base vers le haut ; au-dessus d'un niveau, le plan le plus ancien (`createdAt`) qui le désigne.
- `canStackOn(plans: FloorPlan[], planId: number, belowId: number): boolean` — faux si `belowId === planId` ou si `belowId` est déjà au-dessus de `planId`.
- `stackLevels(stack: FloorPlan[]): { plan: FloorPlan; size: PlanSize; model: PlanModel; offsetY: number }[]` — `size` et `model.widthMeters` repris de la base ; `offsetY` = somme des `wallHeightMeters` des niveaux en dessous (maquette vide → `DEFAULT_WALL_HEIGHT_METERS`).

- [ ] **Step 1: tests** — `levelOf` : base 0, étage 1, boucle 1↔2 → 0 pour les deux sans boucle infinie, `floorOf` vers id absent → 0 · `stackOf` : depuis le rez ou l'étage → `[rez, étage]` ; deux étages sur le même rez → le plus ancien seul · `canStackOn` : soi-même faux, cycle faux, autre plan vrai · `stackLevels` : étage `offsetY` = 2,5 ; `widthMeters` de l'étage = celui du rez (12 vs 8 → 12) ; `size` = celle du rez.
- [ ] **Step 2:** `npx vitest run src/model/floors.test.ts` → Expected: FAIL (module absent).
- [ ] **Step 3:** implémenter `floors.ts` (parcours avec ensemble de visités pour les boucles).
- [ ] **Step 4:** `npx vitest run` → Expected: PASS, toute la suite.
- [ ] **Step 5:** commit « Étages : niveaux et pile ».

### Task 2: Réglage « Étage au-dessus de » dans l'éditeur

**Files:** Modify `src/model/store.ts`, `src/model/ModelEditor.tsx`, `src/index.css`.

**Interfaces:**
- Consumes: `canStackOn`, `stackOf` (Task 1).
- Produces: `saveFloorOf(planId: number, belowId: number | undefined): Promise<void>` — écrit `floorOf` (ou le retire) ; quand `belowId` est donné et que la base a une maquette, copie son `widthMeters` dans la maquette du plan.

- [ ] **Step 1:** `saveFloorOf` dans `store.ts` (Dexie, transaction `plans`). Pas de test unitaire (IndexedDB) : vérifié au navigateur.
- [ ] **Step 2:** éditeur, onglet Murs : charger les autres plans (`db.plans.toArray()` à l'ouverture) ; puces « Étage au-dessus de : Aucun / <noms autorisés par canStackOn> » ; après choix, recharger le plan pour mettre à jour la maquette affichée (largeur).
- [ ] **Step 3:** si le plan est un étage lié, remplacer les puces de largeur par « Largeur reprise de <nom de la base> ».
- [ ] **Step 4:** `npx tsc -b && npx oxlint && npx vitest run` → Expected: 0 erreur, PASS. Navigateur (port 5173) : créer un 2ᵉ plan, le lier au rez, vérifier `floorOf` et `widthMeters` dans IndexedDB.
- [ ] **Step 5:** commit « Étages : réglage dans l'éditeur ».

### Task 3: Vue 3D empilée

**Files:** Modify `src/model/View3D.tsx`, `src/PlanViewer.tsx`, `src/index.css`, `src/model/scene3d.ts` (+ test), `src/model/scene3d.test.ts`.

**Interfaces:**
- Consumes: `stackOf`, `stackLevels` (Task 1).
- Produces: `View3D` prend `levels: ReturnType<typeof stackLevels>` et `planId` (le plan ouvert) au lieu de lire seulement `plan.model` ; `pinPosition(p, plan, model, offsetY = 0)` ajoute `offsetY` à `y`.

- [ ] **Step 1: test** `pinPosition` avec `offsetY = 2.5` → `y = wallHeight + 0.3 + 2.5`. RED, puis implémenter, GREEN.
- [ ] **Step 2:** `PlanViewer` charge tous les plans (requête Dexie à l'ouverture de la 3D), calcule `stackLevels(stackOf(plans, plan.id))`, passe `levels`.
- [ ] **Step 3:** `View3D` : construire chaque niveau (sol image, murs, pièces, objets, étiquettes) dans un `THREE.Group` à `position.y = offsetY` ; pour les niveaux > 0, sols de pièces en dalles de 0,2 m (dessus à `offsetY`). La caméra et le soleil se calent sur la base ; la cible de la caméra monte de la moitié de la hauteur totale.
- [ ] **Step 4:** boutons de niveau (nom de chaque plan + « Tout »), affichés seulement si la pile a plus d'un niveau ; niveau choisi en couleurs, niveaux dessous en matériaux gris translucides (opacité 0,35, sans ombre portée), niveaux au-dessus cachés ; départ = niveau du plan ouvert. Épingles : tâches du plan ouvert si son niveau est visible en couleurs. Liste des pièces (surbrillance) : celles du niveau choisi.
- [ ] **Step 5:** 3D affichée dès qu'un niveau de la pile a des murs.
- [ ] **Step 6:** `npx tsc -b && npx oxlint && npx vitest run && npm run build` → Expected: OK. Navigateur 390×844 puis 1280×800 : rez seul inchangé ; pile rez + étage (quelques murs tracés à la main) avec les 3 boutons ; remettre `resize_window preset desktop`.
- [ ] **Step 7:** commit « Étages empilés dans la vue 3D » ; push ; **test GSM par l'utilisateur**.

### Task 4: Clé IA et panneau

**Files:** Create `src/model/aiKey.ts`, `src/model/aiKey.test.ts`, `src/model/AiPanel.tsx`. Modify `src/index.css`.

**Interfaces:**
- Produces: `loadAiKey(storage?): string | undefined`, `saveAiKey(key: string, storage?): void` (espaces retirés ; vide → efface), `clearAiKey(storage?): void`, `maskKey(key: string): string` (`"••••" + 4 derniers caractères`) — même style d'injection de `storage` que `legend.ts`.
- `AiPanel({ onClose }: { onClose: () => void })` : explication en 4 points (console Anthropic, crédit, clé, limite de dépense), champ `type="password"`, « Enregistrer », « Effacer la clé », clé actuelle masquée.

- [ ] **Step 1: tests** : enregistrer puis lire ; espaces retirés ; chaîne vide efface ; `clearAiKey` ; `maskKey("sk-ant-abcd1234") === "••••1234"` ; stockage absent → `undefined` sans erreur.
- [ ] **Step 2:** RED → implémenter → GREEN (`npx vitest run`).
- [ ] **Step 3:** `AiPanel` + styles (panneau en bas sur GSM, dans la colonne gauche sur PC).
- [ ] **Step 4:** commit « IA : clé et panneau ».

### Task 5: Réponse de l'IA → maquette (fonction pure)

**Files:** Create `src/model/aiModel.ts`, `src/model/aiModel.test.ts`.

**Interfaces:**
- Produces: `AI_SCHEMA` (objet de schéma JSON, `additionalProperties: false`, tout `required`) décrivant `{ widthMeters: number, walls: {x1,y1,x2,y2,kind}[], rooms: {name,type,points:{x,y}[]}[], openings: {wall:number,t,width,kind}[], objects: {type,x,y,rotation,w,d}[] }` avec les `enum` des types de l'appli ; `type AiResponse` correspondant.
- `modelFromAi(r: AiResponse, opts: { widthMeters?: number }): PlanModel` — règles du spec (bornes, murs < 0,5 % retirés, extrémités < 1 % fusionnées, pièces < 3 coins retirées, type de pièce inconnu → `autre`, ouverture sur indice de mur invalide ou retiré → retirée, objet de type inconnu → retiré, rotation normalisée, tailles bornées, `widthMeters` imposé par `opts` sinon IA bornée 4–40, hauteur 2,5, ids depuis 1, `nextId` cohérent).
- `AI_PROMPT: string` — consigne en français (coordonnées en % 0–100, x à droite, y en bas ; listes fermées ; lire les cotes ; seulement ce qui est visible ; meubles dessinés uniquement).

- [ ] **Step 1: tests** couvrant chaque règle ci-dessus, dont : extrémités 10,0/10,5 fusionnées ; ouverture sur mur filtré retirée ; `opts.widthMeters = 12` l'emporte sur 30 ; 55 → 40 ; ids uniques et `nextId = max + 1`.
- [ ] **Step 2:** RED → implémenter → GREEN.
- [ ] **Step 3:** commit « IA : conversion de la réponse en maquette ».

### Task 6: Appel à Claude et bouton dans l'éditeur

**Files:** Create `src/model/aiCall.ts`, `src/model/aiCall.test.ts`. Modify `package.json` (`npm install @anthropic-ai/sdk`), `src/model/ModelEditor.tsx`, `src/index.css`.

**Interfaces:**
- Consumes: `loadAiKey` (Task 4), `AI_SCHEMA`, `AI_PROMPT`, `modelFromAi` (Task 5), `stackOf`/`floorOf` (Tasks 1–2).
- Produces: `type AiErrorKind = 'reseau' | 'cle' | 'credit' | 'trop' | 'refus' | 'illisible' | 'arret'` ; `AI_ERROR_MESSAGES: Record<AiErrorKind, string>` ; `askAiForModel(image: Blob, key: string, signal: AbortSignal): Promise<AiResponse>` qui lève `AiError { kind }` (classes typées du SDK → `kind`, jamais de comparaison de texte).

- [ ] **Step 1:** lire `typescript/claude-api/README.md` et `streaming.md` du skill claude-api ; installer le SDK ; vérifier dans les types installés `fallbacks`, `output_config.format` et `betas` sur `client.beta.messages.stream` (si absent : Ruling au registre).
- [ ] **Step 2: test** : chaque `AiErrorKind` a un message non vide ; `parseAiText` (JSON → `AiResponse`, texte invalide → `AiError('illisible')`). RED → implémenter → GREEN.
- [ ] **Step 3:** éditeur : bouton « ✨ Créer avec l'IA » (barre avec Annuler, tous onglets) ; sans clé → `AiPanel` ; maquette non vide → `confirmDialog` ; pendant l'appel : bandeau « L'IA regarde ton plan… (jusqu'à 1 à 2 minutes) » + « Arrêter » ; succès → `commit(modelFromAi(r, { widthMeters: base?.model?.widthMeters }))` + message de vérification ; échec → message, rien d'autre. Lien « Clé IA » pour rouvrir le panneau.
- [ ] **Step 4:** `npx tsc -b && npx oxlint && npx vitest run && npm run build` → Expected: OK ; le SDK est dans un morceau séparé du build. Navigateur : sans clé → panneau ; clé factice `test-invalide` → message « Clé refusée… », maquette intacte. Ne jamais saisir de vraie clé.
- [ ] **Step 5:** README (étages, IA, clé, coût, nouveaux fichiers) ; commit « IA : créer la maquette depuis l'image » ; push ; **test par l'utilisateur avec sa clé** (étage puis correction).
