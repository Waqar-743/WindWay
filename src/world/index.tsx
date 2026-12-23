import { useMemo } from 'react';
import { District } from './District';
import { Circuit } from './Circuit';
import { Horizon } from './Horizon';
import { Sunlight } from './Sunlight';
import { Wild } from './Wild';
import { sharpen, useWorld } from './assets';
import type { GameMap } from '../game/maps';
import type { TierProfile } from '../game/renderTier';

export interface WorldStageProps {
  mapId: GameMap['id'];
  profile: TierProfile;
}

/** Sky, light, scenery and static colliders for one map. Mounted inside <Physics>. */
export default function WorldStage({ mapId, profile }: WorldStageProps) {
  const assets = useWorld(mapId);
  useMemo(() => sharpen(assets, profile.richMaterials), [assets, profile.richMaterials]);
  return <>
    <Horizon assets={assets} mapId={mapId} profile={profile} />
    <Sunlight mapId={mapId} profile={profile} />
    {mapId === 'circuit' ? <Circuit assets={assets} profile={profile} />
      : mapId === 'alpine' || mapId === 'town' ? <District assets={assets} town={mapId === 'town'} profile={profile} />
        : <Wild assets={assets} snow={mapId === 'snow'} profile={profile} />}
  </>;
}
