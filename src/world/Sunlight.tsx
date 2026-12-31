import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as T from 'three';
import { useGame } from '../game/store';
import { activeTier } from '../game/renderTier';
import { START } from '../game/track';
import { renderedVehicle } from '../game/runtime';
import { bakes } from './assets';
import { lightAt } from './light';
import { paint } from './paint';
import type { WorldStageProps } from './index';

/** Strength of sun and sky, light returned by the ground, and the camera's normal exposure. */
const looks = {
  alpine: { sun: 4.4, key: '#fff0da', sky: 1.55, earth: '#6f7050', exposure: 1.05 },
  town: { sun: 4.6, key: '#ffd8a2', sky: 1.7, earth: '#8c705a', exposure: 1.05 },
  jungle: { sun: 4.4, key: '#ffeecb', sky: 1.6, earth: '#48512f', exposure: 1.15 },
  snow: { sun: 3.6, key: '#ffe6c8', sky: 1.5, earth: '#8ea2b8', exposure: 0.95 },
  circuit: { sun: 4.4, key: '#fff0d8', sky: 1.6, earth: '#77756a', exposure: 1.05 },
};

/** The sun, the light of the sky, and a camera that adapts its exposure the way an eye does. */
export function Sunlight({ mapId, profile }: WorldStageProps) {
  const look = looks[mapId], bake = bakes[mapId];
  const light = useRef<T.DirectionalLight>(null), glare = useRef<T.Sprite>(null);
  // Only cars cast live shadows. A small area around the driver is sharp and leaves the rest of the picture free of shadow reads.
  const reach = profile.richMaterials ? 20 : 7;
  const target = useMemo(() => new T.Object3D(), []);
  const follow = useMemo(() => new T.Vector3(), []);
  const seen = useRef({ sun: 1, sky: 1 });
  const { direction, disc, key, sky } = useMemo(() => ({
    direction: new T.Vector3(...bake.sun).normalize(),
    disc: new T.Vector3(...bake.disc).normalize(),
    key: new T.Color(look.key),
    // Part of the sky's light has already bounced off land and clouds, so it is less blue than the sky itself.
    sky: new T.Color(...bake.sky).lerp(new T.Color(0.7, 0.7, 0.7), 0.5),
  }), [bake, look]);
  const flare = useMemo(() => {
    const map = paint(256, 256, (c) => {
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
      for (const [stop, a] of [[0, 1], [0.045, 0.78], [0.1, 0.36], [0.25, 0.15], [0.55, 0.045], [1, 0]]) g.addColorStop(stop, `rgba(255,255,255,${a})`);
      c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256);
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
    });
    return new T.SpriteMaterial({ map, color: key.clone().lerp(new T.Color('#fff'), 0.3), blending: T.AdditiveBlending, depthTest: false, depthWrite: false, fog: false, toneMapped: false, transparent: true });
  }, [key]);
  useFrame(({ camera, gl }, delta) => {
    const { page } = useGame.getState();
    // Retire the live pass without switching shader variants. Keep the
    // contact footprints and project all shadow samples outside the map.
    const shadow = light.current?.shadow;
    if (shadow && profile.shadows) {
      const live = activeTier.detail < 2;
      if (!live && shadow.autoUpdate) shadow.matrix.makeScale(0, 0, 0).setPosition(2, 2, 2);
      shadow.autoUpdate = live;
    }
    const p = page === 'race' || page === 'results' ? renderedVehicle(follow).position : START.point;
    const texels = profile.shadowMapSize / (2 * reach);
    target.position.copy(p).multiplyScalar(texels).round().multiplyScalar(1 / texels);
    target.updateMatrixWorld();
    light.current?.position.copy(target.position).addScaledVector(direction, 60);

    const now = lightAt(camera.position), ease = 1 - Math.exp(-Math.min(delta, 0.1) * 2.2);
    seen.current.sun += (now.sun - seen.current.sun) * (1 - Math.exp(-Math.min(delta, 0.1) * 9));
    seen.current.sky += (now.sky - seen.current.sky) * ease;
    // Under trees and between houses the picture opens up a little; back in the open it settles down.
    gl.toneMappingExposure = look.exposure * (1.42 - 0.42 * T.MathUtils.smoothstep(seen.current.sky, 0.1, 0.8));
    if (glare.current) {
      glare.current.position.copy(camera.position).addScaledVector(disc, 40);
      const facing = camera.getWorldDirection(follow).dot(disc);
      flare.opacity = seen.current.sun * T.MathUtils.smoothstep(facing, 0.25, 0.95);
      glare.current.visible = flare.opacity > 0.01;
    }
  });
  return <>
    <hemisphereLight args={[sky, look.earth, look.sky * Math.PI * 0.62]} />
    <directionalLight
      ref={light}
      target={target}
      color={key}
      intensity={look.sun}
      castShadow={profile.shadows}
      shadow-mapSize={[profile.shadowMapSize, profile.shadowMapSize]}
      shadow-camera-left={-reach}
      shadow-camera-right={reach}
      shadow-camera-top={reach}
      shadow-camera-bottom={-reach}
      shadow-camera-near={1}
      shadow-camera-far={130}
      shadow-bias={-0.0002}
      shadow-normalBias={0.04}
      shadow-radius={2.4}
    />
    <primitive object={target} />
    <sprite ref={glare} scale={34} renderOrder={50} material={flare} />
  </>;
}
