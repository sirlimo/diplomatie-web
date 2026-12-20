// Le badge du pays : la seule pièce en 3D (une épingle en métal), les autres accessoires sont en carton (stickers.ts).
import * as THREE from 'three';

const mat = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o;
}
/** Badge rond à épingle, avec le drapeau du pays. */
export function buildBadge(flag: THREE.Texture) {
  flag.center.set(0.5, 0.5); flag.rotation = Math.PI / 2;   // le disque du cylindre tourne la texture d'un quart de tour
  const g = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.06, 0.06, 0.01, 40);
  const b = new THREE.Mesh(geo, [mat('#cfcfcf', { metalness: 0.9, roughness: 0.25 }), new THREE.MeshStandardMaterial({ map: flag, roughness: 0.35 }), mat('#999')]);
  b.rotation.x = Math.PI / 2; b.castShadow = true; g.add(b);
  const rim = mesh(new THREE.TorusGeometry(0.06, 0.004, 8, 40), mat('#d8d8d8', { metalness: 0.9, roughness: 0.2 }), 0, 0, 0.005); g.add(rim);
  g.rotation.z = -0.12;
  return g;
}
