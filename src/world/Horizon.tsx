import { useEffect, useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as T from 'three';
import { CIRCUIT_VIEW } from './circuitScenery';
import { bakes, SKY_SPAN, type WorldAssets } from './assets';
import type { WorldStageProps } from './index';
import { activeTier } from '../game/renderTier';

/** Fog start and end in metres. Its colour is the mist at the foot of the photographed sky. */
const views = { alpine: [40, 330], town: [30, 230], jungle: [12, 165], snow: [70, 495], circuit: [80, CIRCUIT_VIEW] };

/** A dome whose picture ends a little below the horizon; the last ring closes it with the mist colour. */
function dome() {
  const across = 96, down = 32, position: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= down + 1; j++) for (let i = 0; i <= across; i++) {
    const v = Math.min(1, j / down), polar = j > down ? Math.PI : v * SKY_SPAN * Math.PI, turn = (i / across - 0.5) * Math.PI * 2;
    position.push(Math.sin(polar) * Math.cos(turn), Math.cos(polar), Math.sin(polar) * Math.sin(turn));
    uv.push(i / across, v * 0.999);
    if (j <= down && i < across) { const a = j * (across + 1) + i, b = a + across + 1; index.push(a, b, a + 1, b, b + 1, a + 1); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}

/** The photographed sky, its reflections and the haze that joins it to the land. */
export function Horizon({ assets, mapId, profile }: WorldStageProps & { assets: WorldAssets }) {
  const scene = useThree((s) => s.scene);
  const sky = useMemo(() => {
    const material = new T.MeshBasicMaterial({ map: assets.sky, side: T.DoubleSide, fog: false, toneMapped: false, depthWrite: false });
    material.customProgramCacheKey = () => 'sky';
    // Endlessly far away, and drawn after the solids so only the open sky is painted.
    material.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition = vec4(mat3(viewMatrix) * transformed, 1.);
        gl_Position = projectionMatrix * mvPosition;
        gl_Position.z = gl_Position.w * .999999;`);
    };
    const mesh = new T.Mesh(dome(), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    return mesh;
  }, [assets]);
  useEffect(() => () => { sky.geometry.dispose(); sky.material.dispose(); }, [sky]);
  useLayoutEffect(() => {
    const [near, end] = views[mapId], far = end * profile.fogScale;
    activeTier.drawDistance = far;
    scene.background = new T.Color(bakes[mapId].fog);
    scene.environment = assets.env;
    scene.fog = new T.Fog(bakes[mapId].fog, near, far * activeTier.distanceScale);
    return () => {
      scene.background = scene.environment = null;
      scene.fog = null;
    };
  }, [assets, mapId, profile, scene]);
  return <primitive object={sky} />;
}
