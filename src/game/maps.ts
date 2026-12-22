import * as THREE from 'three';
import { ALPINE_POINTS, setTrackLayout } from './track';
import { rebuildTrackBarriers } from './trackBarriers';
import { rebuildTrackFeatures } from './trackFeatures';
import { rebuildSnowCourse } from './snowCourse';
import { activateLevel, checkpointCount, currentLevel } from './levels';

export interface GameMap {
  id: 'alpine' | 'jungle' | 'snow' | 'town' | 'circuit'; name: string; region: string; description: string;
  laps: number; pack: 'cartoon-pack' | 'jungle-pack' | 'snow-pack'; character: string;
  mode?: 'ascent';
  track?: { segments: number; tension: number; runOff: number; jump: boolean };
  theme: { ink: string; paper: string; accent: string; leaf: string; sky: string; road: string; water: string };
  points: THREE.Vector3[];
}

const CIRCUIT = [
  [-40, 90], [-13.1, 90], [13.9, 90], [40.8, 90], [67.8, 90], [94.7, 89.9], [121.7, 89.8], [148.6, 89.9], [175.6, 90.1], [202.5, 90.1],
  [229.4, 91.5], [255.9, 96.5], [281.1, 105.6], [301.7, 122.7], [311.9, 147.3], [306.6, 173.1], [288.9, 193.2], [265.6, 206.3], [239.4, 212.7], [215.4, 224.5],
  [194.9, 241.8], [191.8, 267.3], [205, 290.6], [226.7, 305.9], [252.4, 313.8], [274.7, 328.3], [290.6, 350], [295.5, 376], [286.5, 401.3], [270, 422.4],
  [245.9, 433.9], [219.2, 437.4], [193.3, 431.2], [172.1, 414.7], [156, 393.2], [148, 367.5], [140.9, 341.6], [133.8, 315.6], [124.7, 290.3], [107.5, 269.9],
  [84.6, 255.8], [58.5, 250.1], [32.9, 258], [11.1, 273.7], [-1.8, 296.8], [-3.9, 323.6], [-7, 350.3], [-11.6, 376.8], [-20.7, 402.1], [-38.6, 422.1],
  [-61.5, 436.2], [-87.5, 442.9], [-114.4, 443.5], [-141.3, 442.3], [-168.2, 441.7], [-195.2, 441], [-222, 438.6], [-248.2, 432.4], [-273.5, 423.2], [-296, 408.6],
  [-308, 384.9], [-309.6, 358.1], [-302.3, 332.4], [-283.1, 313.7], [-259.4, 301.2], [-232.8, 297.2], [-206.3, 292.8], [-181.6, 282.1], [-159, 267.5], [-150.4, 243.2],
  [-158.2, 217.5], [-176.5, 198.6], [-202.7, 192.7], [-229.5, 189.6], [-256.4, 189.4], [-283.2, 187.4], [-308, 177], [-329.9, 161.5], [-338.7, 137.3], [-328.8, 112.4],
  [-309, 94.9], [-282.5, 90.9], [-255.6, 89.7], [-228.6, 89.3], [-201.7, 89.5], [-174.7, 89.8], [-147.8, 90], [-120.8, 90], [-93.9, 90], [-66.9, 90],
] as const;

export const GAME_MAPS: GameMap[] = [
  { id: 'alpine', name: 'The alpine loop', region: 'Windway Valley',
    description: 'A longer alpine escape through colorful village streets, hillside homes and a town station. Cross the river on timber bridges, pass the roadside fuel stop and take the golden boost jump.',
    laps: 1, pack: 'cartoon-pack', character: 'wild-haired-driver',
    theme: { ink: '#304c53', paper: '#faf3e5', accent: '#d87958', leaf: '#92af75', sky: '#b9daec', road: '#48545e', water: '#53abb7' },
    points: ALPINE_POINTS },
  { id: 'jungle', name: 'Canopy Run', region: 'Jungle Reserve',
    description: 'Two laps beneath a dense tropical canopy. Find the wildlife, cross jade rivers and launch from the marigold jump.',
    laps: 2, pack: 'jungle-pack', character: 'waqar',
    theme: { ink: '#153c35', paper: '#e9efda', accent: '#eac35a', leaf: '#287451', sky: '#b7d1b7', road: '#465e50', water: '#3b9a8e' },
    points: [[0, 1.2, 119], [90, 2.4, 120], [154, 3.5, 62], [123, 5, -10],
      [155, 4.2, -90], [75, 2.3, -146], [-14, 1.5, -113], [-105, 2.8, -147],
      [-156, 4.2, -60], [-114, 3.3, 21], [-147, 2, 93], [-55, 1.3, 137]]
      .map(([x, y, z]) => new THREE.Vector3(x, y, z)) },
  { id: 'snow', name: 'Frostbite Ascent', region: 'Whiteout Ridge',
    description: 'Windway’s expert route: a long one-way mountain climb, slippery ice, narrow switchbacks and physical snow-block slaloms. Earn every gate, then finish on the summit.',
    laps: 1, pack: 'snow-pack', character: 'snowman', mode: 'ascent',
    theme: { ink: '#263d52', paper: '#f3f8fb', accent: '#d47762', leaf: '#7aa7bf', sky: '#d9e8ef', road: '#688795', water: '#b9e1ed' },
    points: [[-280, 4, 650], [-80, 12, 620], [140, 22, 630], [310, 32, 540],
      [120, 44, 470], [-180, 56, 490], [-330, 66, 400], [-140, 77, 320], [180, 91, 330],
      [330, 104, 240], [100, 118, 160], [-200, 132, 180], [-320, 144, 80], [-70, 156, -10],
      [220, 171, 10], [340, 184, -90], [100, 198, -180], [-200, 212, -160], [-300, 226, -270],
      [-80, 240, -350], [180, 255, -330], [300, 268, -430], [80, 282, -520], [-160, 296, -500],
      [-240, 309, -610], [-40, 322, -690], [160, 337, -660], [220, 350, -760], [0, 365, -840], [-70, 365, -900]]
      .map(([x, y, z]) => new THREE.Vector3(x, y, z)) },
  { id: 'town', name: 'Old Town', region: 'Foundry Quarter', laps: 1, pack: 'cartoon-pack', character: 'wild-haired-driver',
    description: 'Follow worn shopfronts, iron lamps and faded cinema signs through a winding street circuit in the Foundry Quarter.',
    theme: { ink: '#453129', paper: '#eed4b3', accent: '#df8c55', leaf: '#747963', sky: '#e2b596', road: '#514742', water: '#657775' },
    points: [[0, 421], [118, 423], [196, 368], [175, 278], [236, 207], [188, 104], [73, 94], [8, 164],
      [-86, 134], [-173, 73], [-247, 160], [-202, 242], [-116, 279], [-150, 372], [-92, 422]]
      .map(([x, z]) => new THREE.Vector3(x, 1, z)) },
  { id: 'circuit', name: 'Windway Grand Prix', region: 'Waqar International Circuit', laps: 2, pack: 'cartoon-pack', character: 'wild-haired-driver',
    description: 'A purpose-built circuit for open-wheel cars. Two laps of wide asphalt, red and white kerbs, a long pit straight, fast sweepers and three tight hairpins.',
    theme: { ink: '#1d2b3d', paper: '#f3f5f7', accent: '#e0312f', leaf: '#5d9a45', sky: '#a9d3f2', road: '#3b4048', water: '#5aa6c4' },
    track: { segments: 600, tension: 0.5, runOff: 5.5, jump: false },
    // Spaced evenly every 27 m so the tightest hairpin keeps a 22 m radius.
    points: CIRCUIT.map(([x, z], i) => new THREE.Vector3(x, 1.5 + 1.2 * (1 - Math.cos(i / CIRCUIT.length * Math.PI * 4)), z)) },
];

export const mapById = (id: string): GameMap => GAME_MAPS.find((map) => map.id === id) ?? GAME_MAPS[0];
// Keep pre-existing alpine records readable, with a separate namespace for new maps.
export const gameRecordKey = (mapId: string, carId: string, level: number = currentLevel.id) => level === 0 ? (mapId === 'alpine' ? carId : `${mapId}:${carId}`) : `${mapId}:${carId}:${level}`;
export let currentMap: GameMap = GAME_MAPS[0];
export function activateMap(id: string, level = 0) {
  activateLevel(level);
  currentMap = mapById(id);
  setTrackLayout(currentMap.points, currentMap.mode === 'ascent'
    ? { closed: false, width: 10, segments: 1200, gates: checkpointCount(true) }
    : { segments: currentMap.id === 'alpine' ? 720 : 360, ...currentMap.track, gates: checkpointCount() });
  rebuildTrackFeatures();
  rebuildTrackBarriers();
  rebuildSnowCourse();
  return currentMap;
}
