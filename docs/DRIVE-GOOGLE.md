# Enregistrement automatique dans Google Drive

Deux méthodes, au choix (elles peuvent aussi servir ensemble). Elles se règlent depuis le bouton **Drive** (icône de nuage) de l'en-tête.

## A. Ordinateur (Chrome ou Edge) : le dossier « Google Drive pour ordinateur »

1. Installer « Google Drive pour ordinateur » et créer un dossier dans Drive (par exemple `Dessin RGIE`).
2. Dans l'application : **Drive → Choisir le dossier…** et désigner ce dossier. À faire une seule fois.
3. Le projet est ensuite réécrit à chaque modification (`<titre>.dessin-rgie.json`). Les exports vont dans le sous-dossier `Exports`.
4. De temps en temps, le navigateur redemande l'accès au dossier : appuyer sur **Réautoriser l'accès**.

## B. Tablette, téléphone (ou ordinateur) : Google Drive direct

L'application envoie elle-même les fichiers dans un dossier **Dessin RGIE** créé à la racine de votre Drive (avec un sous-dossier `Exports`).
Elle n'a accès **qu'aux fichiers qu'elle a créés** (droit `drive.file`) : jamais au reste de votre Drive.

Il faut créer **une seule fois** un « identifiant client » Google (gratuit, environ 10 minutes) :

1. Aller sur <https://console.cloud.google.com/> et créer un projet (nom libre, par exemple `Dessin RGIE`).
2. **API et services → Bibliothèque** : chercher **Google Drive API** et cliquer sur **Activer**.
3. **API et services → Écran de consentement OAuth** (ou « Google Auth Platform ») :
   - type d'utilisateur : **Externe** ;
   - nom de l'application : `Dessin RGIE`, votre adresse e-mail comme assistance et contact ;
   - **Accès aux données (scopes)** : ajouter `.../auth/drive.file` ;
   - **Utilisateurs de test** : ajouter votre adresse Gmail (et celles des collègues qui s'en serviront) ;
   - à ma connaissance, en état « Test » Google redemande le consentement environ tous les 7 jours ; passer l'application **En production** supprime cette limite (le droit `drive.file` n'exige pas de validation par Google pour un petit usage).
4. **API et services → Identifiants → Créer des identifiants → ID client OAuth** :
   - type d'application : **Application Web** ;
   - **Origines JavaScript autorisées** : l'adresse du site, **sans chemin et sans `/` final**, par exemple `https://votre-compte.github.io` ;
   - aucune « URI de redirection » n'est nécessaire.
5. Copier l'**ID client** (il se termine par `.apps.googleusercontent.com`). Ce n'est pas un secret.
6. Sur la tablette ou le téléphone, ouvrir l'application, puis **Drive → Identifiant client Google** : coller l'ID, puis **Se connecter à Google**. Google affiche peut-être « application non validée » : **Paramètres avancés → Accéder à Dessin RGIE**, puis autoriser.

### Au quotidien

- La connexion Google dure **1 heure**. L'application tente de la renouveler discrètement ; si ce n'est pas possible, le point du bouton Drive devient orange : appuyer sur **Reconnecter** (un seul appui).
- Hors ligne, rien n'est perdu : le projet reste dans l'application et part au prochain enregistrement une fois reconnecté.
- Sur iPhone / iPad, utiliser Safari ; une application ajoutée à l'écran d'accueil peut bloquer la fenêtre de connexion Google.
- Pour couper l'accès : bouton **Se déconnecter**, ou <https://myaccount.google.com/permissions>.
