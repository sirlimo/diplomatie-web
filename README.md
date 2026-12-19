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
- **Bonus** : *Le Courrier de l'Europe* (journal d'époque généré à chaque phase) et saisons visuelles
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

## Diplomatie incarnée (étape 2)

- **Deux vues** (bouton en haut ou Tab, transition par les nuages) : 🗺️ *Ordres*, carte épurée vue de haut, nord en haut (glisser pour se déplacer, molette pour zoomer) ; 🎩 *Diplomate*, on y reste quel que soit le zoom.
- **Saisie des ordres** : clic sur une unité, puis sur sa destination (aperçu en pointillés au survol). Barre d'actions avec raccourcis : A avancer, T tenir, S soutenir, C convoyer, Échap annuler. Unité sélectionnée + clic droit sur une autre unité = soutien (de son mouvement prévu, si c'est la tienne).
- **Diplomate** : ZQSD/flèches, Maj pour courir, Espace pour sauter ; il s'arrête net devant un espace fermé ; expulsé, il rentre chez lui en avion.
- **Fenêtre vocale** toujours visible : micro, sourdine, choix du micro et de la sortie audio (Chrome/Edge pour la sortie).
- **Carte** : cases jointives sans interstice (frontières partagées simplifiées une seule fois dans `tools/build-map.mjs`), frontières épaisses, flottes toujours dans leur propre case.
- **Pions animés** : tanks (chenilles, tourelle qui vise, tir et fumée), vapeurs à aubes posés en mer (fumée, sillage, roulis), drapeaux qui flottent et changent de mains en s'abaissant puis se relevant.
- **Décor** : un monument par territoire terrestre, forêts denses selon la latitude, palais à colonnade et dôme. Les modèles sont procéduraux (pas de fichiers 3D externes) ; un modèle .glb libre peut être branché à la place.
- **Ton diplomate** marche sur la carte 3D (ZQSD/flèches, Maj pour courir, ou clic pour y aller), en barque sur la mer.
  Tout le monde voit les autres diplomates bouger en temps réel.
- **Chat vocal de proximité** en pair-à-pair (WebRTC, aucun compte externe) : on n'entend que les diplomates proches,
  le volume baisse avec la distance. Indicateur « parle » au-dessus des têtes.
- **Espaces fermables** : un joueur ferme ses frontières (ses centres et les terres qu'il occupe). Personne n'y entre, ne voit
  ni n'entend ce qui s'y passe, sauf ses invités. Entrée **sur invitation** ou en **frappant à la porte** (accepter/refuser).
- **Palais des congrès** dans chaque capitale, privé, décorable par son propriétaire : couleur des murs, sol, 12 objets
  (table de négociation, globe, trône, cheminée, lustre…). On y parle à huis clos.
- **Espionnage léger** : tout le monde est prévenu quand un diplomate entre dans un palais étranger (sans entendre).
- **Pigeons voyageurs** : délai selon la distance entre capitales, pigeon visible en vol, **interception** possible
  au-dessus des troupes étrangères (option de partie).
- **Traités signés** : secrets entre signataires ; leur **rupture** est annoncée à toute l'Europe.
- **Émotes** (touches 1 à 8) : saluer, poignée de main, révérence, trinquer, rire, réfléchir, colère, coup de poing sur la table.
- **Replay cinématique** de toute la partie (onglet Historique), caméra en survol.

Limite connue : la voix passe en pair-à-pair avec des serveurs STUN publics ; derrière certains réseaux d'entreprise,
il faudra ajouter un serveur TURN (gratuit chez Metered ou Cloudflare) pour que tout le monde s'entende.

## Structure

```
shared/   moteur de règles, carte, bots, journal (TypeScript, testé avec Vitest)
server/   Express + Socket.IO : comptes, parties, échéances, persistance JSON
client/   React + Three.js (react-three-fiber) : carte 3D, saisie des ordres, animations
tools/    build-map.mjs : génère la géométrie des territoires depuis Natural Earth (domaine public)
```
