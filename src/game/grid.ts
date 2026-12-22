import { TRACK_CLOSED } from './track';

/** The player's name in results, saves and item ownership. */
export const PLAYER = 'Waqar';

export const entrants = [
  { name: 'Ahmed', model: 'Firecracker Aero', color: '#197aff', paint: 'Blue', number: '17' },
  { name: 'Ali', model: 'Arrow Sprint', color: '#ff36af', paint: 'Pink', number: '24' },
  { name: 'Akram', model: 'Firecracker Pro', color: '#91ee24', paint: 'Lime', number: '63' },
  { name: 'Tahir', model: 'Arrow Max', color: '#00e3cb', paint: 'Mint', number: '89' },
  { name: 'Imran', model: 'Firecracker Evo', color: '#8a3ffc', paint: 'Violet', number: '11' },
  { name: 'Hamza', model: 'Arrow GT', color: '#bfe6ff', paint: 'Ice', number: '44' },
  { name: 'Bilal', model: 'Firecracker GT', color: '#0b7a3e', paint: 'Forest', number: '72' },
];

/** Cars in a race. The player starts from the last slot. */
export const GRID_SIZE = entrants.length + 1;
export const PLAYER_SLOT = entrants.length;

/** Metres from the line and to the side, for slot 0 (pole) onwards. The one-way climb has no road behind its line. */
export function gridSlot(slot: number) {
  const back = slot * 5.6;
  return { distance: TRACK_CLOSED ? -5 - back : 8 + (GRID_SIZE - 1) * 5.6 - back, offset: slot % 2 ? 2.3 : -2.3 };
}
