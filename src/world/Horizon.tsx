import { useMemo, useLayoutEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as T from 'three';
import { paint } from './paint';
import { CIRCUIT_VIEW } from './circuitScenery';
import { seededRandom } from '../game/track';
import type { WorldStageProps } from './index';
import { activeTier } from '../game/renderTier';

export function Horizon({ mapId, profile }: WorldStageProps) {
  const scene = useThree((s) => s.scene);
  const snow=mapId==='snow', jungle=mapId==='jungle', town = mapId === 'town';
  const circuit = mapId === 'circuit';
  const sky = useMemo(() => {
    const t = paint(2048, 1024, (c) => {
      const r = seededRandom(104),
        g = c.createLinearGradient(0, 0, 0, 1024);
      g.addColorStop(0, snow?'#253e75':jungle?'#216664':town ? '#244c79' : '#145b9d');
      g.addColorStop(0.36, circuit?'#4ca2d0':snow?'#879ece':jungle?'#86bdb2':town ? '#809ebc' : '#469ade');
      g.addColorStop(0.49, circuit?'#ffe5bd':snow?'#ffcabf':jungle?'#fff3bc':town ? '#ffcd93' : '#d0e6ef');
      g.addColorStop(0.56, '#7c898a');
      g.addColorStop(1, '#3b4234');
      c.fillStyle = g;
      c.fillRect(0, 0, 2048, 1024);
      for (let i = 0; i < 42; i++) {
        const x = r() * 2048,
          y = 290 + r() * 203,
          w = 22 + r() * 117;
        for (let j = 0; j < 39; j++) {
          const a = r() * 2 - 1,
            h = (1 - a * a) * w * 0.31 * r() + 3;
          const p = c.createRadialGradient(x + a * w, y - h, 0, x + a * w, y - h, h * 1.5);
          p.addColorStop(0, town ? '#ffdab739' : '#fffef750');
          p.addColorStop(0.65, '#fffef62e');
          p.addColorStop(1, '#ffffff00');
          c.fillStyle = p;
          c.fillRect(x + a * w - h * 2, y - h * 3, h * 4, h * 4);
        }
      }
      const x = snow?1080:1220,
        y = circuit?341:snow?461:town ? 358 : 214,
        sun = c.createRadialGradient(x, y, 0, x, y, 245);
      sun.addColorStop(0, '#ffffff');
      sun.addColorStop(0.052, '#fffde4');
      sun.addColorStop(0.06, '#ffedb78a');
      sun.addColorStop(1, '#ffe7a600');
      c.fillStyle = sun;
      c.fillRect(0, 0, 2048, 1024);
    });
    t.mapping = T.EquirectangularReflectionMapping;
    return t;
  }, [town,snow,jungle,circuit]);
  useLayoutEffect(() => {
    const far = (snow?495:mapId==='circuit'?CIRCUIT_VIEW:jungle?154:town ? 190 : 285) * profile.fogScale;
    activeTier.drawDistance = far;
    scene.background = scene.environment = sky;
    scene.fog = new T.Fog(mapId==='circuit'?'#e6dac7':snow?'#c6cdea':jungle?'#a3c8ad':town ? '#edd1b5' : '#bddbe8', snow?54:jungle?9:town ? 14 : mapId==='circuit'?60:25, far);
    return () => {
      scene.background = scene.environment = null;
      scene.fog = null;
      sky.dispose();
    };
  }, [sky,snow,jungle, town, mapId, profile, scene]);
  return null;
}
