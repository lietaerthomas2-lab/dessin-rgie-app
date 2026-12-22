# Architecture

## Principes

1. **Le modèle est la source de vérité.** Plan de position, unifilaire, schéma de terre, élévations et
   dossier PDF sont des *vues* du même `Projet`. Modifier un mur met à jour toutes les vues.
2. **Toute modification passe par une commande sérialisable** (`packages/core/src/commands`).
   Souris, tactile, voix et IA produisent les mêmes commandes : l'annulation et la validation
   fonctionnent partout de la même façon.
3. **Le noyau ne connaît ni l'interface, ni le navigateur.** Il reste testable en ligne de commande.
4. **Les données sont séparées du code** : symboles (JSON + SVG), règles et gabarits se modifient
   sans toucher à la logique.
5. **Dépendances à sens unique** : `plugins → core`. Jamais l'inverse, et jamais plugin → plugin.

## Modèle (résumé)

`Projet` = infos (client, dessinateur, contrôleur, compteur, ampérage, tension, révision) +
étages, pièces, murs, éléments, circuits, liaisons (terre), influences externes.

- Unités : millimètres « monde ». Les symboles s'affichent à leur taille propre (`tailleMm`),
  indépendamment de l'échelle du plan (décision à confirmer avec l'interface).
- Un **élément** porte sa position, sa rotation, sa **hauteur** et son **mur de rattachement** :
  c'est ce qui permettra les élévations sans moteur 3D.
- Une **liaison** a deux extrémités : libre, sur un mur, ou sur un point d'accroche de symbole.
  Elle suit donc les déplacements des murs et des symboles.
- Les **influences externes** ne stockent que les écarts par rapport aux valeurs normales.

## Documents dérivés (`packages/core/src/derive`)

| Fonction | Produit |
|---|---|
| `genererLegende` | Symboles réellement présents sur le plan, avec quantités |
| `listeCircuits` | Circuits nommés, protection, section, nombre d'éléments |
| `genererMateriel` | Pièces par article + conducteurs de terre en mètres |
| `construireCartouche` | Champs du cartouche (page x/y, date, version auto, compteur, ampérage, tension) |

## Application web (`apps/web`)

- **React + esbuild** (pas de Vite : un seul outil de build, sans configuration cachée). `scripts/build.mjs`
  génère la bibliothèque de symboles (`src/generated`), copie `public/`, puis empaquette. Le développement
  écrit dans `dist-dev`, la production dans `dist`.
- **État** : `store.ts` garde l'historique du noyau et notifie React (`useSyncExternalStore`). Aucune
  logique métier dans les composants : ils créent des commandes et affichent le résultat.
- **Plan** (`composants/Plan.tsx`) : SVG en coordonnées « monde » (mm) ; `lib/vue.ts` convertit monde ↔ écran,
  zoom et pincement ; `lib/magnetisme.ts` combine accrochage, orthogonal et grille (testés sans navigateur).
- **Gestes** : Pointer Events uniquement (souris, doigt, stylet). Deux doigts = zoom/déplacement quel que soit
  l'outil ; stylet détecté = le doigt ne dessine plus. Un déplacement de symbole est **une seule commande**
  (un seul pas d'annulation).
- **Stockage** : IndexedDB (`lib/stockage.ts`), sauvegarde différée de 400 ms et à la fermeture de page.
  Un projet relu passe toujours par `validerProjet` du noyau.
- **Hors ligne** : `public/sw.js` (cache de l'application, mise à jour en arrière-plan), actif en production seulement.
- **Sécurité des symboles** : les SVG sont insérés tels quels dans la page ; le générateur refuse scripts,
  gestionnaires `on…=`, `javascript:` et `foreignObject`. À conserver pour l'éditeur de symboles.
- **Textes** : tous dans `textes.ts` (français ; un second fichier suffirait pour le néerlandais).

## Plan d'action

0. **Fait** : noyau, symboles, tests. À venir : gabarit de cartouche (JSON/SVG), format des influences externes.
1. **Fait** : application web, plan de position (SVG, zoom/pan, murs, pose de symboles, légende, tactile/stylet, hors ligne, export/import).
2. Circuits, liste des circuits, liste du matériel dans l'interface.
3. Unifilaire généré depuis les circuits.
4. Dossier PDF (couverture, unifilaire, plan, listes, cartouche sur chaque page).
5. Schéma de terre (vue filtrée du plan : `derive/terre.ts`, `SchemaTerre.tsx`, page `PageTerre` du dossier) et document des influences externes.
6. Éditeur de symboles, puis élévations, import DXF/DWG, détection de murs, voix.

## Pose contre le mur, portes, fenêtres, escaliers

**Pose contre le mur.** Un symbole qui déclare `faceMur` (`haut|bas|gauche|droite`, la face qui doit toucher le mur) est posé du côté du curseur, décalé de `épaisseur/2 + retraitFace`, et tourné pour que cette face touche le mur (`geometry/pose.ts`, `poserContreMur`). Sans `faceMur` (plafonnier, piquet de terre), le symbole se pose librement.

**Ouvertures** (`Ouverture`, portes et fenêtres) : rattachées à un mur par `distanceMm` (centre, mesuré depuis l'extrémité `a`), `largeurMm`, `hauteurMm`, `allegeMm` (hauteur du bas au-dessus du sol, réservé aux futures élévations), `cote` (1 ou -1, côté d'ouverture) et `charniere`. Le tiroir de commandes refuse une ouverture qui sort du mur ou chevauche une autre. Supprimer un mur supprime ses ouvertures ; déplacer un mur est refusé si une ouverture n'y tient plus.

**Escaliers** (`Escalier`) : rectangle libre (centre, largeur, longueur, nombre de marches, rotation ; 0° = montée vers le haut de l'écran).

Commandes ajoutées : `ajouterOuverture`, `deplacerOuverture`, `modifierOuverture`, `supprimerOuverture`, et les quatre équivalentes pour `Escalier`. Les anciens fichiers sans ces tables restent lisibles (`validerProjet` les initialise à vide).

## Circuits
Un `Circuit` (nom, protection, section) est créé par `creerCircuit`, modifié par `modifierCircuit`, supprimé par `supprimerCircuit` (ses symboles sont conservés, sans circuit). `affecterCircuit` rattache un symbole. Le plan affiche un anneau de couleur par circuit (`lib/circuits.ts`) ; la liste des circuits (`listeCircuits`) et le matériel (`genererMateriel`) alimenteront le dossier PDF.

## Schéma unifilaire
Vue dérivée, jamais saisie : `genererUnifilaire` (tableau → un circuit = une branche, avec ce qu'il alimente ; symboles sans circuit signalés ; catégorie « terre » exclue, réservée au schéma de terre) puis `disposerUnifilaire` (positions, indépendantes de l'affichage). `Unifilaire.tsx` dessine ; `Cartouche.tsx` (contrôleur, client, dessinateur, bloc technique) est commun à tous les schémas. Les infos du dossier (client, compteur, ampérage, tension, version) se saisissent dans le panneau « Informations du dossier ».
Limites actuelles : le différentiel et le calibre des protections ne sont pas modélisés (une protection non précisée est affichée « à préciser ») ; une seule ligne de branches, sans pagination.

## Unifilaire « de tableau » (référence : schéma d'un installateur belge)
Le schéma suit la présentation habituelle : feuille A4 paysage cadrée, jeu de barres en bas (nom du tableau, ex. TGBT), un circuit par colonne qui monte avec sa **lettre** (A, B, C…), son disjoncteur (`2P - C 16A`, pouvoir de coupure), son câble (`VOB E ca 3G2,5`) et des **lignes numérotées** portant les symboles (commande puis charge ; `x6` pour des symboles identiques). La chaîne d'arrivée (disjoncteur général → compteur → différentiels) est sous la barre de la page 1. Trop de circuits : le schéma continue sur d'autres pages (`disposerUnifilaire`).
- **Données** : `Circuit.lettre/disjoncteur/cable`, `Element.point`, `InfosProjet.tableau` (modèle), `genererUnifilaire` + `disposerUnifilaire` (core, sans affichage), `Unifilaire.tsx` + `PageA4.tsx` + `Cartouche.tsx` (dessin).
- **Étiquettes** : un symbole d'un circuit est étiqueté « lettre + ligne » (J8) sur le plan et sur l'unifilaire (`etiquettesElements`).
- **Symboles** : chaque symbole a un dessin de plan (`svg/`) et, s'il figure sur l'unifilaire, un dessin dédié (`svg-uni/`, viewBox `0 -18 L 36`, ligne de raccordement en y = 0). `aValider: true` signale une forme reprise d'un document de référence dont le nom n'est pas confirmé. La **galerie** les affiche tous.
- **Limites** : un seul niveau de tableau ; tous les circuits sont sur la barre commune (pas d'affectation circuit ↔ différentiel) ; le sens du repère « E » sur les câbles est repris tel quel de la référence.
