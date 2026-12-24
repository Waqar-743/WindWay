import { TRACK_CLOSED, TRACK_LENGTH, roadHalfWidthAt } from './track';
import { contactState } from './contacts';
import type { Hit } from './damage';
import { GRID_SIZE, PLAYER } from './grid';
import type { Race } from './race';

export const items = ['Ball', 'Oil', 'Spikes', 'Boost', 'Shield'] as const;
export type Item = typeof items[number];
export type Cue = Item | 'Pickup' | 'Impact' | 'Skid' | 'Puncture' | 'Block' | 'crash';
interface Effect { kind: Item; distance: number; offset: number; owner: string; life: number }
export const inventory = () => ({ ...contactState(), shield: 0, points: 0, reward: '', notice: 0, lastRow: -1, boostKick: false, held: null as Item | null, boost: 0, skid: 0, slow: 0, swerve: 0, cooldown: 0 });
const automatic = ['Boost', 'Shield'] as const;
const rewards = [...items, 'Ball', 'Boost', 'Shield'] as const;
function activate(racer: ReturnType<typeof inventory>, prize: 'Boost' | 'Shield') {
  if (prize === 'Boost') {
    racer.boost = 2.2; racer.boostKick = true;
  } else racer.shield = 5;
}

export function createItems() {
  const rows = Math.floor(TRACK_LENGTH / 145);
  const boxes = Array.from({ length: rows }, (_, i) => {
    // Keep the last row of a lap behind the starting grid and its camera.
    const distance = (i + 0.68) * TRACK_LENGTH / rows - (TRACK_CLOSED && i === rows - 1 ? 30 : 0);
    const lane = Math.min(3, roadHalfWidthAt(distance / TRACK_LENGTH) - 1);
    return [-lane, 0, lane].map(offset => ({ distance, offset, ready: new Float64Array(GRID_SIZE) }));
  }).flat();
  return { boxes, effects: [] as Effect[], cues: [] as Cue[], hits: [] as Hit[], fire: false,
    player: { ...inventory(), name: PLAYER, distance: 0, offset: 0, finish: 0 } };
}

function gap(a: number, b: number) {
  const d = a - b;
  return TRACK_CLOSED ? d - Math.round(d / TRACK_LENGTH) * TRACK_LENGTH : d;
}

export function stepItems(race: Race, dt: number) {
  const { player, boxes, effects, cues, elapsed } = race;
  const field = race.field;
  const sound = (distance: number, cue: Cue) => {
    if (!player.finish && Math.abs(gap(distance, player.distance)) < 45) cues.push(cue);
  };
  for (const [slot, racer] of field.entries()) {
    if (racer.finish) continue;
    racer.cooldown = Math.max(0, racer.cooldown - dt);
    racer.boost = Math.max(0, racer.boost - dt);
    racer.skid = Math.max(0, racer.skid - dt);
    racer.slow = Math.max(0, racer.slow - dt);
    racer.swerve = Math.max(0, racer.swerve - dt);
    racer.shield = Math.max(0, racer.shield - dt);
    racer.notice = Math.max(0, racer.notice - dt);
    if (Math.abs(racer.distance - racer.lastRow) > 7) racer.lastRow = -1;
    // Rivals cannot consume the player's copy of a reward.
    if (racer.lastRow < 0) {
      const box = boxes.find(b => elapsed >= b.ready[slot] &&
        Math.abs(b.distance - racer.distance) <= 3.4 && Math.abs(b.offset - racer.offset) <= 1.8);
      if (box) {
        racer.lastRow = box.distance;
        racer.points += 100;
        // Preserve the held item. A full slot still earns an immediate power-up.
        const pool = racer.held ? automatic : rewards;
        const prize = pool[Math.floor(Math.random() * pool.length)];
        racer.reward = prize; racer.notice = 1.45;
        box.ready[slot] = elapsed + 4;
        if (prize === 'Boost' || prize === 'Shield') activate(racer, prize);
        else racer.held = prize;
        if (racer === player) sound(racer.distance, prize === 'Boost' || prize === 'Shield' ? prize : 'Pickup');
      }
    }
    const kind = racer.held;
    if (!kind || racer.cooldown) continue;
    if (racer === player) {
      if (!race.fire) continue;
    } else {
      const target = field.some(other => {
        if (other === racer || other.finish) return false;
        const ahead = gap(other.distance, racer.distance);
        return kind === 'Ball' ? ahead > 0 && ahead < 90 : ahead < 0 && ahead > -65;
      });
      if (Math.random() >= race.config.fireRate * dt * (target || kind === 'Boost' ? 1 : 0.22)) continue;
    }
    sound(racer.distance, kind);
    racer.held = null; racer.cooldown = 1.6;
    if (kind === 'Boost' || kind === 'Shield') activate(racer, kind);
    else effects.push({ kind, distance: racer.distance + (kind === 'Ball' ? 2 : -3), offset: racer.offset,
      owner: racer.name, life: kind === 'Ball' ? 2.1 : 7 });
  }
  race.fire = false;
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    e.life -= dt;
    if (e.kind === 'Ball') e.distance += dt * 68;
    if (!TRACK_CLOSED && (e.distance < 0 || e.distance > TRACK_LENGTH)) e.life = 0;
    const hit = field.find(r => !r.finish && r.name !== e.owner && Math.abs(gap(r.distance, e.distance)) < 2.1
      && Math.abs(r.offset - e.offset) < (e.kind === 'Ball' ? 1.6 : 2.25));
    if (hit?.shield) {
      sound(hit.distance, 'Block');
      if (hit === player) { hit.reward = 'Blocked'; hit.notice = 0.7; }
      e.life = 0;
    } else if (hit) {
      if (e.kind === 'Ball') { hit.swerve = 0.52; sound(hit.distance, 'Impact'); }
      if (e.kind === 'Oil') { hit.skid = 1.15; sound(hit.distance, 'Skid'); }
      if (e.kind === 'Spikes') { hit.slow = 3; sound(hit.distance, 'Puncture'); }
      e.life = 0;
    }
    if (e.life <= 0) effects.splice(i, 1);
  }
}
