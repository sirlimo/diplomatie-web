// Pions low poly : armée (soldat sur socle) et flotte (navire à voile).
export function ArmyModel({ color, ghost }: { color: string; ghost?: boolean }) {
  const mat = (c: string) => <meshStandardMaterial color={c} flatShading transparent={ghost} opacity={ghost ? 0.55 : 1} />;
  return (
    <group>
      <mesh position={[0, 0.05, 0]} castShadow>
        <cylinderGeometry args={[0.3, 0.34, 0.1, 6]} />
        {mat('#3b3326')}
      </mesh>
      <mesh position={[0, 0.34, 0]} castShadow>
        <cylinderGeometry args={[0.1, 0.2, 0.48, 5]} />
        {mat(color)}
      </mesh>
      <mesh position={[0, 0.66, 0]} castShadow>
        <icosahedronGeometry args={[0.12, 0]} />
        {mat('#f0d2b0')}
      </mesh>
      <mesh position={[0, 0.78, 0]} castShadow>
        <coneGeometry args={[0.1, 0.16, 5]} />
        {mat(color)}
      </mesh>
      <mesh position={[0.18, 0.5, 0]} rotation-z={-0.15} castShadow>
        <cylinderGeometry args={[0.015, 0.015, 0.7, 4]} />
        {mat('#5b4a35')}
      </mesh>
    </group>
  );
}

export function FleetModel({ color, ghost }: { color: string; ghost?: boolean }) {
  const mat = (c: string) => <meshStandardMaterial color={c} flatShading transparent={ghost} opacity={ghost ? 0.55 : 1} />;
  return (
    <group>
      <mesh position={[0, 0.1, 0]} castShadow scale={[1, 0.6, 0.45]}>
        <cylinderGeometry args={[0.42, 0.26, 0.3, 6, 1]} />
        {mat('#5a3d22')}
      </mesh>
      <mesh position={[0, 0.17, 0]} scale={[1, 1, 0.42]} castShadow>
        <cylinderGeometry args={[0.4, 0.4, 0.05, 6]} />
        {mat(color)}
      </mesh>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.02, 0.65, 4]} />
        {mat('#4a3a28')}
      </mesh>
      <mesh position={[0.08, 0.52, 0]} rotation-y={Math.PI / 2} scale={[0.05, 1, 1]} castShadow>
        <coneGeometry args={[0.24, 0.5, 3]} />
        {mat('#f5f0e1')}
      </mesh>
      <mesh position={[0, 0.88, 0]}>
        <boxGeometry args={[0.16, 0.08, 0.01]} />
        {mat(color)}
      </mesh>
    </group>
  );
}
