// Fourrure par « coquilles » (shell texturing) : chaque maillage est redessiné N fois,
// légèrement gonflé le long de sa normale ; un bruit par cellule ne garde que les brins.
// Les UV des géométries sont exprimés en mètres, pour une densité de poils uniforme.
import * as THREE from 'three';

export interface FurKind {
  shells: THREE.MeshStandardMaterial[];
  setColor(c: THREE.ColorRepresentation): void;
  setLength(l: number): void;
}

export function makeFur(opts: { shells: number; length: number; density: number; color: THREE.ColorRepresentation; curl?: number }): FurKind {
  const uniforms = { uFurLen: { value: opts.length }, uDensity: { value: opts.density }, uCurl: { value: opts.curl ?? 0.6 } };
  const shells: THREE.MeshStandardMaterial[] = [];
  for (let i = 0; i < opts.shells; i++) {
    const t = i / (opts.shells - 1);
    const m = new THREE.MeshStandardMaterial({ color: opts.color, roughness: 0.95, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uShell = { value: t };
      sh.uniforms.uFurLen = uniforms.uFurLen;
      sh.uniforms.uDensity = uniforms.uDensity;
      sh.uniforms.uCurl = uniforms.uCurl;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uShell; uniform float uFurLen; varying vec2 vFurUv; attribute float furCut; varying float vKeep;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vFurUv = uv;
          vKeep = 1.0 - furCut;   // furCut absent = 0 : fourrure entière ; 1 = rasée
          transformed += normalize(objectNormal) * uShell * uFurLen * vKeep;
          transformed.y -= uShell * uShell * uFurLen * 0.35;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uShell; uniform float uDensity; uniform float uCurl; varying vec2 vFurUv; varying float vKeep;
          float fh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          vec2 g = vFurUv * uDensity;
          vec2 cell = floor(g);
          float h = fh(cell);
          float ang = fh(cell + 3.7) * 6.2832;
          vec2 f = fract(g) - 0.5 - vec2(cos(ang), sin(ang)) * uShell * uCurl * 0.5;
          // mèches : les pointes des poils se rapprochent du centre de leur touffe
          vec2 gc = vFurUv * uDensity / 5.0;
          vec2 clump = (floor(gc) + 0.5 + (vec2(fh(floor(gc) + 9.1), fh(floor(gc) + 4.7)) - 0.5) * 0.6) * 5.0;
          f -= (clump - (cell + 0.5)) * uShell * uShell * 0.28;
          float len = mix(0.55, 1.0, h);
          if (uShell > 0.0) {
            if (uShell > len * vKeep) discard;
            if (length(f) > 0.62 * (1.0 - uShell / len) + 0.04) discard;
          }`)
        .replace('#include <emissivemap_fragment>', `
          // reflet satiné le long des poils, plus marqué aux pointes et en bord de silhouette
          float rimF = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          diffuseColor.rgb *= 1.0 + 0.45 * rimF * rimF * uShell;
          #include <emissivemap_fragment>`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          diffuseColor.rgb *= mix(0.32, 1.08, pow(uShell, 0.8)) * mix(0.82, 1.12, fh(cell + 1.3));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.3 + 0.05, uShell * uShell * 0.55);   // pointes plus claires`);
    };
    m.customProgramCacheKey = () => 'fur';
    shells.push(m);
  }
  return {
    shells,
    setColor(c) { for (const m of shells) m.color.set(c); },
    setLength(l) { uniforms.uFurLen.value = l; },
  };
}

/** Ajoute à `mesh` ses coquilles de fourrure (enfants partageant la géométrie). */
export function furrify(mesh: THREE.Mesh, fur: FurKind) {
  mesh.material = fur.shells[0];
  for (let i = 1; i < fur.shells.length; i++) {
    const s = new THREE.Mesh(mesh.geometry, fur.shells[i]);
    s.frustumCulled = false;
    s.renderOrder = i;
    mesh.add(s);
  }
  mesh.frustumCulled = false;
  return mesh;
}

/** Multiplie les UV d'une géométrie (pour les ramener en mètres). */
export function scaleUv(g: THREE.BufferGeometry, su: number, sv: number) {
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  return g;
}
