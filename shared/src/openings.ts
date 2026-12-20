// Ouvertures classiques du printemps 1901, par puissance (noms et coups d'après la littérature
// du jeu, notamment « Naming the Openings » de la Diplomatic Pouch).
import { parseOrder } from './orders';
import type { Power } from './map';
import type { Order } from './types';

export interface Opening {
  id: string;
  name: string;
  /** Style en un mot (affiché comme étiquette). */
  style: 'Équilibrée' | 'Défensive' | 'Offensive' | 'Surprise';
  /** Ce que vise l'ouverture et avec qui s'entendre. */
  idea: string;
  /** Ce qu'il faut surveiller. */
  risk: string;
  /** Suite conseillée à l'automne 1901. */
  autumn: string;
  orders: string[];
}

export const OPENINGS: Record<Power, Opening[]> = {
  AUS: [
    {
      id: 'aus-shun', name: 'Hongrie du Sud', style: 'Équilibrée',
      idea: 'La plus jouée : la Serbie tombe à l\'automne, la flotte vise la Grèce. Bon accord possible avec l\'Italie.',
      risk: 'Galicie laissée vide : la Russie peut s\'y installer.',
      autumn: 'Prendre la Serbie, viser la Grèce avec la flotte d\'Albanie (soutenue par la Serbie).',
      orders: ['F tri - alb', 'A vie - bud', 'A bud - ser'],
    },
    {
      id: 'aus-gal', name: 'Gambit des Balkans, variante Galicie', style: 'Défensive',
      idea: 'Même poussée vers la Serbie, mais Vienne bloque la Galicie face à la Russie.',
      risk: 'Trieste se vide : il faut avoir confiance en l\'Italie.',
      autumn: 'Prendre la Serbie et la Grèce ; garder un œil sur Varsovie.',
      orders: ['F tri - alb', 'A bud - ser', 'A vie - gal'],
    },
    {
      id: 'aus-tri', name: 'Gambit des Balkans, variante Trieste', style: 'Défensive',
      idea: 'Vienne protège Trieste contre une attaque italienne.',
      risk: 'Rien en Galicie : la Russie a le champ libre au nord.',
      autumn: 'Serbie avec l\'armée de Budapest ; Trieste reste gardée.',
      orders: ['F tri - alb', 'A bud - ser', 'A vie - tri'],
    },
    {
      id: 'aus-hedge', name: 'Hérisson', style: 'Surprise',
      idea: 'Trois rebonds probables pour fermer toutes les portes : Venise, Roumanie, Galicie.',
      risk: 'Ne gagne rien tout de suite et vexe tous les voisins.',
      autumn: 'Reprendre la Serbie ; profiter des voisins qui ont dû se défendre.',
      orders: ['F tri - ven', 'A bud - rum', 'A vie - gal'],
    },
  ],
  ENG: [
    {
      id: 'eng-north', name: 'Ouverture Nord (Yorkshire)', style: 'Équilibrée',
      idea: 'La classique : la Norvège à l\'automne par convoi ou par la flotte, la mer du Nord tenue.',
      risk: 'Manche laissée à la France.',
      autumn: 'F nwg ou convoi mer du Nord : prendre la Norvège ; l\'autre unité couvre Londres.',
      orders: ['F edi - nwg', 'F lon - nth', 'A lvp - yor'],
    },
    {
      id: 'eng-edi', name: 'Ouverture Nord (Édimbourg)', style: 'Équilibrée',
      idea: 'Armée prête à être convoyée vers la Norvège tandis que la flotte vise la Russie.',
      risk: 'Londres reste peu couverte face à la Manche.',
      autumn: 'Convoi de l\'armée vers la Norvège par la mer du Nord.',
      orders: ['F edi - nwg', 'F lon - nth', 'A lvp - edi'],
    },
    {
      id: 'eng-split', name: 'Les Partages', style: 'Défensive',
      idea: 'Une flotte au nord, une dans la Manche : on garde la Norvège en vue sans laisser la France approcher.',
      risk: 'La France prend souvent mal une flotte dans la Manche.',
      autumn: 'F nwg - nwy ; la flotte de la Manche décide entre Brest et la Belgique.',
      orders: ['F edi - nwg', 'F lon - eng', 'A lvp - yor'],
    },
    {
      id: 'eng-fra', name: 'Attaque française', style: 'Offensive',
      idea: 'Tout sur la France avec l\'aide de l\'Allemagne : Manche et pays de Galles pour débarquer.',
      risk: 'La Norvège peut échapper ; la Russie en profite au nord.',
      autumn: 'Convoyer l\'armée du pays de Galles vers Brest ou la Picardie.',
      orders: ['F lon - eng', 'F edi - nth', 'A lvp - wal'],
    },
  ],
  FRA: [
    {
      id: 'fra-pic', name: 'Ouverture Picardie', style: 'Équilibrée',
      idea: 'L\'Espagne et le Portugal au sud, la Belgique visée par la Picardie.',
      risk: 'Bourgogne vide : l\'Allemagne peut y entrer.',
      autumn: 'Espagne, Portugal (flotte de l\'Atlantique), Belgique depuis la Picardie.',
      orders: ['F bre - mao', 'A par - pic', 'A mar - spa'],
    },
    {
      id: 'fra-bur', name: 'Ouverture Bourgogne', style: 'Équilibrée',
      idea: 'La plus courante : Bourgogne pour protéger Paris et Marseille, l\'Espagne au sud.',
      risk: 'L\'Allemagne voit souvent la Bourgogne comme une menace.',
      autumn: 'Espagne et Portugal ; la Bourgogne peut entrer en Belgique.',
      orders: ['F bre - mao', 'A par - bur', 'A mar - spa'],
    },
    {
      id: 'fra-mag', name: 'Ouverture Maginot', style: 'Défensive',
      idea: 'Bourgogne prise à coup sûr grâce au soutien de Marseille : rien ne passe à l\'est.',
      risk: 'L\'Espagne attend l\'automne : un seul centre neuf en 1901.',
      autumn: 'Marseille vers l\'Espagne, flotte vers le Portugal, Bourgogne vers la Belgique.',
      orders: ['F bre - mao', 'A par - bur', 'A mar S A par - bur'],
    },
    {
      id: 'fra-eng', name: 'Attaque anglaise', style: 'Offensive',
      idea: 'Flotte dans la Manche et armée en Picardie : on prépare un débarquement en Angleterre.',
      risk: 'L\'Espagne et le Portugal attendent ; l\'Angleterre réagit vite.',
      autumn: 'Belgique depuis la Picardie, ou convoi vers Londres / le pays de Galles.',
      orders: ['F bre - eng', 'A par - pic', 'A mar - bur'],
    },
  ],
  GER: [
    {
      id: 'ger-den', name: 'Blitzkrieg danois', style: 'Équilibrée',
      idea: 'Danemark par la flotte, Hollande ou Belgique via la Ruhr : deux centres à l\'automne.',
      risk: 'Munich se vide : surveiller la France et l\'Autriche au Tyrol.',
      autumn: 'Flotte reste au Danemark, Ruhr - Hollande ou Belgique, Kiel - Hollande.',
      orders: ['F kie - den', 'A ber - kie', 'A mun - ruh'],
    },
    {
      id: 'ger-hol', name: 'Blitzkrieg hollandais', style: 'Équilibrée',
      idea: 'Hollande tout de suite par la flotte, Danemark à l\'automne par l\'armée de Kiel.',
      risk: 'Le Danemark peut être disputé par la Russie ou l\'Angleterre.',
      autumn: 'Kiel - Danemark, Ruhr - Belgique soutenue par la Hollande.',
      orders: ['F kie - hol', 'A ber - kie', 'A mun - ruh'],
    },
    {
      id: 'ger-bur', name: 'Ouverture Bourgogne', style: 'Offensive',
      idea: 'Munich entre en Bourgogne contre la France, souvent avec l\'Angleterre.',
      risk: 'Grosse tension avec la France dès le premier tour.',
      autumn: 'Hollande et Danemark ; la Bourgogne menace Paris, Marseille ou la Belgique.',
      orders: ['F kie - hol', 'A ber - kie', 'A mun - bur'],
    },
    {
      id: 'ger-barb', name: 'Barbarossa', style: 'Offensive',
      idea: 'Armées vers la Prusse et la Silésie : attaque immédiate de la Russie à Varsovie.',
      risk: 'L\'ouest est dégarni ; il faut un accord avec la France.',
      autumn: 'Varsovie avec soutien ; la flotte prend le Danemark.',
      orders: ['F kie - den', 'A ber - pru', 'A mun - sil'],
    },
  ],
  ITA: [
    {
      id: 'ita-lep', name: 'Lépante', style: 'Équilibrée',
      idea: 'Avec l\'Autriche contre la Turquie : convoi de l\'armée d\'Apulie vers Tunis, puis la Turquie.',
      risk: 'Venise doit rester en paix avec l\'Autriche.',
      autumn: 'F ion C A apu - tun ; Venise tient.',
      orders: ['F nap - ion', 'A rom - apu', 'A ven H'],
    },
    {
      id: 'ita-tyr', name: 'Attaque tyrolienne', style: 'Offensive',
      idea: 'Tyrol puis Trieste ou Vienne : attaque de l\'Autriche, idéalement avec la Russie.',
      risk: 'Si l\'Autriche a deviné, on n\'avance pas et on la fâche.',
      autumn: 'Tyrol - Trieste soutenu par Venise ; la flotte prend Tunis.',
      orders: ['F nap - ion', 'A ven - tyr', 'A rom - ven'],
    },
    {
      id: 'ita-stab', name: 'Lépante perfide', style: 'Surprise',
      idea: 'Venise entre directement à Trieste pendant que Rome relaie.',
      risk: 'Coup de poignard : l\'Autriche ne vous croira plus.',
      autumn: 'Tenir Trieste, prendre Tunis avec la flotte.',
      orders: ['F nap - ion', 'A ven - tri', 'A rom - ven'],
    },
    {
      id: 'ita-fra', name: 'Attaque française', style: 'Offensive',
      idea: 'Piémont et mer Tyrrhénienne pour menacer Marseille et l\'Espagne.',
      risk: 'Tunis attend ; l\'Autriche peut profiter de Venise dégarnie.',
      autumn: 'Piémont - Marseille, la flotte vers le golfe du Lion ou Tunis.',
      orders: ['F nap - tys', 'A ven - pie', 'A rom - ven'],
    },
  ],
  RUS: [
    {
      id: 'rus-sdef', name: 'Défense du Sud', style: 'Défensive',
      idea: 'Mer Noire, Galicie et Ukraine : le sud est bouclé, la Suède visée au nord.',
      risk: 'Peut inquiéter à la fois l\'Autriche et la Turquie.',
      autumn: 'Golfe de Botnie - Suède, Ukraine ou mer Noire vers la Roumanie.',
      orders: ['F stp/sc - bot', 'F sev - bla', 'A war - gal', 'A mos - ukr'],
    },
    {
      id: 'rus-tur', name: 'Attaque turque', style: 'Offensive',
      idea: 'Avec l\'Autriche contre la Turquie : Sébastopol reste couverte, la Roumanie est prise.',
      risk: 'Rien au nord pour défendre Saint-Pétersbourg et Varsovie.',
      autumn: 'Roumanie, Suède, et pression sur Ankara par la mer Noire.',
      orders: ['F stp/sc - bot', 'F sev - bla', 'A mos - sev', 'A war - ukr'],
    },
    {
      id: 'rus-oct', name: 'La Pieuvre', style: 'Équilibrée',
      idea: 'Moscou monte à Saint-Pétersbourg pour prendre la Norvège, tout en gardant le sud.',
      risk: 'Moscou se vide ; l\'Angleterre se sent visée.',
      autumn: 'Saint-Pétersbourg - Norvège, Botnie - Suède, Galicie ou mer Noire selon les voisins.',
      orders: ['F stp/sc - bot', 'F sev - bla', 'A mos - stp', 'A war - gal'],
    },
    {
      id: 'rus-sqd', name: 'Le Calmar', style: 'Surprise',
      idea: 'Comme la Pieuvre, mais l\'Ukraine plutôt que la Galicie : plus amical pour l\'Autriche.',
      risk: 'Varsovie est exposée à une armée autrichienne en Galicie.',
      autumn: 'Norvège, Suède, Roumanie.',
      orders: ['F stp/sc - bot', 'F sev - bla', 'A mos - stp', 'A war - ukr'],
    },
  ],
  TUR: [
    {
      id: 'tur-ratt', name: 'Attaque russe', style: 'Offensive',
      idea: 'La plus jouée : mer Noire, Bulgarie et Arménie mettent la pression sur Sébastopol.',
      risk: 'Constantinople reste vide quelques tours.',
      autumn: 'Garder la Bulgarie ; Arménie - Sébastopol avec la mer Noire, ou Roumanie.',
      orders: ['F ank - bla', 'A con - bul', 'A smy - arm'],
    },
    {
      id: 'tur-rdef', name: 'Défense russe', style: 'Défensive',
      idea: 'Même début mais Smyrne glisse à Constantinople : rien ne passe, la Bulgarie est acquise.',
      risk: 'Moins de pression sur la Russie.',
      autumn: 'Bulgarie, puis Grèce ou Roumanie selon l\'Autriche et la Russie.',
      orders: ['F ank - bla', 'A con - bul', 'A smy - con'],
    },
    {
      id: 'tur-west', name: 'Ouverture occidentale', style: 'Surprise',
      idea: 'Pas de mer Noire : paix avec la Russie, la flotte part vers l\'Égée et l\'Italie.',
      risk: 'Ankara reste à portée de la flotte russe.',
      autumn: 'Constantinople - mer Égée, Bulgarie - Grèce.',
      orders: ['F ank - con', 'A con - bul', 'A smy H'],
    },
  ],
};

/** Ordres d'une ouverture, prêts à être soumis. */
export const openingOrders = (o: Opening): Order[] => o.orders.map((t) => parseOrder(t).order);

/** Ce qu'il faut faire pendant chaque phase (affiché à chaque changement de tour). */
export const PHASE_HELP: Record<'M' | 'R' | 'A', { title: string; steps: string[] }> = {
  M: {
    title: 'Mouvements',
    steps: [
      'Donne un ordre à chacune de tes unités : clique l\'unité puis choisis Tenir, Avancer, Soutenir ou Convoyer.',
      'Négocie : passe en vue Diplomate pour parler aux autres, ou envoie un pigeon.',
      'Clique « Valider mes ordres ». Les ordres restent secrets jusqu\'à la résolution.',
    ],
  },
  R: {
    title: 'Retraites',
    steps: [
      'Une unité délogée doit reculer vers une case libre voisine, ou être dissoute.',
      'On ne peut pas reculer vers la case d\'où venait l\'attaque, ni vers une case disputée.',
    ],
  },
  A: {
    title: 'Ajustements',
    steps: [
      'Chaque centre détenu nourrit une unité.',
      'Plus de centres que d\'unités : construis dans tes centres d\'origine libres. Moins : retire des unités.',
    ],
  },
};
