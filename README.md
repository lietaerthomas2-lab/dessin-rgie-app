# dessin-rgie

Application web de dessin électrique (plans de position, schémas unifilaires, schéma de terre, dossier PDF)
conforme au RGIE belge. Pensée pour l'ordinateur **et** la tablette (tactile, stylet), et utilisable **hors ligne**.
Outil d'abord destiné à un usage en entreprise, puis open source.

**État : étape 1** — le plan de position est utilisable : murs, symboles, légende dynamique,
annuler/rétablir, sauvegarde locale, export/import, tactile, hors ligne.
Pas encore : dossier PDF, schéma de terre, élévations.

## Démarrer

Prérequis : **Node.js ≥ 22.18** (avec npm).

```bash
npm install        # une fois, avec internet
npm test           # 54 tests (noyau, symboles, calculs de l'application)
npm run dev        # http://localhost:5173 (rechargement automatique)
npm run build      # version de production dans apps/web/dist
```

Sous Windows PowerShell, si `npm` est bloqué : `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`.

Tester sur une tablette du même réseau : `npm run reseau`, puis ouvrir `http://<adresse IP du PC>:5173`.
(Le mode hors ligne et l'installation de l'application exigent **https** ou `localhost` : voir « Hors ligne ».)

## Utiliser l'application

| Action | Souris | Tablette / téléphone |
|---|---|---|
| Tracer un mur | Outil **Mur**, clic puis clic (ou glisser). Double-clic, clic droit, `Échap` ou « Terminer le mur » pour finir | Toucher le départ, toucher l'arrivée ; les murs s'enchaînent |
| Poser un symbole | Outil **Symbole**, choisir dans la palette, cliquer. Près d'un mur, il s'y aimante et s'oriente | Idem, au doigt ou au stylet |
| Déplacer un symbole | Outil **Sélection**, glisser | Idem |
| Modifier / supprimer | Panneau de droite (hauteur, rotation 90°, supprimer) ou touche `Suppr` | Tiroir « Légende » (icône en haut à droite) |
| Zoom / déplacement | Molette ; clic molette ou `Espace` + glisser | **Pincer** / glisser à **deux doigts** |
| Annuler / rétablir | `Ctrl+Z` / `Ctrl+Y` | Boutons en haut |

- **Ortho** verrouille les murs à l'horizontale/verticale ; **Grille** aimante sur 50 mm.
- **Stylet** : dès qu'un stylet est détecté, le doigt seul ne dessine plus et ne fait que déplacer la vue (rejet de la paume).
- La sauvegarde est **automatique** dans le navigateur. **Exporter** crée un fichier `.dessin-rgie.json` (sauvegarde, partage, autre appareil) ; **Ouvrir** le relit.

## Hors ligne (cave)

La version de production installe un *service worker* : après une première visite avec réseau,
l'application se recharge et fonctionne sans réseau, et le projet reste enregistré sur l'appareil.
Cela exige que l'application soit servie en **https** (ou `localhost`). Pour la tablette, il faudra donc
héberger `apps/web/dist` (hébergement statique gratuit possible), l'ouvrir une fois avec réseau, puis
« Ajouter à l'écran d'accueil ». Les données restent sur l'appareil : pensez à **Exporter** régulièrement.

## Contenu

| Dossier | Rôle |
|---|---|
| `packages/core` | Noyau pur TypeScript (aucune dépendance, aucune interface) : modèle, commandes, annuler/rétablir, accrochage, légende, circuits, matériel, cartouche, validation |
| `packages/symbols` | Bibliothèque de symboles : un JSON + un SVG par symbole |
| `apps/web` | L'application (React + esbuild) : plan, outils, panneaux, stockage local, service worker |
| `apps/web/e2e` | Tests dans un vrai navigateur (souris, tactile, stylet, hors ligne) |
| `docs/ARCHITECTURE.md` | Principes, décisions et plan d'action |
| `CLAUDE.md` | Règles à suivre pour toute modification (par vous ou par une IA) |

## Tests

```bash
npm test                 # rapide, sans navigateur
npm run typecheck        # contrôle des types (nécessite npm install)
npm run e2e              # navigateur piloté ; installation unique :
                         #   npm install -D playwright -w @dessin-rgie/web && npx playwright install chromium
```

## À savoir

- Les 6 symboles fournis ont des **dessins provisoires**, à remplacer par vos symboles conformes au RGIE.
  Ajouter un symbole = déposer un `.json` et un `.svg` dans `packages/symbols`, puis relancer `npm run dev`.
- Licence : à choisir avant la première publication.

## Murs, portes, fenêtres, escaliers

- Outils **Porte**, **Fenêtre** : cliquez/touchez près d'un mur, l'ouverture se centre et se recadre dans le mur. En sélection, glissez-la le long du mur ; le panneau règle largeur, hauteur, allège (fenêtre), sens et charnière (porte).
- Outil **Escalier** : posé sur la grille ; largeur, longueur, nombre de marches et pivot 90° dans le panneau.
- Les symboles à `faceMur` (prises, interrupteurs, barrette de terre) se posent **contre** le mur, côté pièce.

## Unifilaire, galerie, exemple
- Onglets : **Plan de position**, **Schéma unifilaire** (pages A4, cartouche), **Liste des circuits**, **Galerie des symboles** (plan + unifilaire de chaque symbole, bouton « Poser »).
- Ouvrez `exemples/exemple-maison.dessin-rgie.json` (bouton « Ouvrir ») pour voir un unifilaire complet de 17 circuits sur 2 pages.
- **Éditer dans l'unifilaire** : clic droit (appui long au doigt) sur un symbole, un câble, un disjoncteur, une ligne ou l'arrivée ; glisser un symbole vers une autre ligne/un autre circuit ; « Ajouter un symbole » (il apparaît « à placer » sur le plan).
- **Interrupteur ↔ lampe** : outil « Lier » sur le plan (trait pointillé) ; sur l'unifilaire ils sont sur la même ligne.
- Saisie : circuit (lettre, disjoncteur, câble) dans « Circuits » ; ligne n° du symbole dans « Sélection » ; chaîne d'arrivée dans « Tableau et arrivée ».

## Tableau : une barre par différentiel
Dans l'unifilaire, le bouton « + » (ou « Ajouter un différentiel ») dessine un différentiel avec sa propre barre ; le « + » au bout de la barre ajoute un disjoncteur, même sans aucune prise posée. Clic droit / appui long sur un différentiel : type, sensibilité, calibre, déplacer, supprimer. Un circuit se range sous un différentiel via sa fiche.

## Schéma libre (façon QElectroTech)
Vue « Éditeur libre » de l’onglet « Schéma unifilaire » : on pose un tableau (cadre), des barres, des différentiels, des disjoncteurs et un compteur comme on pose des symboles sur le plan, puis on les relie avec l'outil « Fil » (clic sur une borne, puis sur une autre borne ou un point d'une barre). Un disjoncteur posé crée (ou reprend) un circuit ; un différentiel crée (ou reprend) un différentiel du tableau. Ce qui est branché sur la barre d'un différentiel est rangé sous lui pour l'unifilaire automatique. « Disposer automatiquement » génère le schéma depuis le projet. Suppr retire l'élément sélectionné (le circuit reste).

**Symboles de bout de ligne** : outil « Symbole » dans le schéma libre. On choisit un symbole (nouveau : il est ajouté au projet et reste « à placer sur le plan », ou un symbole déjà présent) et on le pose. Relié sous un disjoncteur il rejoint son circuit ; relié sous un autre symbole (interrupteur → lampe) il reste sur la même ligne numérotée. Un symbole non relié n'est pas modifié.

### Schéma libre : sens, tête d'installation et repères
Le schéma libre se lit de bas en haut, comme l'unifilaire automatique : l'arrivée est en bas, les circuits montent. Chaque appareil a une borne **amont** (en bas, côté arrivée) et une borne **aval** (en haut). Chaque élément porte un **repère** (Q1, ID1, P1, B1…) modifiable dans sa fiche, unique sur le schéma.
- Un disjoncteur peut être posé **sans circuit** (choix « Sans circuit » dans la barre) : disjoncteur général, protection avant le compteur… Ses caractéristiques se règlent dans sa fiche.
- Un différentiel de tête se câble entre le compteur et la première barre. Il apparaît alors dans l'arrivée de l'unifilaire automatique, pas comme barre de circuits.
- L'ordre de câblage est libre : l'arrivée de l'unifilaire automatique suit l'ordre des appareils câblés entre l'arrivée et la première barre (texte de câble porté par les fils). Pour intercaler un appareil, déposez-le sur un fil.
- Les anciens schémas libres (dessinés de haut en bas) sont retournés automatiquement à l'ouverture.
Dans le schéma libre, les symboles de bout de ligne se dessinent comme dans l'unifilaire automatique : un tronc vertical par circuit, une branche horizontale par ligne (numéro de point), le symbole de commande avant la charge. Le texte des disjoncteurs de circuit est écrit à l'horizontale, à côté de l'appareil, comme celui des différentiels. « Disposer automatiquement » conserve l'arrivée déjà câblée (différentiels de tête, ordre, câbles).

### Éditeur de symboles
Onglet « Galerie des symboles » → **Créer un symbole**, ou **Copier pour modifier** sur un symbole existant (la copie se retouche forme par forme, l'original n'est jamais changé). On dessine sur une grille avec ligne, rectangle, cercle, demi-cercle (4 sens, fermé ou ouvert), arc et texte (sélection avec poignées, annuler/rétablir), séparément pour le **plan** et pour l'**unifilaire** (la ligne arrive de la gauche à la hauteur du trait rouge). La fiche règle le nom, la catégorie, la taille, le point de pose, le côté contre le mur, la hauteur de pose et le rôle (commande ou charge). On peut aussi **importer un SVG**.
- Les symboles personnalisés sont enregistrés **dans le projet** (`symbolesPerso`, ids en `perso-…`). **Exporter (.json)** puis **Importer un symbole** pour les réutiliser dans un autre projet.
- Sécurité : un SVG importé n'est jamais affiché tel quel. `nettoyerSvg` le reconstruit avec une liste blanche de balises et d'attributs ; scripts, styles, images, liens et événements sont refusés ou retirés, et les couleurs deviennent la couleur du trait.

## Élévations
Onglet « Élévations » : une vue par face de mur, avec les symboles posés contre ce mur, les portes et fenêtres, les hauteurs de pose et une chaîne de cotes en cm. « Générer les vues » en crée une par face de mur portant des symboles ; on peut aussi toucher un mur du mini-plan pour créer la vue du côté touché.
Tout se retouche à la main : glisser un symbole, une porte ou une fenêtre (pas de 5 cm), fiche numérique (hauteur de pose, distance du bord, largeur, allège…), ajout ou suppression d'un symbole depuis la vue, « Voir l'autre face », hauteur sous plafond par étage, exclusion d'une vue du dossier. Les retouches sont répercutées sur le plan de position : c'est le même modèle.

## Dossier PDF
Onglet « Dossier PDF » : aperçu de toutes les pages du dossier, dans l'ordre : couverture (avec contenu), schéma unifilaire, plan de position (échelle normalisée 1:N), élévations (2 par page, échelle normalisée), liste des circuits, liste du matériel. Chaque section se coche ou se décoche ; la numérotation « n/N » du cartouche est continue sur tout le dossier.
« Imprimer / enregistrer en PDF » ouvre la fenêtre d'impression du navigateur : choisir « Enregistrer au format PDF », A4 paysage, sans marges. Le PDF est vectoriel et fonctionne hors ligne (aucune bibliothèque externe).

## Coffrets (arborescence du réseau)
Un circuit peut alimenter un **coffret** : dans le menu d'un circuit (clic droit dans l'unifilaire, ou panneau Circuits), « Créer un coffret alimenté par ce circuit ». L'unifilaire affiche alors un onglet par tableau (TGBT, puis chaque coffret, avec ses sous-coffrets en retrait). Le circuit qui alimente le coffret porte son nom au-dessus de sa tige (un clic l'ouvre) ; le coffret a ses propres pages, une barre unique, et la mention du circuit qui l'alimente. Les lettres des circuits restent uniques sur tout le projet, la liste des circuits reprend tous les coffrets, et le dossier PDF contient les pages de chaque tableau à la suite.
**Protection en amont d'un coffret** : dans l'onglet du coffret, le bloc « Protection en amont du coffret » permet d'ajouter un disjoncteur de tête et/ou un différentiel de tête (réglables comme les autres). Ils apparaissent entre le circuit qui alimente le coffret et sa barre, dans l'unifilaire du coffret comme dans le schéma libre, et ne comptent pas comme un groupe du tableau principal. Supprimer le coffret les supprime aussi.
Dans le schéma libre, câbler un tableau (barre + disjoncteurs, avec éventuellement un disjoncteur et un différentiel de tête) sous le disjoncteur d'un circuit crée ce coffret automatiquement ; « Disposer automatiquement » redessine le tableau principal puis chaque coffret au-dessus de celui qui l'alimente, sans rien perdre.

## Passages de câbles dans les élévations
Dans l'onglet « Élévations », l'outil « Dessiner un passage de câbles » trace un trajet sur la vue (points calés sur 5 cm, angles droits, aimantation aux symboles ; retoucher le dernier point ou « Terminer » finit le tracé). On précise la **nature** (encastré, en saillie, goulotte, tube apparent, chemin de câbles), le **câble** (texte libre, ex. XVB 3G2,5) et le **circuit** (couleur et lettre). Chaque nature a son trait et une légende s'affiche dans la vue ; tout est repris dans le dossier PDF. Un clic sur un passage ouvre sa fiche (nature, câble, circuit, suppression). « Voir l'autre face » retourne aussi les tracés.

## Bibliothèque RGIE (tableau 2.23)
`packages/symbols/outils/generer-tableau-2-23.mjs` génère ~100 symboles d'après le tableau 2.23 du RGIE (généralités, appareillage, canalisations, protection, commandes, prises, éclairage, signalisation, ventilation, chauffage, appareils, sources, domotique) : `node packages/symbols/outils/generer-tableau-2-23.mjs`. Les symboles dessinés à la main ne sont jamais écrasés ; pour corriger un dessin généré, modifier le script puis le relancer. Les symboles avec un rôle (commande / charge) existent aussi dans l'unifilaire.

## Un seul schéma unifilaire
Il n'y a plus qu'un onglet « Schéma unifilaire », avec deux vues du même schéma : **Page A4** (celle du dossier) et **Éditeur libre** (dessin façon QElectroTech). Quand le schéma libre existe déjà, tout ce qui apparaît dans le projet (nouveau circuit, symbole affecté à un circuit) y est ajouté tout seul, sans « Disposer automatiquement » et sans rien déplacer ; un élément supprimé à la main ne revient pas. À la première ouverture de l'éditeur, le schéma est dessiné d'après les circuits et différentiels existants. « Disposer automatiquement » reste disponible pour tout ré-agencer. Le panneau « Ajouter un symbole » a une recherche et un filtre par catégorie.

## Dessin guidé de l'unifilaire (façon Trikker)

Dans l'éditeur libre, on choisit un élément (disjoncteur, différentiel, compteur, symbole) puis on clique sur un **nœud de connexion orange** : l'élément s'y raccorde avec son fil. Cocher « Dessiner librement » rétablit la pose libre. Clic droit sur un appareil : « Transformer en différentiel / disjoncteur » (commande `transformerNoeud`, refusée pour un disjoncteur de circuit) ou supprimer.

## Coffrets manuels (éditeur libre)

Câbler un circuit sous un autre ne crée plus de coffret tout seul. Dans l'éditeur libre : outil **Zone** (rectangle à la souris, Maj + clic pour ajouter/retirer) → panneau « N éléments sélectionnés » → **Créer un coffret avec la sélection** (le cadre est tracé, les circuits des disjoncteurs sélectionnés y sont rangés ; la sélection doit être câblée sous le disjoncteur d'un circuit). On peut aussi ranger des circuits dans un coffret existant ou les sortir du coffret. Commandes : `creerCoffretDepuisNoeuds`, `affecterCoffret`.

## Éditeur de symboles : sélection multiple, rotation, miroir, nœuds

- Outil « Sél. » : rectangle à la souris ou Maj + clic ; glisser une forme déplace toute la sélection.
- `↺ 90°`, `↻ 90°`, `⇋`, `⇅` : agissent sur la sélection, ou sur tout le dessin si rien n'est sélectionné (dans le plan : taille, ancre et face contre le mur suivent). Fonctions pures dans `packages/core/src/symbols/perso.ts` (`transformerForme`, `transformerChemin`).
- Vue « Unifilaire », outil « Nœud » : pose des nœuds d'entrée/sortie (`unifilaire.noeuds` dans le symbole). Sans nœud posé, le schéma garde l'entrée à gauche et la sortie à droite.

## Éditeur libre : éléments retirés et colonne d'outils

Un élément retiré à la main du schéma (disjoncteur de circuit, symbole, différentiel) est mémorisé dans `canevas.masques` : « Disposer automatiquement » ne le redessine plus (le circuit ou le symbole reste dans le projet ; le reposer à la main le fait revenir). Les outils de l'éditeur sont en colonne à gauche, comme dans le plan de position.

## Panneau de droite en blocs déroulants

Chaque bloc (Sélection, À placer, Circuits, Légende, Matériel, Tableau et arrivée, Informations du dossier) est un menu déroulant (`composants/Bloc.tsx`). Sélection, À placer et Circuits sont ouverts par défaut ; l'état ouvert/replié de chaque bloc est mémorisé. Les e2e ouvrent tous les blocs (`aide.mjs`).

## Pose du câble, pouvoir de coupure, galerie du plan

- **Pose du câble** (`Circuit.pose`, `ModePose` : dans une paroi, sur une paroi, souterrain, aérien + « dans un conduit ») : choisie dans la fiche du circuit ; elle commande les symboles dessinés à gauche du câble sur l'unifilaire (composant `PoseCable`). Sans choix : dans une paroi.
- **Pouvoir de coupure** par défaut : 3000 A (disjoncteurs de circuit, disjoncteurs libres, différentiels). Les projets existants gardent leurs valeurs.
- **Galerie de symboles du plan** : colonne à gauche quand l'outil « Symbole » est actif, une famille par menu déroulant, recherche et « Tout déplier ».
- **Zoom de l'unifilaire** : boutons − / % / +, Ctrl + molette, pincement à deux doigts ; les symboles de pose sont des « E » comme sur le modèle de référence.
- **« + » au bout de chaque circuit** (unifilaire A4) : ouvre la galerie pour ajouter un symbole à la suite du circuit.
- **Éditeur libre** : l'outil Symbole ouvre la même galerie en colonne à gauche (familles en menus déroulants).
- **Unifilaire A4** : pôles, courbe, calibre et pouvoir de coupure à l'horizontale à droite du disjoncteur ; nom du circuit à la verticale en haut de la branche.
- **Différentiel général 300 mA** juste après le compteur (modifiable/supprimable dans « Tableau et arrivée ») ; le « + » d'une barre propose d'ajouter un disjoncteur ou un différentiel.
- **Différentiel posé sur une barre** (« + » de la barre → Ajouter un différentiel) : colonne sur la barre comme un disjoncteur, avec sa propre barre au-dessus. Lame du disjoncteur moins ouverte.
- **Câble** : le clic droit propose une liste « Type » (VOB, XGB, XVB, EXVB, CTMB, H07V-U, H07V-R) ; le texte « Pas encore de disjoncteur » est supprimé.
- **Câble** : liste « Réaction au feu » (Eca, Cca, Aca, B1ca, B2ca, Dca, Fca) à côté du type.
- **Câble** : liste « Section » (1,5 ; 2,5 ; 4 ; 6 ; 10 ; 16 mm²) qui remplace la section dans « 3G2,5 ».
- **Câble** : nombre de conducteurs (1 à 5) et case « conducteur de protection (terre) » (G ou x).
- **Sélection multiple (page A4)** : mode « Sélection multiple » (clic, Maj/Ctrl/⌘+clic, rectangle), copier / coller (Ctrl/⌘+C, V), Suppr, Échap ; un circuit copié devient un nouveau circuit « (copie) », des symboles copiés vont sur de nouvelles lignes du circuit sélectionné.
- **Déplacer la sélection (page A4)** : glisser un élément déjà sélectionné emporte toute la sélection ; les symboles vont dans le circuit visé (nouvelle ligne), les circuits rejoignent la barre (différentiel / coffret) du circuit visé. Dans le mode « Sélection multiple », un simple clic sur un élément sélectionné le désélectionne.
- **Arrivée nettoyée (page 1)** : la ligne d'alimentation rejoint toujours la jonction du TGBT ; l'arrivée réseau n'est plus branchée sur la terre ; le conducteur de terre monte à une jeu de barres du tableau.
- **Schéma de terre** : onglet dédié (copie allégée du plan : murs, portes, fenêtres + symboles de terre). Outils : prise de terre, barrette de terre (collée au mur), conducteur principal (section par défaut 16 mm²), liaison équipotentielle (masse reliée : eau, gaz, chauffage… ; 6 mm²). Les extrémités s'aimantent aux points d'accroche des symboles ; double clic sur un conducteur = point de passage, glisser les points blancs = modifier le tracé. Panneau de vérifications (prise, barrette, sections, masses). Page « Schéma de terre » dans le dossier PDF (case à cocher), conducteurs en mètres dans la liste de matériel.
- **Schéma de terre : rotation** d'un symbole (boutons ↺ / ↻ de 90°, touche R ; Maj+R vers la gauche) ; les conducteurs accrochés suivent.
- **Influences externes** : onglet (tableau officiel : 26 codes AA…CB, GAZ, POUSSIERE ; valeurs non spécifiques rappelées, une ligne par local avec ses seuls écarts et remarques) et page facultative du dossier PDF (case « Influences externes », décochée par défaut).
- **Plan de position** : sélection multiple au clic droit + glisser (ou bouton « rectangle » pour tablette) avec déplacement, rotation ±90° et suppression du groupe ; poignée de rotation (pas de 15°), touche R / Maj+R et angle libre ; murs déplaçables un par un (glisser le mur, poignées d'extrémité, longueur au clavier) avec portes et symboles qui suivent ; escalier colimaçon ; transformation porte ⇄ fenêtre ⇄ baie (outil Baie).
- **Pièces et noms de circuits** : les pièces fermées sont détectées et nommées automatiquement (nom proposé selon le contenu, sinon « Pièce n »), renommables dans la liste ou en cliquant sur leur nom dans le plan ; le nom suit la pièce quand les murs bougent. Un circuit « à nom automatique » prend le nom de ce qu'il alimente et de sa pièce (« Circuit prises et interrupteur chambre 3 ») et se met à jour tout seul. Correcteur orthographique (français) sur tous les champs de texte.

- **Noms de pièces déplaçables** : glisser le nom d'une pièce dans le plan de position (bouton « Recentrer » dans le panneau de sélection). Les m² ne sont plus affichés.
- **Annexes du dossier PDF** : onglet « Dossier PDF » → ajouter des photos (JPEG/PNG…) et des PDF. Chaque page d'un PDF devient une image (max 60 pages, ~2000 px). Photos dans le cadre avec cartouche ou en pleine page ; PDF en pleine page par défaut (portrait ou paysage suivant la page). Renommer, réordonner, supprimer ; une ligne « Annexe n » apparaît au sommaire. Nécessite `npm install` (dépendance `pdfjs-dist`).
- Le plan de position du dossier PDF n'affiche plus les ronds de couleur des circuits (ils restent à l'écran).

- **Informations du dossier** : Client, Contrôleur, Dessinateur et Compteur sont des menus déroulants. Téléphone, e-mail et adresse pour les trois contacts, n° de TVA pour contrôleur et dessinateur, **code EAN** avec le compteur, **logo** et **scan de signature** du dessinateur (images réduites à 400 px ; logo sur la couverture et dans le cartouche, signature sous le logo dans le cartouche). La **couverture n'est plus numérotée** : la première page suivante porte « 1/N » et le sommaire suit cette numérotation.

- **Plusieurs étages** : barre d'étages au-dessus des onglets (plan, unifilaire, élévations, schéma de terre). « + Étage » ajoute un niveau au-dessus, « + Sous-sol » en dessous ; « Gérer » : renommer, monter/descendre, copier les murs/portes/fenêtres/escaliers d'un autre étage, supprimer (avec tout son contenu, annulable). L'étage voisin apparaît en filigrane sur le plan. Les noms de pièces automatiques restent uniques d'un étage à l'autre (donc aussi les noms de circuits). Le dossier PDF contient un plan de position (et un schéma de terre) par étage, avec le nom de l'étage au sommaire et dans le cartouche.

- **Tableau et arrivée** : la colonne de droite défile (les blocs ne sont plus écrasés) ; chaque différentiel porte un nom automatique qui indique ce qu'il protège, ex. « Diff30 A->E » (sensibilité, premier et dernier circuit), « Diff300 général », « Diff30 (vide) ». Visible dans le panneau, dans le choix du différentiel d'un circuit et dans le menu de l'unifilaire.
- **Influences externes** : une ligne est créée automatiquement pour chaque pièce du plan (le nom suit la pièce, et renommer le local renomme la pièce). Une ligne supprimée à la main n'est pas recréée (bouton « Recréer les lignes des pièces supprimées »). Aide intégrée : mode d'emploi en 5 étapes, glossaire des 26 colonnes avec la signification de chaque chiffre, info-bulles sur les en-têtes et les cases.

- **Import DXF** : bouton « Importer un plan (DXF) » à côté des étages. Choix des couches (murs), unité (lue ou estimée), épaisseur, option « double trait » (chaque paire de traits parallèles → un mur à l'épaisseur mesurée), aperçu, import annulable en une fois ; les pièces sont détectées ensuite automatiquement. Le DWG doit d'abord être enregistré en DXF. Cercles, arcs, textes et blocs ne sont pas repris.

- **Import photo / scan** : bouton « Importer une photo / un scan » à côté des étages. Image à plat → échelle par deux clics + distance réelle → détection automatique des murs droits (bandes sombres épaisses ; cotes, meubles et texte fins ignorés ; angles raccordés), réglage de la sensibilité et de l'épaisseur minimale, aperçu, import annulable en un coup. Propositions « à vérifier sur place ». Pas de murs diagonaux/courbes, pas de reconnaissance de symboles ni d'unifilaire depuis une photo (hors ligne, sans IA distante).

- **Version portable (sans installation)** : dossier `lancer/` (Lancer-Dessin-RGIE.bat + serveur.ps1 en PowerShell, fourni avec Windows) ; `npm run portable` assemble `portable/` (application construite + lanceur + LISEZ-MOI).

- **Publication smartphone/tablette** : `.github/workflows/publier.yml` (GitHub Pages, chemins relatifs) + guide pas à pas `lancer/PUBLIER-SUR-TELEPHONE.txt` pour débutant.
- Schéma unifilaire et schéma de terre : commandes en colonne d'icônes à gauche (comme le plan de position) — Symbole, Diff. (delta), Disj. (symbole de disjoncteur), sélection multiple, copier/coller, zoom ; le schéma de terre reprend les symboles du plan (prise et barrette de terre) comme icônes et a désormais un zoom (boutons + / − / 100 %, Ctrl + molette).
- Plan de position : outil **Arc** (début, fin, point de la courbe → murs découpés en segments, sélectionnés ensemble), **épaisseur** des murs modifiable (nouveaux murs, un mur ou une sélection), boutons **Horizontal / Vertical** pour redresser des murs (les murs voisins suivent), **copier / coller** d'une sélection (murs, portes, symboles, escaliers ; Ctrl+C / Ctrl+V ou boutons ; collé sous le pointeur), mode sélection multiple par rectangle puis clic pour ajouter ou retirer. Schéma unifilaire : « Coller » dépose les symboles dans le circuit désigné.
- Interface : les onglets sont tout en haut, au-dessus de la barre des étages ; la colonne d'outils du plan n'apparaît que dans l'onglet Plan de position (Unifilaire, Schéma de terre et éditeur libre ont la leur). Schéma de terre : zoom à la molette ou au pincement, déplacement de la vue au glisser, rectangle de sélection (bouton Multiple) avec suppression. Plan : bouton **Tout redresser** pour remettre droits tous les murs de la sélection.
- Rectangle de sélection partout : bouton **Multiple** dans la colonne du plan (glisser à gauche sur le fond), dans Élévations (symboles, portes, fenêtres et passages de câbles, suppression groupée), dans le schéma de terre, l'unifilaire et l'éditeur libre. Maj + glisser le fait aussi.
- Sauvegarde automatique dans un dossier (bouton **Drive** de l'en-tête) : on choisit une fois un dossier de « Google Drive pour ordinateur » ; le projet y est réécrit à chaque modification (fichier `<titre>.dessin-rgie.json`) et les exports (projet daté, symboles) vont dans `Exports/`. Chrome / Edge sur ordinateur uniquement (File System Access) ; le choix est mémorisé, le navigateur redemande parfois l'accès (bouton « Réautoriser »). Le dossier PDF reste imprimé via la boîte d'impression du navigateur.
- Google Drive direct (tablette, téléphone) : le même bouton **Drive** permet de se connecter à Google avec un identifiant client personnel ; le projet est envoyé dans `Dessin RGIE/` (droit `drive.file`, l'application ne voit que ses fichiers). Guide pas à pas : `docs/DRIVE-GOOGLE.md`.

- **Ergonomie** : une colonne d'outils par onglet (Élévations, Influences, Dossier, Liste, Galerie) ; boutons Annuler/Rétablir visibles avec compteur en tête de chaque colonne ; palette de symboles avec favoris (★), récents et recherche sans accent ; menu contextuel du plan (clic droit sans glisser, ou appui long au doigt/stylet) : copier, dupliquer, coller ici, pivoter, murs horizontal/vertical, supprimer ; export CSV (Excel) de la liste des circuits.

- **Smartphone et unifilaire (v54)** : Sélection et Sélection multiple regroupées dans un même bloc ; la barre d'outils défile sans cacher le premier outil ; sur téléphone, étages/création et import (plan DXF, photo) passent dans des menus déroulants ; « Ajouter sur cette barre » propose les symboles disjoncteur et différentiel ; un nouveau circuit est nommé « Circuit A », « Circuit B »… (nom automatique précoché) avec câble VOB Eca 3G2,5 (3 conducteurs avec terre) posé dans une paroi, dans un conduit.

- **Smartphone (v55)** : menus Étage / Importer / Gérer de même taille, un seul ouvert à la fois et toujours dans l'écran ; textes d'aide masqués (unifilaire, schéma de terre, dossier) et boutons sur une ligne ; outils des Élévations dans un menu dépliant « Outils » ; rubriques Conducteurs et Vérifications du schéma de terre repliables ; zoom (+ / % / −) pour le dossier PDF et la liste des circuits.

- **Organiser la palette (v56)** : bouton « Organiser » dans la palette de symboles — monter/descendre les catégories et les symboles (▲ ▼), changer un symbole de catégorie ou en créer une. L'ordre est enregistré dans le projet (il suit le fichier, sur PC comme sur téléphone) ; « Ordre d'origine » rétablit tout. La Galerie suit le même ordre.

- **Plan (v57)** : coins liés (déplacer un coin ou un mur entraîne les murs qui le partagent ; bouton « Coins liés » pour désactiver) ; longueur tapée au clavier pendant le tracé d'un mur (« 3,5 » = 3,5 m, « 350 cm », « 3500 » = mm, Entrée pour valider et enchaîner) ; repères d'accrochage visibles (carré = extrémité, triangle = mur, cercle = symbole, trait bleu = orthogonal) ; pièces types (chambre, salon, cuisine, salle de bain, WC, hall) avec porte et symboles, insérées au centre de la vue, dimensions modifiables, annulables en une fois.

- **v58** : jonctions de murs en onglet (angles non droits propres, plan et dossier PDF) ; « Organiser » (ordre et catégories des symboles) déplacé dans l'onglet Galerie, la palette du plan suit l'ordre choisi ; menus contextuels toujours entièrement visibles même quand leur contenu grandit (ex. ajout d'un disjoncteur derrière un différentiel).

- **v59** : jonctions de murs propres à 3 murs ou plus (T, croix, étoile) ; l'ordre/les catégories choisis dans la Galerie s'appliquent aussi à l'unifilaire (choix de symboles, éditeur) et aux élévations ; les six pièces types s'insèrent (correction des dimensions entières) ; pièces types modifiables : retoucher une pièce sur le plan puis « Modifier / enregistrer un modèle » (nouveau modèle, remplacer un modèle fourni, supprimer / rétablir l'original) — stockage local au navigateur.

- **v60** : les pièces types personnelles sont enregistrées dans le projet (elles suivent l'export/import et la synchronisation du projet) ; annuler peut retirer un modèle qu'on vient d'enregistrer.

- **v61** : jonctions de murs sans triangle vide quand un mur oblique démarre au milieu d'un autre (T) ; symbole « commutateur double allumage » redessiné dans l'unifilaire (même écriture que l'interrupteur simple, avec deux bras).

- **v62** : double allumage dans l'unifilaire : l'interrupteur est suivi d'une barre verticale d'où partent les lampes, l'une au-dessus de l'autre (fourche), comme sur les schémas de référence.

- **v63** : unifilaire : la terre et sa barrette se raccordent à la barre d'alimentation, entre le différentiel général (300 mA) et les différentiels 30 mA.

- **v63 (suite)** : nom du dossier automatique « AAAA-MM-JJ Client - Rue N° » (client et adresse du client, date modifiable dans Informations › Nom du dossier) ; un titre saisi à la main n'est plus remplacé, bouton pour revenir au nom automatique ; les projets existants gardent leur titre.

- **v64** : numérotation des lignes d'un circuit toujours 1, 2, 3… sans trou et dans l'ordre (renumérotation automatique après chaque modification) ; plusieurs doubles allumages l'un après l'autre ne se chevauchent plus (lignes espacées autour des fourches).
- **v65** : ordre de l'arrivée de l'unifilaire : câble avant compteur → disjoncteur général → compteur → câble après compteur → différentiel général 300 mA ; arrivée préremplie (TGBT, disjoncteur général 40 A 2P C 10 000, câbles `EXVB 4X16` et `XVB 4X10`, Diff300 type A 40 A) ; pose des deux câbles d'arrivée (souterrain avant compteur, sur paroi après), modifiable dans « Tableau et arrivée » et dessinée sur le câble.
- **v66** : arrivée de l'unifilaire : disjoncteur général avant le compteur (câble → disjoncteur général → compteur → câble → diff 300) ; plan de position : une sélection multiple s'agrandit ou se réduit en tirant un coin du cadre (le coin opposé reste fixe) ou en saisissant un pourcentage d'échelle (symboles gardent leur taille, escaliers mis à l'échelle).
- **v67** : raccourcis clavier — une lettre par outil du plan (V sélection, M mur, A arc, P porte, F fenêtre, B baie, E escalier, C colimaçon, S symbole, L lier, G grille, O orthogonal), indiquée dans l'infobulle de chaque bouton ; la touche « ? » (ou le bouton ?) ouvre la liste de tous les raccourcis.
- **v68** : vérifications en direct des circuits (pastille ⚠ dans la liste + détail) : protection ou câble absents, disjoncteur trop fort pour la section du câble (1,5 mm² → 16 A max, 2,5 mm² → 20 A max). Les règles sont dans `packages/core/src/derive/verifications.ts`, faciles à compléter.
- **v69** : mode chantier (bouton « Chantier » de l'en-tête, mémorisé) : barre de grands boutons en bas (sélection, symbole, mur, note, annuler, quitter), rangée de pose rapide (favoris, récents puis premiers symboles), note libre sur un symbole (aussi dans le panneau de sélection, enregistrée dans le projet), écran maintenu allumé.
- **v70** : mises à jour fiables sur smartphone — le service worker prend désormais la dernière version publiée en priorité (réseau d'abord, cache en secours hors ligne, cache HTTP contourné), recherche de mise à jour à chaque retour dans l'application, bandeau « Nouvelle version disponible — Recharger », et dans l'aide (?) : date de la version + bouton « Forcer la mise à jour » (les projets sont conservés).
