import { TRACK_LENGTH, roadHalfWidthAt } from './track';
import { contactState } from './contacts';

export const items = ['Ball', 'Oil', 'Spikes', 'Boost', 'Shield'] as const;
export type Item = typeof items[number];
export type Cue = Item | 'Pickup' | 'Impact' | 'Skid' | 'Puncture' | 'Block' | 'crash';
interface Effect { kind: Item; distance: number; offset: number; owner: string; life: number }
export const inventory = () => ({ ...contactState(), shield: 0, points: 0, reward: '', notice: 0, lastRow: -1, boostKick: false, held: null as Item | null, boost: 0, skid: 0, slow: 0, swerve: 0, cooldown: 0 });

export function createItems() {
  const rows = Math.floor(TRACK_LENGTH / 145);
  const boxes = Array.from({ length: rows }, (_, i) => {
    const distance = (i + 0.68) * TRACK_LENGTH / rows;
    const lane = Math.min(3, roadHalfWidthAt(distance / TRACK_LENGTH) - 1);
    return [-lane, 0, lane].map(offset => ({ distance, offset, ready: new Float64Array(5) }));
  }).flat();
  return { boxes, effects: [] as Effect[], cues: [] as Cue[], fire: false,
    player: { ...inventory(), name: 'You', distance: 0, offset: 0, finish: 0 } };
}
