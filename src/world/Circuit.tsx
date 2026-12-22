import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import type { TierProfile } from '../game/renderTier';
import { useGame } from '../game/store';
import { Course } from './course';
import { Kit } from './kit';
import { CIRCUIT_VIEW, grandPrix } from './circuitScenery';

/** The purpose-built Grand Prix circuit: flat run-off, continuous walls, pits and grandstands. */
export function Circuit({ profile }: { profile: TierProfile }) {
  const world = useMemo(() => {
    const kit = new Kit();
    grandPrix(kit, profile.dense);
    return kit.finish();
  }, [profile.dense]);
  useEffect(() => () => world.dispose(), [world]);
  useFrame(({ camera, clock }) =>
    world.tick(camera, useGame.getState().settings.reducedMotion ? 0 : clock.elapsedTime, CIRCUIT_VIEW * profile.fogScale),
  );
  return (
    <>
      <primitive object={world} />
      <Course circuit />
    </>
  );
}
