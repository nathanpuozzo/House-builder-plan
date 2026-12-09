# Éditeur GSM allégé Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (native). Steps use checkbox syntax.

**Goal:** Sur GSM, l'éditeur « Murs et pièces » laisse ~70 % de l'écran au plan : onglets et une seule rangée d'outils en bas, réglages rares dans une feuille « ⋯ ». PC inchangé.

**Architecture:** On réordonne le JSX de `ModelEditor.tsx` en blocs (barre du haut, feuille Réglages, plan, consigne, outils, onglets) et la mise en page se fait en CSS : colonne flex sur GSM, grille existante sur PC avec `order` pour garder l'ordre actuel du panneau gauche. Seule logique pure nouvelle : quand afficher le nom d'un meuble sur le plan 2D.

**Tech Stack:** React 19, TypeScript strict, CSS, vitest, oxlint.

**Spec:** `docs/superpowers/specs/2026-12-09-editeur-gsm-design.md`

## Global Constraints

- GSM = tout écran sauf `@media (min-width: 900px) and (pointer: fine)` ; PC garde le panneau gauche de 340 px.
- Cibles tactiles ≥ 48 px sur GSM (44 px sur PC) ; textes en français simple, tutoiement.
- Aucune fonction retirée ; aucun changement du modèle de données ni de la vue 3D.
- Commits : `git -c user.name=nathanpuozzo -c user.email=24385168+nathanpuozzo@users.noreply.github.com`, message terminé par `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Vérifier avec `npx tsc -b && npx oxlint && npx vitest run && npm run build`, puis navigateur à 390×844 **et** 1280×800 ; `resize_window preset desktop` après les tests.

## Review Focus

- Un objet / une ouverture choisi sur GSM : sa ligne de réglages reste atteignable sans cacher le plan (test navigateur).
- Étage (onglet Calage visible) : les 5 onglets tiennent ou défilent sans être coupés.
- Pendant l'appel IA : bandeau « Arrêter » visible même feuille fermée.
- PC : les réglages restent visibles en permanence dans le panneau.
- Rotation / petit écran paysage : le plan reste visible (hauteur min.).

---

### Task 1: Quand afficher le nom d'un meuble (2D)

**Files:** Create `src/model/labels.ts`, `src/model/labels.test.ts`.

**Interfaces:**
- Produces: `showObjectLabel(args: { selected: boolean; zoom: number }): boolean` — vrai si l'objet est touché ou si `zoom >= 2`.

- [ ] **Step 1: tests** : `{selected:true, zoom:1}` → vrai ; `{selected:false, zoom:1}` → faux ; `{selected:false, zoom:1.99}` → faux ; `{selected:false, zoom:2}` → vrai.
- [ ] **Step 2:** RED (`npx vitest run src/model/labels.test.ts`), implémenter, GREEN.
- [ ] **Step 3:** dans `ModelEditor.tsx`, n'afficher le `<span>` du nom d'un objet que si `showObjectLabel({ selected: o.id === selectedObj, zoom: view.k })`.
- [ ] **Step 4:** commit « Éditeur : noms des meubles au zoom ou au toucher ».

### Task 2: Mise en page GSM (barre fine, plan, outils et onglets en bas, feuille Réglages)

**Files:** Modify `src/model/ModelEditor.tsx`, `src/ZoomBar.tsx`, `src/index.css`.

**Interfaces:**
- Consumes: `AiPanel`, `createWithAi`, `aiBusy`, `aiMessage`, `aiPanel` déjà dans `ModelEditor.tsx`.
- Produces: `ZoomBar` accepte `floating?: boolean` (rend `<div className="zoom-float">` avec − / ⌖ / ＋ compacts au lieu de la `viewer-bar`).

- [ ] **Step 1:** état `settingsOpen` ; barre du haut `viewer-bar editor-top` = `← Fermer` · titre · `✨ IA` (désactivé si `aiBusy`, appelle `createWithAi`) · `⋯` (bascule `settingsOpen`, `aria-label="Réglages"`).
- [ ] **Step 2:** feuille Réglages (`div.settings-sheet`, rendue si `settingsOpen`, fermée aussi par un fond `div.sheet-backdrop` cliquable) contenant : largeur de maison (ou « Largeur reprise de… »), « Étage au-dessus de », bouton « Clé IA » (ouvre `AiPanel`). Ces blocs sortent de l'onglet Murs. Sur PC elle est affichée en permanence (CSS) et sans fond ni bouton ⋯.
- [ ] **Step 3:** réordonner le JSX du composant en : barre du haut · bandeau IA (`ai-banner` avec « Arrêter », message de résultat, `AiPanel`) · `viewer-area` (avec `<ZoomBar floating …/>` dedans, plus de ZoomBar final) · `viewer-hint` · `editor-tools` (une rangée de l'onglet courant ; « ↩ Annuler » toujours en premier) · `chips tabs editor-tabs` (Murs · Pièces · Objets · Ouvertures · Calage si étage), le tout dans `div.viewer.editor`.
- [ ] **Step 4:** CSS GSM : `.editor` colonne plein écran ; `.viewer-area` `flex:1; min-height:40vh` ; `.editor-tools .chips` en `flex-wrap: nowrap; overflow-x:auto` ; `.editor-tabs` collée en bas avec `padding-bottom: env(safe-area-inset-bottom)` ; `.settings-sheet` feuille en bas (au-dessus des onglets) ; `.zoom-float` en bas à droite du plan, boutons 48 px. CSS PC (dans le media existant) : `order` pour garder l'ordre barre → onglets → IA → réglages (visibles) → outils → consigne, `.zoom-float` en haut à droite du plan, `.sheet-backdrop` et bouton ⋯ masqués.
- [ ] **Step 5:** Pièces : la liste « 🗑 nom » passe dans la même rangée défilante que « ↩ point » / « ✓ Terminer » (pas de rangée en plus). Calage : flèches 10 cm et 1 m sur une seule rangée défilante avec « Remettre à zéro ».
- [ ] **Step 6:** `npx tsc -b && npx oxlint && npx vitest run && npm run build` → OK ; navigateur 390×844 : plan ≥ 60 % de la hauteur sur chaque onglet, feuille ⋯ s'ouvre/se ferme, ✨ IA sans clé ouvre le panneau, onglet Calage atteignable ; 1280×800 : panneau gauche complet avec réglages visibles.
- [ ] **Step 7:** commit « Éditeur : interface GSM allégée ».

### Task 3: Objet ou ouverture choisi, compact

**Files:** Modify `src/model/ModelEditor.tsx`, `src/index.css`.

- [ ] **Step 1:** la ligne de réglages d'un objet choisi (rotation ↻, taille, supprimer) et celle d'une ouverture (largeur, supprimer) tiennent sur **une rangée défilante** dans `editor-tools`, sous la rangée d'outils de l'onglet, sans texte d'aide long (les conseils clavier restent `pc-only`).
- [ ] **Step 2:** navigateur 390×844 : choisir un meuble puis une porte → le plan garde ≥ 55 % de la hauteur ; tous les boutons restent atteignables en défilant.
- [ ] **Step 3:** README (une ligne sur l'éditeur GSM : onglets en bas, ⋯ Réglages) ; `npx tsc -b && npx oxlint && npx vitest run && npm run build` ; commit « Éditeur : réglages d'objet compacts » ; push ; **test par l'utilisateur sur son GSM**.
