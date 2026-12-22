import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import World from '../game/World';
import OldTown from '../game/OldTown';
import JungleWorld from '../game/JungleWorld';
import SnowWorld from '../game/SnowWorld';
import SceneAtmosphere from '../game/SceneAtmosphere';
import type { GameMap } from '../game/maps';
import type { TierProfile } from '../game/renderTier';
import { useGame } from '../game/store';
import { START } from '../game/track';
import { renderedVehicle } from '../game/runtime';

export interface WorldStageProps { mapId: GameMap['id']; profile: TierProfile }

const suns = {
  alpine: { sky: '#c4dff2', earth: '#7b9468', fill: '#96c2e3', key: '#ffefd2', hemi: 1.08, power: 3.1 },
  town: { sky: '#c4dff2', earth: '#7b9468', fill: '#96c2e3', key: '#ffefd2', hemi: 0.92, power: 3.1 },
  jungle: { sky: '#b8e0d2', earth: '#244b35', fill: '#7ec4a8', key: '#ffefd2', hemi: 0.92, power: 3.35 },
  snow: { sky: '#cce4f7', earth: '#5a7894', fill: '#9bc8e8', key: '#fff6e5', hemi: 0.92, power: 2.65 },
};

function Sunlight({ mapId, profile }: WorldStageProps) {
  const sun = suns[mapId];
  const light = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []); const follow = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const { page } = useGame.getState();
    const p = page === 'race' || page === 'results' ? renderedVehicle(follow).position : START.point;
    target.position.copy(p); target.updateMatrixWorld();
    light.current?.position.set(p.x + 35, p.y + 65, p.z + 24);
  });
  return <>
    <hemisphereLight args={[sun.sky, sun.earth, sun.hemi]} />
    <directionalLight position={[-34, 24, -52]} color={sun.fill} intensity={0.52} />
    <directionalLight ref={light} target={target} color={sun.key} intensity={sun.power} castShadow={profile.shadows}
      shadow-mapSize={[profile.shadowMapSize, profile.shadowMapSize]} shadow-camera-left={-28} shadow-camera-right={28}
      shadow-camera-top={28} shadow-camera-bottom={-28} shadow-camera-near={1} shadow-camera-far={150}
      shadow-bias={-0.0002} shadow-normalBias={0.04} shadow-radius={2.4} />
    <primitive object={target} />
  </>;
}

/** Sky, light, scenery and static colliders for one map. Mounted inside <Physics>. */
export default function WorldStage({ mapId, profile }: WorldStageProps) {
  const Scenery = { alpine: World, town: OldTown, jungle: JungleWorld, snow: SnowWorld }[mapId];
  return <><SceneAtmosphere mapId={mapId} fogScale={profile.fogScale} /><Sunlight mapId={mapId} profile={profile} /><Scenery low={!profile.dense} /></>;
}
