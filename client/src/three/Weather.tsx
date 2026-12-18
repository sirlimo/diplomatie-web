import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Season } from '@diplo/shared';

/** Saisons visuelles : neige en hiver, feuilles en automne, pétales au printemps. */
export function Weather({ season }: { season: Season }) {
  const count = season === 'W' ? 1600 : 500;
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const a = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      a[i * 3] = (Math.random() - 0.5) * 50;
      a[i * 3 + 1] = Math.random() * 12;
      a[i * 3 + 2] = (Math.random() - 0.5) * 44;
    }
    return a;
  }, [count]);
  useFrame((_, dt) => {
    const p = ref.current?.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!p) return;
    const speed = season === 'W' ? 1.2 : 0.7;
    for (let i = 0; i < count; i++) {
      let y = p.getY(i) - dt * speed * (0.6 + (i % 7) / 10);
      if (y < 0) y = 12;
      p.setY(i, y);
      p.setX(i, p.getX(i) + Math.sin(y * 2 + i) * dt * 0.15);
    }
    p.needsUpdate = true;
  });
  const color = season === 'W' ? '#ffffff' : season === 'F' ? '#d9822b' : '#ffc4dc';
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={color} size={season === 'W' ? 0.09 : 0.11} transparent opacity={0.85} depthWrite={false} />
    </points>
  );
}
