# Guides IA sur les tâches

## Pourquoi
Sur son chantier, l'utilisateur (bricoleur débutant) doit adapter un tutoriel générique à sa situation réelle : ex. poser un bâti de porte entre salle de bain et buanderie, dans un mur en briques creuses (alors que la vidéo montre du bloc béton). Il veut, sur une tâche : le matériel à acheter, les outils, les étapes adaptées à son support, les pièges et quand appeler un pro, et des vidéos de petits bricoleurs en français.

## Objectifs
- Bouton « 🛠 Guide IA » dans la fiche d'une tâche, avec ou sans photo, plus une phrase de contexte libre.
- Résultat structuré, gardé dans la tâche, relisible hors appel (le téléphone garde le guide).
- Réutilise la clé Anthropic existante (`loadAiKey`) et la gestion d'erreurs de `aiCall.ts`.

## Non-objectifs
Pas de recherche web, pas de chat, pas de vraies URL de vidéos générées par l'IA (elle les inventerait). Pas de serveur.

## Approches
1. **Un appel, un guide + liens de recherche YouTube (retenue par l'utilisateur).**
2. Idem avec outil de recherche web : plus riche mais plus cher, plus lent, liens périmés possibles — écarté pour l'instant.
3. Discussion libre par tâche : plus lourd à construire — écarté.

## Design
- **Données** : `Task.guide?: Guide` (champ non indexé, pas de nouvelle version Dexie), inclus tel quel dans la sauvegarde. `Guide = { createdAt, context, summary, materials: {name, quantity, note}[], tools: string[], steps: string[], warnings: string[], proAdvice: string, videoSearches: string[] }`.
- **Appel** : `claude-opus-5-5`, sortie structurée (JSON schema), même client que `aiCall.ts` (SDK chargé à la demande, `dangerouslyAllowBrowser`). Entrées : titre, description, nom de la pièce si la tâche est dans une pièce de la maquette, contexte saisi, et jusqu'à 2 photos de la tâche (case « Joindre les photos », cochée par défaut). Consigne en français : adapter au support décrit/visible, nommer le matériel précis (ex. fixations pour briques creuses), quantités estimées, dire clairement les hypothèses faites, ne rien inventer, signaler quand faire appel à un pro (électricité, gaz, structure).
- **Vidéos** : l'IA renvoie 3 à 5 requêtes de recherche françaises ; l'appli les transforme en liens `https://www.youtube.com/results?search_query=…` (ouverture dans un nouvel onglet). Jamais d'URL de vidéo issue de l'IA.
- **Interface** (fiche tâche) : section repliable « 🛠 Guide IA » ; sans guide : champ de contexte, case photos, bouton « Créer le guide » (sans clé → ouvre le panneau de clé existant) ; pendant l'appel : « L'IA prépare ton guide… » + « Arrêter » ; avec guide : résumé, puis listes Matériel / Outils / Étapes / Précautions / Quand appeler un pro / Vidéos ; boutons « Ajouter ces étapes à ma liste » (copie dans les étapes de la tâche, une seule fois), « Refaire le guide » (confirme, remplace), « Supprimer le guide ».
- **Fiche fermée pendant l'appel** : l'appel continue et le guide est enregistré (seul « Arrêter » l'annule). Le titre et la description saisis sont enregistrés avant l'appel.
- **Coût et vie privée** : message d'info « quelques centimes par guide » ; la clé n'est jamais stockée avec la tâche.

## Laissé au réalisateur
Mise en page fine, libellés exacts, taille de réduction des photos (≤ 1280 px).
