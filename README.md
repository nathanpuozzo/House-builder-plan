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

## Idées pour plus tard

Guides générés par IA, aide à partir d'une photo, vidéos YouTube, vue isométrique, calques (électricité).
