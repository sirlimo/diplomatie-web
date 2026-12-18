// Position du diplomate local, partagée entre l'interface et la scène 3D (mise à jour à chaque image).
export const local = {
  ready: false,
  x: 0,
  z: 0,
  rot: 0,
  place: 'map' as string,
  target: null as null | { x: number; z: number },
};
