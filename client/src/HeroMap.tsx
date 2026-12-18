import { useMemo } from 'react';
import { initialState } from '@diplo/shared';
import { Board3D } from './three/Board3D';

/** Carte qui tourne doucement en fond d'écran (accueil et salon). */
export function HeroMap() {
  const state = useMemo(() => initialState(), []);
  return (
    <div className="hero-map">
      <Board3D state={state} arrows={[]} highlights={[]} cinematic />
    </div>
  );
}
