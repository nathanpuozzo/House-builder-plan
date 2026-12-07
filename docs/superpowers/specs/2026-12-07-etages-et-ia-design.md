# Étages empilés et maquette créée par l'IA — conception

Date : 2026-12-07 · Statut : à valider par l'utilisateur

## Intention

L'utilisateur a tracé tout son rez-de-chaussée à la main. Il veut maintenant ajouter l'étage sans tout retracer : une IA lit l'image du plan et propose la maquette (murs, pièces, ouvertures, meubles), puis il corrige à la main avec l'éditeur existant. L'étage doit se poser sur le rez dans la vue 3D.

Les deux façons de faire coexistent : tracé à la main (inchangé) et création par l'IA.

## Objectifs

1. **Étages empilés** : un plan peut être déclaré « étage au-dessus de » un autre plan ; la vue 3D montre la maison complète, étage par étage.
2. **Création par l'IA** : depuis l'éditeur, un bouton envoie l'image du plan à Claude et remplit la maquette avec sa proposition, corrigeable ensuite.

## Non-objectifs

- Pas de synchronisation entre GSM et PC (la sauvegarde par fichier reste le moyen de copier les données).
- Pas d'image de rendu « réaliste » générée par IA.
- Pas de correction automatique en plusieurs allers-retours avec l'IA : un appel, puis correction à la main.
- Pas de toit ni de plafond calculé.

## Anti-objectifs (échec même si « ça marche »)

- La clé de l'utilisateur se retrouve dans le code public, dans la sauvegarde ou dans une adresse web.
- Un appel IA raté (réseau, clé, crédit, refus) abîme ou efface la maquette existante.
- Le rez tracé à la main est modifié sans que l'utilisateur l'ait demandé.

## Contraintes

- Hors ligne non nécessaire (décision utilisateur 2026-12-07) ; le reste de l'appli continue de marcher sans réseau.
- Appels IA occasionnels, payés par l'utilisateur avec sa propre clé Anthropic.
- Images du rez et de l'étage : même dimension, même échelle, même cadrage (dit par l'utilisateur).
- Format de sauvegarde `petits-travaux-sauvegarde` version 1 inchangé (les nouveaux champs y passent tout seuls).
- Interface en français simple, GSM d'abord, version PC conservée.

## Approches envisagées (choix de l'utilisateur : A)

- **A. Appel direct depuis l'appli avec la clé de l'utilisateur** — pas de serveur ; clé gardée sur l'appareil. Choisie : la plus simple à construire et à entretenir, un seul utilisateur.
- B. Petit serveur intermédiaire qui garde la clé — plus sûr pour la clé, mais un hébergement à créer et entretenir. Écartée.
- C. Pas d'IA dans l'appli, l'utilisateur envoie la photo dans la conversation — gratuit, mais non intégré et l'import de sauvegarde remplace toutes les données. Écartée.

## Partie 1 — Étages empilés

### Données

- `Plan.floorOf?: number` : identifiant du plan juste en dessous. Absent = plan de base (niveau 0).
- Le niveau d'un plan = nombre de plans en dessous en suivant `floorOf` (le rez est 0, l'étage 1, etc.). Une boucle ou un plan disparu coupe la chaîne : le plan est alors traité comme une base.
- Champ non indexé : pas de nouvelle version Dexie nécessaire.
- Supprimer un plan qui porte un étage : l'étage devient un plan de base (`floorOf` ignoré car le plan n'existe plus).

### Réglage (éditeur, onglet Murs)

- Ligne « Étage au-dessus de : » avec des puces : « Aucun » + le nom des autres plans (sauf ceux qui créeraient une boucle).
- Un étage lié reprend la largeur en mètres (`widthMeters`) du plan de base : les puces de largeur sont remplacées par « Largeur reprise de [nom du rez] ». C'est ce qui garantit la superposition exacte. *(Mon choix.)*

### Vue 3D

- Ouvrir la 3D de n'importe quel plan d'une pile montre toute la pile.
- Hauteur d'un niveau = somme des hauteurs de murs des niveaux en dessous.
- Le sol de chaque pièce d'un étage est une dalle de 0,2 m d'épaisseur posée à cette hauteur.
- Les coordonnées en % de l'étage sont converties avec la taille d'image et la largeur en mètres du plan de base.
- Boutons de niveau : un par plan de la pile (avec son nom) + « Tout ».
  - **Niveau choisi** : ce niveau en couleurs, les niveaux en dessous en gris clair translucide, rien au-dessus.
  - **Tout** : toute la maison en couleurs.
  - Au départ : le niveau du plan ouvert.
- Épingles de tâches : seulement celles du niveau choisi (ou du plan ouvert en mode « Tout »). Toucher une épingle ouvre sa fiche comme aujourd'hui.
- Les parties du rez sans étage au-dessus restent ouvertes vers le ciel, comme aujourd'hui. *(Mon choix : pas de toit calculé, on voit l'intérieur.)*
- Les réglages de la légende (noms, épingles, murs de devant abaissés) s'appliquent à tous les niveaux visibles.

## Partie 2 — Création de la maquette par l'IA

### Clé

- Rangée dans le `localStorage` de l'appareil (clé `petits-travaux:cle-ia`), donc jamais dans IndexedDB ni dans la sauvegarde.
- Panneau « IA » (ouvert depuis l'éditeur) : explication courte (créer un compte sur la console Anthropic, acheter du crédit, créer une clé, fixer une limite de dépense), champ masqué pour coller la clé, boutons « Enregistrer » et « Effacer la clé ». La clé n'est jamais réaffichée en entier (seulement ses 4 derniers caractères).

### Appel

- Bouton « ✨ Créer avec l'IA » dans l'éditeur (tous onglets, à côté d'Annuler). Sans clé : ouvre le panneau IA.
- Si la maquette n'est pas vide : confirmation « Remplacer la maquette actuelle par la proposition de l'IA ? ».
- SDK officiel `@anthropic-ai/sdk` en import dynamique (chargé seulement à l'usage), `dangerouslyAllowBrowser: true`.
- Modèle `claude-opus-5-5`, effort `high`, réponse en streaming (`finalMessage`), sortie structurée (`output_config.format` avec un schéma JSON).
- Repli serveur en cas de refus (`fallbacks: "default"`, bêta `server-side-fallback-2026-07-01`).
- Envoi : l'image stockée du plan (déjà réduite à 2000 px) en JPEG base64 + consigne.
- Consigne : coordonnées en % de l'image (0–100, x vers la droite, y vers le bas) ; liste fermée des types de murs, de pièces, d'ouvertures et d'objets de l'appli ; lire les cotes pour estimer la largeur totale de la maison en mètres ; ne proposer que ce qui est visible.
- Pendant l'appel : message « L'IA regarde ton plan… (jusqu'à 1 à 2 minutes) » et bouton « Arrêter » (abandon de la requête).

### Réponse → maquette (fonction pure, testée)

`modelFromAi(reponse, base?) → PlanModel` :
- Murs : `{x1,y1,x2,y2,kind}` ; extrémités bornées à 0–100 ; murs de longueur quasi nulle retirés ; extrémités proches (< 1 % de l'image) fusionnées pour fermer les angles.
- Pièces : nom + type (type inconnu → `autre`) + coins (au moins 3, sinon retirée).
- Ouvertures : indice du mur + position 0–1 + largeur en mètres (bornée 0,4–6) + type ; indice invalide → retirée.
- Objets : type de la liste (inconnu → retiré), position, rotation (ramenée 0–360), taille facultative (bornée 0,2–8 m).
- Largeur de la maison : estimation de l'IA bornée entre 4 et 40 m ; pour un étage lié, la largeur du plan de base est utilisée.
- Hauteur des murs : 2,5 m par défaut.
- Identifiants recréés à partir de 1.

### Après l'appel

- La proposition passe par le même mécanisme que les autres changements : un seul pas d'historique, donc « Annuler » rend la maquette d'avant.
- Message : « Voici la proposition de l'IA : vérifie et corrige les murs, pièces et meubles. »
- Erreurs, sans rien modifier :
  - pas de réseau ;
  - clé refusée (« Clé refusée : vérifie-la dans le panneau IA ») ;
  - crédit épuisé ou limite atteinte ;
  - trop de demandes ;
  - refus de l'IA ;
  - réponse inutilisable (« L'IA n'a pas réussi à lire ce plan »).

## Coût attendu

Environ 0,10 $ par analyse avec Claude Opus 5.5 (image + réponse), selon les tarifs connus au 2026-12-07 ; appels occasionnels.

## Laissé au développeur

- Placement exact des boutons et du panneau, en suivant les styles existants (`chip`, `btn`, `editor-hint`).
- Texte exact de la consigne envoyée à l'IA, tant qu'il respecte la liste ci-dessus.
- Découpage interne de `View3D` pour construire un niveau à une hauteur donnée.

## Vérification

- Tests unitaires : niveau d'un plan (chaîne, boucle, plan manquant), conversion des coordonnées d'un étage, `modelFromAi` (bornes, fusion d'extrémités, éléments invalides retirés, largeur héritée).
- Navigateur : pile rez + étage avec boutons de niveau ; panneau IA sans clé ; message d'erreur avec une clé fausse.
- L'appel réel avec une vraie clé ne peut être testé que par l'utilisateur, sur son appareil.
