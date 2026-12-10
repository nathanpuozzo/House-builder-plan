# Guide lisible et vidéos YouTube Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Montrer le guide IA sur sa propre page avec des rubriques à dérouler, et proposer de vraies vidéos YouTube très vues.

**Architecture:** La logique YouTube (requêtes, lecture, classement, erreurs) va dans `src/model/youtube.ts`, avec `fetch` injectable pour les tests. La page du guide va dans `src/GuidePage.tsx` ; `src/GuideSection.tsx` ne garde que le bouton qui l'ouvre. Les rubriques sont des `<details>` natifs.

**Tech Stack:** React 19, TypeScript, Dexie 4, vitest, YouTube Data API v3.

**Spec:** `docs/superpowers/specs/2026-12-10-guide-lisible-videos-design.md`

## Global Constraints

- Textes de l'appli en français, avec « tu ».
- Clé YouTube : `localStorage` seulement (`petits-travaux:cle-youtube`), envoyée dans l'en-tête `X-goog-api-key`, jamais dans une URL, une tâche ou une sauvegarde.
- Liens et miniatures construits uniquement à partir d'un identifiant vidéo valide (`^[A-Za-z0-9_-]{11}$`).
- 5 recherches au plus par demande, 5 résultats par recherche, `relevanceLanguage=fr`, `type=video`.
- Vidéos enregistrées ignorées après 30 jours.
- Pas de nouvelle dépendance ni de nouvelle version Dexie. Ne jamais saisir de vraie clé pendant les tests.

## Review Focus

1. Guide créé avant ce changement (sans `assumptions` ni `checks`) → s'affiche sans erreur (vérification navigateur, tâche 3).
2. Clé YouTube fausse, quota épuisé ou pas d'internet → message clair, vidéos et guide intacts (tests tâche 2).
3. Recherches sans aucun résultat → « Aucune vidéo trouvée », pas de liste vide muette (test tâche 2, interface tâche 3).
4. « Refaire le guide » → les anciennes vidéos disparaissent avec l'ancien guide (vérification navigateur, tâche 3).
5. Retour du téléphone depuis la page du guide → revient à la fiche, pas à la liste des plans ; la boîte de confirmation passe au-dessus de la page (vérification navigateur, tâche 3).

---

### Task 1: Guide à analyse courte

**Files:**
- Modify: `src/model/guide.ts`, `src/model/guide.test.ts`

**Interfaces:**
- Produces: `Guide.assumptions?: string[]`, `Guide.checks?: string[]`, `Guide.videos?: Video[]`, `Guide.videosAt?: number` ; `interface Video { id: string; title: string; channel: string; views: number }` (exporté par `guide.ts`).

- [ ] **Step 1: Tests qui échouent** — ajouter `assumptions: ['Cloison non porteuse']` et `checks: ['Câbles']` à `OK`, puis :

```ts
it('lit les hypothèses et les vérifications', () => {
  const g = parseGuideText(JSON.stringify(OK), '', 0)
  expect(g.assumptions).toEqual(['Cloison non porteuse'])
  expect(g.checks).toEqual(['Câbles'])
})
it('demande un résumé court', () => {
  expect(buildGuidePrompt({ title: 't', description: '', context: '' }, 0)).toContain('2 ou 3 phrases')
  expect(GUIDE_SCHEMA.required).toEqual(expect.arrayContaining(['assumptions', 'checks']))
})
```

- [ ] **Step 2:** Run `npx vitest run src/model/guide.test.ts` — Expected: FAIL.
- [ ] **Step 3:** Ajouter les deux listes au type, au schéma et à `parseGuideText` ; consigne : `summary` en 2 ou 3 phrases, hypothèses dans `assumptions`, vérifications avant de commencer dans `checks`, une idée courte par élément.
- [ ] **Step 4:** Run `npm test` — Expected: PASS.
- [ ] **Step 5:** Commit « Guide IA : résumé court, hypothèses et vérifications ».

### Task 2: Vidéos YouTube

**Files:**
- Create: `src/model/youtube.ts`, `src/model/youtube.test.ts`, `src/model/youtubeKey.ts`
- Modify: `src/model/aiKey.ts` (les fonctions de stockage deviennent réutilisables : `keyStore(name: string)` retourne `{ load, save, clear }` ; `loadAiKey`, `saveAiKey`, `clearAiKey` gardent leurs signatures)

**Interfaces:**
- Consumes: `Video` (tâche 1).
- Produces:
  - `youtubeKey = keyStore('petits-travaux:cle-youtube')`
  - `findVideos(queries: string[], key: string, fetcher?: typeof fetch): Promise<Video[]>`
  - `class YoutubeError extends Error { kind: 'cle' | 'quota' | 'reseau' }` avec messages en français
  - `watchUrl(id: string): string`, `thumbUrl(id: string): string` (`https://i.ytimg.com/vi/<id>/mqdefault.jpg`)
  - `formatViews(n: number): string` (`950 vues`, `12 k vues`, `1,2 M vues`)
  - `freshVideos(videos: Video[] | undefined, at: number | undefined, now: number): Video[] | undefined`

Déroulé de `findVideos` : pour chaque recherche, `GET https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=5&relevanceLanguage=fr&safeSearch=moderate&q=…` (on ne garde que `items[].id.videoId`) ; puis un seul `GET …/videos?part=snippet,statistics&id=a,b,…` (titre, `channelTitle`, `statistics.viewCount` qui est une chaîne). Pour chaque recherche, la vidéo la plus vue parmi ses résultats et pas encore prise ; liste finale triée par vues décroissantes. Erreurs : statut 429 ou `error.errors[0].reason` contenant `quota` ou `rateLimit` → `quota` ; sinon 400, 401, 403 → `cle` ; sinon ou `fetch` rejeté → `reseau`.

- [ ] **Step 1: Tests qui échouent** (avec un faux `fetcher` qui répond selon l'URL) :
  - `findVideos(['a','b'])` : recherche a → [V1, V2], b → [V2, V3] ; vues V1=10, V2=500, V3=20 → résultat `[V2, V3]`.
  - la clé est dans l'en-tête `X-goog-api-key` et dans aucune URL ;
  - identifiant invalide (`'x" onload'`) ignoré ;
  - aucune réponse → `[]`, sans appel à `/videos` ;
  - réponses 400 → `cle`, 403 `quotaExceeded` → `quota`, 500 → `reseau`, `fetch` rejeté → `reseau` ;
  - `formatViews(950)='950 vues'`, `formatViews(12400)='12 k vues'`, `formatViews(1230000)='1,2 M vues'` ;
  - `freshVideos` : 29 jours → la liste ; 31 jours → `undefined`.
- [ ] **Step 2:** Run `npx vitest run src/model/youtube.test.ts` — Expected: FAIL.
- [ ] **Step 3:** Écrire `youtube.ts`, `youtubeKey.ts`, refactorer `aiKey.ts`.
- [ ] **Step 4:** Run `npm test` — Expected: PASS (dont les tests existants de `aiKey`).
- [ ] **Step 5:** Commit « Vidéos YouTube : recherche, classement, clé ».

### Task 3: La page du guide

**Files:**
- Create: `src/GuidePage.tsx`, `src/GuideVideos.tsx`, `src/YoutubePanel.tsx`
- Modify: `src/GuideSection.tsx`, `src/index.css`

**Interfaces:**
- Consumes: tout ce qui précède ; `useBackButton`, `guideRun`/`startGuideRun`/`stopGuideRun`.
- Produces: `GuidePage({ taskId, title, description, onClose })` ; `GuideSection` garde sa signature.

- [ ] **Step 1:** `GuideSection` = bouton « 🛠 Guide IA » (✓ ou ⏳) qui ouvre `GuidePage`. `GuidePage` reprend tout le reste (création, arrêt, erreurs, clé IA, ajout des étapes, refaire, supprimer), en page fixe avec « ← Retour » et le titre de la tâche.
- [ ] **Step 2:** Rubriques `<details>` fermées, titres de la spec avec le nombre d'éléments. Pour un guide sans `assumptions`/`checks`, la rubrique correspondante est masquée.
- [ ] **Step 3:** `GuideVideos` : sans clé → liens de recherche + « Ajouter une clé YouTube » (`YoutubePanel`, avec le mode d'emploi : projet sur console.cloud.google.com, activer « YouTube Data API v3 », Identifiants → Créer une clé API, la restreindre au site `https://nathanpuozzo.github.io/*` et à cette API) ; avec clé → « Trouver les vidéos », liste (miniature, titre, chaîne, vues), « Actualiser », « Aucune vidéo trouvée », lien « Clé YouTube ». Résultat enregistré dans `guide.videos` / `guide.videosAt`, seulement si le guide n'a pas été remplacé entre-temps (`createdAt` identique).
- [ ] **Step 4:** Run `npm run build`, `npm test`, `npm run lint` — Expected: aucune erreur ni nouvel avertissement.
- [ ] **Step 5:** Navigateur, à 375 px puis en large, avec un guide fictif et un `fetch` simulé : points 1, 3, 4 et 5 du Review Focus ; aucun débordement horizontal ; avec une fausse clé et le vrai `fetch`, le message « clé refusée » apparaît (prouve que le navigateur peut appeler Google). Effacer la fausse clé et les données de test.
- [ ] **Step 6:** Commit « Guide IA : page à rubriques et vidéos ».

## Après le plan

Relecture de l'ensemble, puis `git push` seulement après accord. Test par l'utilisateur : créer sa clé YouTube (lui seul), toucher « Trouver les vidéos » sur le guide existant.
