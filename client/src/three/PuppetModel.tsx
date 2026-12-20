// Le personnage en carton dans une scène react-three-fiber.
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import type { PuppetCfg } from '@diplo/shared';
import { Puppet, type PuppetDrive } from '../carton/puppet';

/** `drive` est relu à chaque image (une fonction, pour ne pas re-rendre React à chaque mot). */
export function PuppetModel({ cfg, power, drive, scale = 1 }: { cfg: PuppetCfg; power: string; drive: (t: number) => PuppetDrive; scale?: number }) {
  const key = `${power}|${JSON.stringify(cfg)}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const puppet = useMemo(() => new Puppet(cfg, power), [key]);
  useEffect(() => () => puppet.dispose(), [puppet]);
  useFrame(({ clock }, dt) => { const t = clock.elapsedTime; puppet.tick(t, dt, drive(t)); });
  return <primitive object={puppet.root} scale={scale} />;
}
