# Règles de travail

- Langue du code et de l'interface : français (identifiants métier en français).
- `packages/core` : TypeScript pur, **aucune dépendance**, aucun accès au DOM.
- Ne jamais modifier un `Projet` directement : ajouter ou étendre une **commande** dans
  `commands/commandes.ts`, avec ses tests.
- Toute nouvelle fonctionnalité = test(s) dans `packages/*/test/` avant ou avec le code.
- Un plugin ne dépend que de `core`. Pas d'import entre plugins.
- Les symboles et règles sont des **données** (JSON/SVG) : ne pas les coder en dur.
- Compatible `node --test` sans compilation : imports avec extension `.ts`, pas d'`enum`,
  pas de propriétés de paramètres de constructeur.
- Avant de terminer : `npm test` et `npm run typecheck` doivent passer.

## Application web (`apps/web`)

- Les composants React n'ont **aucune logique métier** : ils lancent des commandes (`onCommande`) et affichent le projet.
  Un nouveau comportement = d'abord une commande ou une fonction pure dans `packages/core` ou `apps/web/src/lib`, avec test.
- Tout texte visible va dans `src/textes.ts`.
- Gestes : Pointer Events seulement (jamais `touchstart`/`mousedown` séparés). Le doigt, la souris et le stylet
  doivent rester utilisables ; ne pas casser le pincement ni le rejet de la paume (voir `e2e/tactile.mjs`).
- Un geste continu (glisser) = **une seule** commande à la fin, pas une par mouvement (sinon l'annulation devient inutilisable).
- Ne jamais écrire du contenu d'utilisateur dans la page avec `dangerouslySetInnerHTML` : réservé aux SVG de symboles validés.
- Après toute modification de l'interface : `npm test`, puis `npm run e2e` (les scénarios simulent un utilisateur réel).
- `src/generated/` est produit par le build : ne pas le modifier ni le versionner.

## Ajouts : pose contre mur, ouvertures, escaliers
- Un symbole qui doit toucher le mur déclare `faceMur` dans son JSON ; la logique est dans `core/geometry/pose.ts`, jamais dans l'interface.
- Portes/fenêtres = `Ouverture` sur un mur (géométrie dans `core/geometry/ouverture.ts`). Toute modification passe par les commandes `…Ouverture` / `…Escalier`.
- Dans les tests e2e, compter les objets avec `svg.plan > g > g.ouverture` : le fantôme de pose a les mêmes classes mais se trouve un niveau plus bas.

- Unifilaire interactif : toute modification passe par une commande (`lot` pour plusieurs à la fois). Ne pas ajouter de
  champ au modèle pour « lier » deux symboles : le lien est la ligne partagée (circuit + `point`). Scénario : `e2e/edition.mjs`.
- Au doigt, `touch-action` n'est pas respecté sur les éléments SVG : le défilement est bloqué par un `touchmove` non passif
  une fois le symbole saisi (appui de 250 ms). Ne pas retirer cet écouteur.

- Tableau : un groupe/barre par différentiel (`GroupeUnifilaire`). Ne pas réintroduire `page.barre` ni `ElementArrivee.kind === 'differentiel'`. Anciens fichiers : passer par `migrerProjet`.

- Schéma libre : ne jamais dupliquer les données d'un circuit ou d'un différentiel dans `canevas` ; le nœud ne garde que la place et le lien. Une borne d'appareil n'accepte qu'un fil ; une barre en accepte plusieurs.

- Schéma libre : bas = amont, haut = aval. Ne pas réintroduire les bornes `haut`/`bas`. Les appareils sans circuit portent leurs propres données (`NoeudCanevas.disjoncteur`).
- Schéma libre : un symbole est horizontal (borne amont à gauche, aval à droite, `LARGEUR_SYMBOLE`) ; ses fils sortent du tronc vertical du disjoncteur. `genererCanevas` réutilise `chaineTete(p)` pour garder l'arrivée câblée.

- Symboles personnalisés : tout SVG passe par `nettoyerSvg` (core) avant d'être stocké ET avant d'être affiché (`synchroniserSymbolesPerso`). Ne jamais injecter un SVG brut. Ids en `perso-…`.
- Élévations : ne jamais stocker de géométrie dans `Elevation` ; tout se déduit de `calculerElevation`. Les retouches passent par les commandes du plan (la vue et le plan restent un seul modèle).
- Dossier : toute nouvelle section = un cas dans `pagesDuDossier` (numérotation globale) et un composant `PageA4`. Pas de bibliothèque PDF : impression navigateur uniquement.
- Coffrets : toute fonction qui parcourt « les circuits d'un tableau » passe par `tableauDuCircuit` ; les listes globales (liste des circuits, matériel) parcourent `listeTableaux`. Pas de différentiel dans un coffret (une seule barre).
