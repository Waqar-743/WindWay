import { TRACK_CLOSED, TRACK_LENGTH, TRACK_POINTS, TRACK_SEGMENTS, CHECKPOINT_PROGRESS, roadHalfWidthAt } from './track';
import { challengeDrivingOffset } from './trackBarriers';
import { snowDrivingOffset } from './snowCourse';
import { DIFFICULTY, type Difficulty } from './difficulty';
import { createItems, inventory, stepItems } from './items';
import { damaged } from './damage';
import { rampHeight, resolveContacts } from './contacts';
import { currentLevel } from './levels';
import { currentMap } from './maps';
import { entrants, gridSlot, GRID_SIZE, PLAYER_SLOT } from './grid';


export interface Standing {
  name: string; model: string; paint: string; color: string; time: number; splits: number[];
}

export interface FieldSave {
  difficulty: Difficulty; splits: number[]; points?: number;
  rivals: { progress: number; lap: number; splits: number[]; finish: number }[];
}

export function saveField(race: Race, difficulty: Difficulty): FieldSave {
  return { difficulty, points: race.player.points, splits: [...race.splits], rivals: race.rivals.map(r => ({
    progress: Math.min(1, r.distance / TRACK_LENGTH), lap: r.lap, splits: [...r.splits], finish: r.finish,
  })) };
}

export function createRace(elapsed: number, lap: number, checkpoint: number, difficulty: Difficulty, saved?: FieldSave) {
  // A resumed run without saved rivals lines them up ahead of the player's last gate.
  const base = elapsed ? CHECKPOINT_PROGRESS[checkpoint] * TRACK_LENGTH - gridSlot(PLAYER_SLOT).distance : 0;
  const rivals = entrants.map((entry, i) => ({
    ...entry, ...inventory(), lane: gridSlot(i).offset, offset: gridSlot(i).offset,
    distance: base + gridSlot(i).distance, speed: 0, mistake: 0, splits: [] as number[], lastLap: 0, lap, finish: 0,
  }));
  if (saved) rivals.forEach((r, i) => {
    const previous = saved.rivals[i];
    r.distance = previous.progress * TRACK_LENGTH;
    r.lap = previous.lap; r.finish = previous.finish; r.splits = [...previous.splits];
    r.lastLap = r.splits.reduce((sum, split) => sum + split, 0);
  });
  const splits = saved ? [...saved.splits] : [];
  const pickups = createItems();
  pickups.player.offset = elapsed ? 0 : gridSlot(PLAYER_SLOT).offset;
  pickups.player.points = saved?.points ?? 0;
  return { ...pickups, field: [pickups.player, ...rivals], splits, lastLap: splits.reduce((a, b) => a + b, 0), config: DIFFICULTY[difficulty], rivals, elapsed, position: GRID_SIZE };
}

export type Race = ReturnType<typeof createRace>;
export function stepRace(race: Race, dt: number) {
  race.elapsed += dt;
  const end = TRACK_CLOSED ? TRACK_LENGTH : TRACK_LENGTH * CHECKPOINT_PROGRESS[CHECKPOINT_PROGRESS.length - 1];
  const config = race.config;
  stepItems(race, dt);
  race.rivals.forEach((driver, i) => {
    if (driver.finish) return;
    // Cars on the grid are still behind the line.
    const t = TRACK_CLOSED ? (driver.distance / TRACK_LENGTH + 1) % 1 : driver.distance / TRACK_LENGTH;
    const index = Math.max(0, Math.min(TRACK_SEGMENTS - 1, Math.floor(t * TRACK_SEGMENTS)));
    const ahead = index + Math.ceil(26 * TRACK_SEGMENTS / TRACK_LENGTH);
    const bend = TRACK_POINTS[index].tangent.angleTo(TRACK_POINTS[TRACK_CLOSED ? ahead % TRACK_SEGMENTS : Math.min(TRACK_SEGMENTS, ahead)].tangent);
    driver.mistake = Math.max(0, driver.mistake - dt);
    if (!driver.mistake && Math.random() < config.mistakeRate * dt) driver.mistake = 1.45;
    // Rivals use the same launch boost, on straights only.
    if (bend < 0.16 && !driver.boost && !driver.skid && !driver.slow && !driver.swerve && driver.speed > 14 && Math.random() < config.launchRate * dt) driver.boost = 1.7;
    if (driver.boostKick) { driver.speed += 10; driver.boostKick = false; }
    const pace = TRACK_CLOSED ? config.speed : config.snowSpeed;
    const modifier = driver.impact ? 0.76 : driver.slow ? 0.51 : driver.skid || driver.swerve ? 0.38 : driver.boost ? 1.24 : 1;
    const target = pace * modifier * damaged(driver.broken).pace * (1 - i * config.gridSpread) * (driver.mistake ? 0.48 : 1) / (1 + bend * config.cornerPenalty);
    driver.speed += Math.max(-24 * dt, Math.min(config.acceleration * (driver.boost ? 2 : 1) * dt, target - driver.speed));
    const line = TRACK_CLOSED ? (currentLevel.slalom ? challengeDrivingOffset(t) : 0) : snowDrivingOffset(t);
    const width = roadHalfWidthAt(t) - 1.1;
    const slide = driver.skid ? Math.sin(driver.skid * 6) * 4 : driver.swerve * 6;
    let desired = line || slide + driver.lane + Math.sin(race.elapsed * 1.4 + i) * (config.lineError + driver.mistake);
    // Leave room alongside a nearby car. Queue through single-lane slaloms.
    for (const other of race.field) {
      if (other === driver || other.finish) continue;
      const aheadBy = other.distance - driver.distance;
      if (aheadBy < 0 || aheadBy > 12 || Math.abs(other.offset - desired) > 2.25) continue;
      if (line && other !== race.player && aheadBy < 6) {
        driver.speed = Math.min(driver.speed, other.speed);
      } else if (!line) {
        const side = other.offset > 0 ? -1 : 1;
        desired = other.offset + side * 2.65;
      }
    }
    driver.sideSpeed *= Math.exp(-dt * 4);
    driver.offset += driver.sideSpeed * dt + (Math.max(-width, Math.min(width, desired)) - driver.offset) * dt * (driver.impact ? 1 : 6);
    driver.angle = driver.kick + driver.skid * Math.PI * 2 / 1.15 + driver.swerve;
    driver.distance += driver.speed * dt;
    driver.height = rampHeight(driver.distance);
  });
  resolveContacts(race, dt);
  race.rivals.forEach(driver => {
    if (driver.finish) return;
    driver.distance = Math.max(gridSlot(GRID_SIZE).distance, driver.distance);
    driver.speed = Math.max(0, Math.min(driver.speed, config.speed * 1.3));
    if (driver.distance >= end) {
      if (driver.splits.length === driver.lap - 1) driver.splits.push(race.elapsed - driver.lastLap);
      driver.lastLap = race.elapsed;
      if (driver.lap === currentMap.laps) driver.finish = race.elapsed;
      else { driver.lap++; driver.distance -= end; }
    }
  });
}

// Finish the remaining AI-only portion with the same fixed step and race rules.
export function classify(race: Race, player: Omit<Standing, 'splits'>): Standing[] {
  race.player.finish = player.time;
  const seen = race.hits.length;
  // Legacy mobile saves may have no first-lap split. Never report the total as a lap.
  if (race.splits.length === currentMap.laps - 1) race.splits.push(player.time - race.lastLap);
  while (race.rivals.some(r => !r.finish)) stepRace(race, 1 / 60);
  race.hits.length = seen;
  return [{ ...player, splits: race.splits }, ...race.rivals.map(({ name, model, paint, color, finish, splits }) =>
    ({ name, model, paint, color, time: finish, splits }))].sort((a, b) => a.time - b.time);
}

export function updateField(race: Race, elapsed: number, lap: number, checkpoint: number, progress: number) {
  race.player.distance = progress * TRACK_LENGTH;
  while (race.elapsed < elapsed - 1e-6) stepRace(race, Math.min(1 / 60, elapsed - race.elapsed));
  const next = CHECKPOINT_PROGRESS[checkpoint + 1] ?? 1;
  const t = TRACK_CLOSED && checkpoint === 0 && progress > 0.9 ? progress - 1 : Math.min(progress, next);
  race.position = 1 + race.rivals.filter(r => r.lap > lap || (r.lap === lap && r.distance > t * TRACK_LENGTH)).length;
}
