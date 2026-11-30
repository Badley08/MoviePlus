# MoviePlus

![MoviePlus](public/movieplus.svg)

**Une interface de découverte et de lecture de films et de séries, conçue avec Vue 3.**
MoviePlus réunit catalogue, recherche, bibliothèque personnelle et lecteur dans une interface en français.

[![Licence GNU GPL v2](https://img.shields.io/badge/licence-GNU%20GPL%20v2-blue.svg)](https://github.com/Badley08/MoviePlus/blob/main/LICENSE)
[![Vue 3](https://img.shields.io/badge/Vue.js-3-4FC08D?logo=vuedotjs&logoColor=white)](https://vuejs.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-5FA04E?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Dépôt GitHub](https://img.shields.io/badge/GitHub-Badley08%2FMoviePlus-181717?logo=github)](https://github.com/Badley08/MoviePlus)

[Fonctionnalités](#fonctionnalités) · [Démarrage rapide](#démarrage-rapide) · [Architecture](#architecture) · [Configuration](#configuration) · [Licence](#licence)

> **À propos des médias :** MoviePlus ne stocke ni n’héberge de films ou de séries. Le catalogue et les lecteurs intégrés dépendent de services tiers. Utilisez uniquement des contenus et des sources auxquels vous êtes légalement autorisé à accéder; leur disponibilité et leurs conditions ne dépendent pas de MoviePlus.

## Fonctionnalités

- Parcourir les tendances et découvrir des films et séries à partir du catalogue TMDB.
- Rechercher et filtrer le catalogue, consulter les fiches et les détails.
- Ouvrir les lecteurs intégrés proposés par des services tiers.
- Gérer les favoris, l’historique, la progression de lecture et la reprise.
- Personnaliser l’apparence, les animations, la qualité et les préférences.
- Créer un compte et synchroniser les données avec Firebase, si le service est configuré.
- Utiliser l’interface adaptative dans le navigateur ou préparer la plateforme Android avec Capacitor.

## Technologies

| Domaine | Technologies |
| --- | --- |
| Interface | Vue 3, Vue Router, Pinia |
| Développement et compilation | Vite 8 |
| Catalogue | API TMDB |
| Comptes et synchronisation | Firebase Authentication et Cloud Firestore REST |
| Lecteur | Video.js, Shaka Player, hls.js et Plyr |
| Application mobile | Capacitor Android |

## Démarrage rapide

### Prérequis

- Node.js `22.18+` ou `24.12+` (conformément à `package.json`).
- npm.
- Une clé API TMDB pour charger le catalogue.
- Une configuration Firebase si vous souhaitez activer les comptes et la synchronisation.

### Installation

```powershell
git clone https://github.com/Badley08/MoviePlus.git
Set-Location MoviePlus
npm ci
Copy-Item .env.example .env.local
```

Renseignez les variables nécessaires dans `.env.local` (voir [Configuration](#configuration)), puis lancez le serveur de développement :

```powershell
npm run dev
```

Pour créer et prévisualiser une compilation de production :

```powershell
npm run build
npm run preview
```

Le proxy local optionnel se lance séparément avec `npm run proxy`. Il écoute uniquement sur `127.0.0.1`, aux ports `8888` et `8787`.

### Android

Après avoir installé Android Studio et configuré le SDK Android :

```powershell
npx cap sync android
npx cap open android
```

## Configuration

`.env.example` documente les variables attendues. Copiez-le en `.env.local` et fournissez vos propres valeurs :

| Variable | Requise | Utilisation |
| --- | --- | --- |
| `VITE_TMDB_API_KEY` | Oui | Requêtes de catalogue vers TMDB |
| `VITE_FIREBASE_API_KEY` | Pour Firebase | Authentification et accès REST |
| `VITE_FIREBASE_AUTH_DOMAIN` | Pour Firebase | Configuration de l’application Web Firebase |
| `VITE_FIREBASE_PROJECT_ID` | Pour Firebase | Projet Firebase utilisé pour la synchronisation |
| `VITE_FIREBASE_STORAGE_BUCKET` | Facultative | Configuration de l’application Web Firebase |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Facultative | Configuration de l’application Web Firebase |
| `VITE_FIREBASE_APP_ID` | Facultative | Configuration de l’application Web Firebase |
| `VITE_FIREBASE_MEASUREMENT_ID` | Facultative | Configuration Analytics Firebase |

Les variables préfixées par `VITE_` sont incorporées au code client livré au navigateur. N’y placez jamais de mot de passe, de clé privée ou de secret serveur. Restreignez les clés de navigateur chez leurs fournisseurs (domaines autorisés, quotas et règles Firebase) et configurez les règles Firestore avant d’activer la synchronisation.

MoviePlus utilise l’API TMDB, mais n’est ni approuvé ni certifié par TMDB. Consultez les [conditions d’utilisation de TMDB](https://www.themoviedb.org/terms-of-use) et sa [documentation API](https://developer.themoviedb.org/docs).

## Architecture

```mermaid
flowchart LR
    Browser["Navigateur / Android WebView"]
    App["Vue 3 — App.vue"]
    Store["Pinia — état et actions"]
    Local["localStorage — préférences et bibliothèque"]
    Catalog["Service catalogue"]
    TMDB["API TMDB"]
    Account["Service de compte"]
    Firebase["Firebase Auth / Firestore REST"]
    Player["Lecteur intégré"]
    Sources["Services tiers de lecture"]

    Browser --> App
    App <--> Store
    Store <--> Local
    App --> Catalog
    Catalog --> TMDB
    Store --> Account
    Account --> Firebase
    App --> Player
    Player --> Sources
```

## Scripts npm

| Commande | Description |
| --- | --- |
| `npm run dev` | Démarre Vite en mode développement. |
| `npm run build` | Compile l’application pour la production. |
| `npm run preview` | Sert localement la compilation de production. |
| `npm run proxy` | Lance le proxy local optionnel. |

## Contributions

Les contributions sont les bienvenues : ouvrez une issue pour signaler un problème ou proposer une amélioration, puis soumettez une pull request avec une description claire et concise.

## Licence

MoviePlus est distribué sous licence [GNU General Public License, version 2](LICENSE) (GPL-2.0-only). Les services tiers, leurs API, leurs lecteurs et les contenus auxquels ils donnent accès restent soumis à leurs propres conditions et licences.
