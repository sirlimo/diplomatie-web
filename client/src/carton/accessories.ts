// Accessoires en 3D posés sur la découpe : chapeaux, moustaches, cheveux, lunettes, et le badge du pays.
import * as THREE from 'three';

export const HATS = { aucun: 'Aucun', haut: 'Haut-de-forme', bicorne: 'Bicorne', melon: 'Chapeau melon', couronne: 'Couronne', beret: 'Béret', casque: 'Casque à pointe', fez: 'Fez' } as const;
export const MUSTACHES = { aucune: 'Aucune', guidon: 'En guidon', morse: 'En morse', fine: 'Fine' } as const;
export const HAIRS = { aucuns: 'Aucuns', perruque: 'Perruque poudrée', toupet: 'Toupet', boucles: 'Boucles' } as const;
export const GLASSES = { aucunes: 'Aucunes', monocle: 'Monocle', rondes: 'Lunettes rondes' } as const;
export type Hat = keyof typeof HATS; export type Mustache = keyof typeof MUSTACHES; export type Hair = keyof typeof HAIRS; export type Glasses = keyof typeof GLASSES;

const mat = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...o });
const black = mat('#1d1d20', { roughness: 0.55 });
const gold = mat('#d4a73c', { metalness: 0.85, roughness: 0.3 });
const brown = mat('#2e1f15', { roughness: 0.8 });
function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o;
}

export function buildHat(kind: Hat, accent: string) {
  const g = new THREE.Group();
  switch (kind) {
    case 'haut':
      g.add(mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.014, 40), black, 0, 0.007));
      g.add(mesh(new THREE.CylinderGeometry(0.125, 0.13, 0.3, 32), black, 0, 0.16));
      g.add(mesh(new THREE.CylinderGeometry(0.133, 0.133, 0.045, 32), mat('#6b1520'), 0, 0.04));
      break;
    case 'bicorne': {
      const s = new THREE.Shape(); s.moveTo(-0.27, 0); s.quadraticCurveTo(-0.2, 0.2, 0, 0.21); s.quadraticCurveTo(0.2, 0.2, 0.27, 0); s.quadraticCurveTo(0, 0.07, -0.27, 0);
      const geo = new THREE.ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2 }); geo.translate(0, 0, -0.045);
      g.add(mesh(geo, black));
      const coc = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 24), mat(accent), 0.12, 0.1, 0.06); coc.rotation.x = Math.PI / 2; g.add(coc);
      const coc2 = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 20), mat('#f3efe6'), 0.12, 0.1, 0.062); coc2.rotation.x = Math.PI / 2; g.add(coc2);
      break;
    }
    case 'melon':
      g.add(mesh(new THREE.SphereGeometry(0.13, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), black, 0, 0.02));
      g.add(mesh(new THREE.TorusGeometry(0.15, 0.02, 10, 40), black, 0, 0.02).rotateX(Math.PI / 2));
      g.add(mesh(new THREE.CylinderGeometry(0.131, 0.131, 0.03, 32), mat('#3a2a20'), 0, 0.035));
      break;
    case 'couronne': {
      const band = mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.08, 32, 1, true), mat('#d4a73c', { metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide }), 0, 0.04); g.add(band);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.add(mesh(new THREE.ConeGeometry(0.026, 0.08, 8), gold, Math.sin(a) * 0.12, 0.115, Math.cos(a) * 0.12));
        g.add(mesh(new THREE.SphereGeometry(0.013, 10, 8), gold, Math.sin(a) * 0.12, 0.16, Math.cos(a) * 0.12));
        g.add(mesh(new THREE.SphereGeometry(0.016, 10, 8), mat(i % 2 ? '#b0122a' : '#1f4fb0', { roughness: 0.2 }), Math.sin(a + 0.4) * 0.126, 0.04, Math.cos(a + 0.4) * 0.126));
      }
      g.add(mesh(new THREE.SphereGeometry(0.1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat('#8b1a2b', { roughness: 0.9 }), 0, 0.03));
      break;
    }
    case 'beret': {
      const b = mesh(new THREE.SphereGeometry(0.16, 28, 14), mat('#262a35', { roughness: 0.95 }), 0.03, 0.04); b.scale.set(1, 0.3, 1); b.rotation.z = -0.22; g.add(b);
      g.add(mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.03, 8), mat('#262a35'), 0.02, 0.09));
      break;
    }
    case 'casque': {
      const leather = mat('#1a1a1c', { roughness: 0.25, metalness: 0.2 });
      const dome = mesh(new THREE.SphereGeometry(0.135, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), leather, 0, 0.01); dome.scale.y = 1.05; g.add(dome);
      g.add(mesh(new THREE.ConeGeometry(0.02, 0.13, 12), gold, 0, 0.2));
      g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12), gold, 0, 0.14));
      g.add(mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.022, 32), gold, 0, 0.012));
      const plate = mesh(new THREE.CircleGeometry(0.045, 20), gold, 0, 0.07, 0.125); plate.rotation.x = -0.35; g.add(plate);
      break;
    }
    case 'fez': {
      const red = mat('#b3192b', { roughness: 0.9 });
      g.add(mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.17, 28), red, 0, 0.085));
      g.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 6), black, 0.03, 0.18).rotateZ(-0.9));
      g.add(mesh(new THREE.ConeGeometry(0.02, 0.07, 10), black, 0.08, 0.13));
      break;
    }
  }
  return g;
}

function tube(points: [number, number, number][], r: number, m: THREE.Material) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return mesh(new THREE.TubeGeometry(curve, 40, r, 10), m);
}
export function buildMustache(kind: Mustache) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    if (kind === 'guidon') {
      g.add(tube([[0, 0, 0.01], [s * 0.04, -0.008, 0.012], [s * 0.09, -0.004, 0.01], [s * 0.125, 0.02, 0.006], [s * 0.115, 0.045, 0.004], [s * 0.095, 0.035, 0.004]], 0.011, brown));
      g.add(mesh(new THREE.SphereGeometry(0.02, 12, 8), brown, s * 0.018, -0.004, 0.012));
    }
    if (kind === 'morse') for (let k = 0; k < 4; k++) {
      const b = mesh(new THREE.SphereGeometry(0.03, 12, 10), mat('#8a8278', { roughness: 1 }), s * (0.018 + k * 0.025), -0.012 - k * k * 0.006, 0.014);
      b.scale.set(0.8, 1.5, 0.6); b.rotation.z = s * 0.35; g.add(b);
    }
    if (kind === 'fine') g.add(tube([[s * 0.006, 0, 0.006], [s * 0.04, 0.002, 0.008], [s * 0.075, 0.008, 0.006]], 0.0045, black));
  }
  return g;
}
export function buildHair(kind: Hair) {
  const g = new THREE.Group();
  if (kind === 'perruque') {
    const w = mat('#eeeae2', { roughness: 0.95 });
    const cap = mesh(new THREE.SphereGeometry(0.115, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), w, 0, 0.0); cap.scale.set(1.05, 0.9, 0.8); g.add(cap);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      const c = mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.12, 16), w, s * 0.125, -0.03 - k * 0.06, 0); c.rotation.x = Math.PI / 2; g.add(c);
    }
  }
  if (kind === 'toupet') {
    const t = mesh(new THREE.SphereGeometry(0.11, 24, 14), mat('#3a2616', { roughness: 0.6 }), 0.01, 0.05, 0.02); t.scale.set(1.15, 0.6, 0.75); t.rotation.z = 0.2; g.add(t);
  }
  if (kind === 'boucles') {
    const m = mat('#24170f', { roughness: 0.9 });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI, ring = i % 2;
      g.add(mesh(new THREE.SphereGeometry(0.034, 10, 8), m, Math.cos(a) * (0.12 - ring * 0.03), Math.sin(a) * (0.09 - ring * 0.025) - 0.01, ring ? 0.03 : -0.01 + (i % 3) * 0.01));
    }
  }
  return g;
}
export function buildGlasses(kind: Glasses, dx: number, r: number) {
  const g = new THREE.Group();
  const glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 0.9, roughness: 0.05, transparent: true, opacity: 0.25 });
  if (kind === 'rondes') {
    for (const s of [-1, 1]) {
      g.add(mesh(new THREE.TorusGeometry(r, 0.005, 8, 32), black, s * dx, 0, 0));
      g.add(mesh(new THREE.CircleGeometry(r, 24), glass, s * dx, 0, 0));
      g.add(tube([[s * (dx + r), 0, 0], [s * (dx + r + 0.02), 0.005, -0.02], [s * (dx + r + 0.03), 0.005, -0.04]], 0.004, black));
    }
    g.add(tube([[-dx + r, 0, 0], [0, 0.012, 0.004], [dx - r, 0, 0]], 0.004, black));
  }
  if (kind === 'monocle') {
    g.add(mesh(new THREE.TorusGeometry(r, 0.0055, 8, 32), gold, dx, 0, 0));
    g.add(mesh(new THREE.CircleGeometry(r, 24), glass, dx, 0, 0));
    g.add(tube([[dx, -r, 0], [dx + 0.03, -r - 0.08, 0.01], [dx + 0.01, -r - 0.2, 0.005], [dx - 0.05, -r - 0.3, 0.004]], 0.0025, gold));
  }
  return g;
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
