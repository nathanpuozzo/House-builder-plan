# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Un seul utilisateur : le propriétaire d'une maison en travaux, débutant en bricolage et en informatique, qui parle français. Il construit ses plans et la maquette 3D de la maison tranquillement à la table, sur PC. Sur le chantier, avec son GSM, il ne fait que consulter et mettre à jour les épingles (tâches) posées sur le plan : l'écran est trop petit pour construire.

## Product Purpose
« Atelier Maison » (ancien nom : Petits travaux) est une appli installable (PWA) pour suivre les travaux de la maison et du jardin : un plan de la maison, des épingles de tâches avec étapes et photos, une maquette 3D isométrique générée ou dessinée à partir du plan, et des guides IA. Les données restent sur l'appareil. Réussite : pratique d'abord (retrouver et mettre à jour une tâche en quelques touches), agréable ensuite (plaisir de l'ouvrir, aperçu fidèle de la maison).

## Positioning
Pas un outil de chantier générique : un carnet de bord posé directement sur le plan et la 3D de sa propre maison, sans compte ni serveur, avec une IA qui aide à passer du plan à la maquette et à préparer chaque tâche.

## Operating Context
- PC, au calme, à la table : import du plan (image), murs, pièces, objets, ouvertures, étages, 3D, légende, couleurs des pièces.
- GSM, sur place : ouvrir un plan, voir la 3D, toucher une épingle, cocher des étapes, ajouter des photos.
- Hors ligne : l'appli s'installe et fonctionne sans réseau, sauf les appels IA et YouTube.

## Capabilities and Constraints
- Données dans le navigateur (IndexedDB), sauvegarde manuelle en fichier `.json`; aucune donnée n'est envoyée ailleurs sauf appels IA/YouTube demandés.
- Clés Claude (Anthropic) et YouTube gardées uniquement dans le navigateur, jamais dans les sauvegardes, jamais saisies par l'assistant.
- Vocabulaire : plan, épingle, tâche, étape, pièce, objet, ouverture, calque/légende, maquette, étage.
- Stack : React 19, TypeScript, Vite, vite-plugin-pwa, Dexie, three.js ; déploiement GitHub Pages à chaque push sur `main`.
- Tout le texte est en français simple, tutoiement.
- Idées futures non décidées : calques électriques, aide sur photo, projection du résultat par génération d'image (Gemini).

## Brand Commitments
Nom « Atelier Maison ». Logo : petite maison moderne isométrique (bois, blanc, toit bleu nuit). Palette orange sur fond clair, vue 3D isométrique douce (intérieur clair). À préserver tant que non remis en cause.

## Evidence on Hand
Le vrai plan de la maison de l'utilisateur et ses épingles servent de données de test. Pas de témoignages ni de chiffres externes : n'en pas inventer.

## Product Principles
1. Le plan et la maison sont le héros ; l'interface s'efface autour.
2. Sur GSM : consulter et agir sur les épingles, rien de plus ; sur PC : construire.
3. Une seule action claire à la fois, gros boutons tactiles, texte simple.
4. Les données de l'utilisateur lui appartiennent : locales, exportables, jamais perdues.
5. Pratique d'abord, plaisir ensuite : jamais de décor qui ralentit une tâche.

## Accessibility & Inclusion
Utilisateur débutant : libellés en français simple, pas de jargon. Cibles tactiles confortables sur GSM, bon contraste. Niveau de conformité formel non précisé.
