// Position du diplomate local, partagée entre l'interface et la scène 3D (mise à jour à chaque image).
export const local = {
  ready: false,
  x: 0,
  z: 0,
  rot: 0,
  /** Hauteur du saut au-dessus du sol, et vitesse verticale. */
  y: 0,
  vy: 0,
  place: 'map' as string,
  /** Vol de retour après une expulsion (horloge locale). */
  flight: null as null | { fx: number; fz: number; tx: number; tz: number; start: number },
  /** Le diplomate a-t-il le droit de se tenir en (x, z) ? Mis à jour par l'écran de jeu. */
  canEnter: (_x: number, _z: number): boolean => true,
  /** Appelé quand on bute contre un espace fermé (pour proposer de frapper à la porte). */
  onBlocked: (_x: number, _z: number): void => {},
};
