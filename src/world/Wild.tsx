import { useEffect,useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { RigidBody, CuboidCollider } from '@react-three/rapier';
import { SNOW_HURDLES } from '../game/snowCourse';
import { useGame } from '../game/store';
import type { TierProfile } from '../game/renderTier';
import type { WorldAssets } from './assets';
import { Kit } from './kit';
import { Course, roadside } from './course';
import { jungle, stationFrame } from './jungle';
import { ascent } from './ascent';

export function Wild({assets,snow,profile}:{assets:WorldAssets;snow:boolean;profile:TierProfile}){
  const world=useMemo(()=>{
    const start=performance.now();
    const kit=new Kit(assets,snow?'snow':'jungle');
    roadside(kit,false,!snow);
    if(snow)ascent(kit,profile.dense);
    else jungle(kit,profile.dense,profile.ambient);
    kit.finish();
    if(import.meta.env.DEV) kit.userData.buildMs=performance.now()-start;
    return kit
  },[assets,snow,profile]);
  useEffect(()=>()=>world.dispose(),[world]);
  useFrame(({camera,clock})=>world.tick(camera,useGame.getState().settings.reducedMotion?0:clock.elapsedTime,(snow?395:154)*profile.fogScale));
  const frame=useMemo(stationFrame,[]);
  return <>
    <primitive object={world}/>
    <Course assets={assets} snow={snow} wet={!snow}/>
    {snow?<>
      <RigidBody type="fixed" colliders={false}><CuboidCollider args={[1400,5,1600]} position={[0,-8,-150]} restitution={0}/></RigidBody>
      <RigidBody type="fixed" colliders={false} name="barriers">
        {SNOW_HURDLES.map(h=><CuboidCollider key={h.id} position={h.position} rotation={[0,h.yaw,0]} args={h.halfExtents} friction={0} restitution={0}/>)}
      </RigidBody>
    </>:<>
      <RigidBody type="fixed" colliders={false} name="jungle-ground">
        <CuboidCollider position={[0,-1,-236]} args={[480,1,212]} friction={.9} restitution={0}/>
        <CuboidCollider position={[0,-1,236]} args={[480,1,212]} friction={.9} restitution={0}/>
        <CuboidCollider position={[0,-6,0]} args={[480,1,480]} restitution={0}/>
      </RigidBody>
      <group position={frame.point} rotation={[0,frame.yaw,0]}>
        <RigidBody type="fixed" colliders={false} name="jungle-stop-station">
          <CuboidCollider args={[6.5,3.3,4.8]} position={[0,3.3,0]} restitution={0}/>
        </RigidBody>
      </group>
    </>}
  </>
}
