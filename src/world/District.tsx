import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { terrain } from './surface';
import { Kit } from './kit';
import { townscape, valley } from './districts';
import { roadside, Course } from './course';
import { useGame } from '../game/store';
import type { TierProfile } from '../game/renderTier';

export function District({ town, profile }: { town: boolean; profile: TierProfile }) {
  const world = useMemo(() => {
    const kit = new Kit();
    terrain(kit, town);
    roadside(kit, town);
    if (town) townscape(kit, profile.dense);
    else valley(kit, profile.dense);
    return kit.finish();
  }, [town, profile.dense]);
  useEffect(() => () => world.dispose(), [world]);
  useFrame(({ camera, clock }) =>
    world.tick(
      camera,
      useGame.getState().settings.reducedMotion ? 0 : clock.elapsedTime,
      (town ? 190 : 285) * profile.fogScale,
    ),
  );
  return (
    <>
      <primitive object={world} />
      <Course town={town} alpine={!town} />
    </>
  );
}
