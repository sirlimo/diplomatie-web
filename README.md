# Diplomatie — version web

Le jeu de plateau Diplomatie, règles officielles inchangées, sur une carte 3D low poly de l'Europe de 1901,
avec résolution animée des ordres et parties en temps réel.

## Ce qui marche (V1)

- **Moteur de règles complet** (`shared/`) : 75 territoires, 34 centres, côtes multiples (Espagne, Saint-Pétersbourg, Bulgarie),
  mouvements, soutiens (et coupures), convois (plusieurs flottes, paradoxes résolus par la règle de Szykman), mouvement circulaire,
  face-à-face, retraites, constructions et dissolutions avec désordre civil, victoire à 18 centres, nul voté.
  Algorithme de résolution de Kruijswijk, vérifié par des cas du DATC (`npm test`).
- **Carte 3D** (`client/`, React + Three.js) : territoires extrudés à partir du vrai trait de côte, couleurs des puissances,
  drapeaux sur les centres, pions armées et flottes, décors (tour Eiffel, Big Ben, Kremlin, porte de Brandebourg, Colisée,
  Sainte-Sophie, grande roue de Vienne, moulin hollandais, campanile de Venise, Parthénon), montagnes et forêts.
- **Saisie des ordres au clic** : déplacer, soutenir, convoyer, tenir ; choix de la côte ; retraites ; constructions.
- **Résolution animée** : les unités avancent, rebondissent, sont délogées ; flèches colorées selon le résultat.
- **Temps réel** (Socket.IO) : ordres secrets jusqu'à la résolution, voyant « a validé » pour chaque puissance.
- **Rythme au choix** : sans limite (le tour passe quand tout le monde a validé) ou chronos par type de phase.
- **Bots** pour compléter une partie ; parties **privées** (lien d'invitation) ou **publiques** ; **spectateur**.
- **Historique et replay** de chaque phase, avec les ordres de tout le monde et leurs résultats.
- **Bonus déjà là** : *Le Courrier de l'Europe* (journal d'époque généré à chaque phase) et saisons visuelles
  (pétales au printemps, feuilles en automne, neige en hiver).
- **Comptes** Google et Discord (OAuth), plus un mode invité pour tester.

## Lancer en local

```bash
npm install
npm run dev        # serveur sur :3001, client sur http://localhost:5173
npm test           # tests du moteur de règles
```

## Héberger gratuitement

Le plus simple : **Render** (offre gratuite), un seul service qui sert le jeu et le temps réel.
1. Sur render.com : *New → Blueprint*, choisir ce dépôt (le fichier `render.yaml` configure tout).
2. Renseigner `PUBLIC_URL` (l'adresse donnée par Render, ex. `https://diplomatie.onrender.com`).
3. Google : console.cloud.google.com → Identifiants → ID client OAuth (application Web),
   URI de redirection `PUBLIC_URL/auth/google/callback`. Copier l'ID et le secret dans `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.
4. Discord : discord.com/developers → Application → OAuth2, redirection `PUBLIC_URL/auth/discord/callback`.
   Copier l'ID et le secret dans `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET`.

Limites de l'offre gratuite : le serveur s'endort après 15 min sans visite (réveil en ~1 min) et son disque n'est pas
permanent. Les parties sont stockées en JSON dans `data/` ; pour les garder entre deux redémarrages, la prochaine étape est
de brancher une base Postgres gratuite (Neon ou Supabase). `ALLOW_GUEST=0` coupe le mode invité.

## Feuille de route

**Étape 2 — Diplomatie incarnée**
- Avatar diplomate qui se déplace sur la carte 3D, chat **vocal de proximité** (WebRTC via LiveKit, offre gratuite).
- Espaces fermables : un joueur ferme son territoire, personne ne voit ni n'entend qui est dedans ;
  entrée sur invitation **et** accepter/refuser à la porte ; impossible d'entrer dans l'espace fermé d'un autre.
- **Palais des congrès** personnalisable pour chaque joueur.

**Étape 3 — Le sel du jeu**
- Pigeons voyageurs (délai selon la distance, interception en option).
- Traités signés (rupture visible de tous), espionnage léger (voir qui entre dans un palais), émotes du diplomate.
- Replay cinématique de fin de partie, mode spectateur enrichi, profil avec historique des parties.

## Structure

```
shared/   moteur de règles, carte, bots, journal (TypeScript, testé avec Vitest)
server/   Express + Socket.IO : comptes, parties, échéances, persistance JSON
client/   React + Three.js (react-three-fiber) : carte 3D, saisie des ordres, animations
tools/    build-map.mjs : génère la géométrie des territoires depuis Natural Earth (domaine public)
```
