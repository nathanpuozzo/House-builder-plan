# Guide IA lisible et vraies vidéos

## Pourquoi
Le guide IA fonctionne, mais il est illisible : un pavé de texte dans la colonne étroite (PC) ou la demi-fiche (GSM), qu'il faut faire défiler jusqu'en bas. Les liens vidéo mènent à des recherches ; l'utilisateur veut arriver directement sur des vidéos très vues.

## Approches pour les vidéos
1. **API YouTube avec la clé de l'utilisateur (choisie par lui)** : vraies vidéos, avec miniature et vues. Demande de créer une clé Google.
2. Pages de recherche triées par popularité : sans clé, mais réglage non officiel et toujours une page de recherche.
3. Recherche web de Claude : plus chère, pas de nombre de vues fiable. Écartée.

## Design validé
- **Page du guide** : « 🛠 Guide IA » dans la fiche ouvre une page à part (plein écran sur GSM, colonne centrée d'environ 700 px sur PC) avec « ← Retour » ; le retour du téléphone la ferme et revient à la fiche.
- **Rubriques à dérouler**, fermées au départ : Analyse de l'IA ; À vérifier avant de commencer ; Matériel et outils ; Étapes ; Précautions et quand appeler un pro ; Vidéos. Le nombre d'éléments est affiché. Une rubrique vide est masquée.
- **Analyse courte** : l'IA renvoie un résumé de 2 ou 3 phrases, une liste d'hypothèses et une liste de vérifications. Les guides déjà créés restent lisibles.
- **Vidéos** : bouton « Trouver les vidéos » (aucun nouvel appel à Claude). Pour chaque recherche du guide, la vidéo la plus vue parmi les 5 résultats les plus pertinents, en français ; liste triée par vues : miniature, titre, chaîne, vues ; un toucher ouvre la vidéo.
- **Sans clé YouTube** : les liens de recherche actuels restent, avec le moyen d'ajouter la clé et le mode d'emploi.
- **Clé YouTube** : gardée sur l'appareil uniquement, jamais dans les sauvegardes, envoyée seulement à Google (en en-tête, pas dans l'adresse).
- Les vidéos trouvées sont gardées dans la tâche, 30 jours au maximum (ensuite il faut les chercher à nouveau).

## Hors sujet
Lire la vidéo dans l'appli ; continuer l'appel IA quand l'appli est fermée.

## Limites connues
Environ 100 recherches YouTube par jour (documentation Google), soit une vingtaine de guides. La qualité des vidéos dépend du classement de YouTube.
