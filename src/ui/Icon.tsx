const circle = 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0';
const paths = {
  ball: circle + 'M7 5q9 5 0 14M17 5q-9 5 0 14',
  oil: 'M12 2Q5 11 5 14a7 7 0 0 0 14 0Q19 11 12 2ZM9 14q0 3 3 3',
  spikes: 'M2 19 5 7 9 19 12 4 15 19 19 7 22 19Z',
  boost: 'M4 18 12 10 20 18M4 11 12 3 20 11',
  shield: 'M12 2 21 6Q21 18 12 22 3 18 3 6Z',
  energy: 'M14 2 4 14H11L10 22 20 10H13Z',
  drift: 'M5 3H19L21 10H3ZM6 13C17 16 0 18 8 21M16 13C27 16 10 18 18 21',
  recover: 'M2 12 12 3 22 12M6 10V21H18V10M12 17V11',
  repair: 'M20 5.5 16.5 9 14 6.500 17.500 3A6 6 0 0 0 10 10.5L3 17.500 6.500 21 13.500 14A6 6 0 0 0 20 5.500Z',
  camera: 'M2 7H7L9 4H15L17 7H22V20H2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  pause: 'M7 4V20H9V4ZM15 4V20H17V4Z',
  play: 'M6 3 21 12 6 21Z',
  restart: 'M3 4V10H9M3 10A9 9 0 1 1 4 16',
  map: 'M2 6 9 3 15 6 22 3V18L15 21 9 18 2 21ZM9 3V18M15 6V21',
  garage: 'M2 20V8L12 3 22 8V20ZM6 20V11H18V20M6 15H18',
  settings: 'M3 6H6M10 6H21M3 12H15M19 12H21M3 18H8M12 18H21M6 4H10V8H6ZM15 10H19V14H15ZM8 16H12V20H8Z',
  sound: 'M3 9H7L13 4V20L7 15H3ZM17 9Q20 12 17 15M20 6Q25 12 20 18',
  music: 'M9 17V5L20 3V15M9 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0M20 15a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  voice: 'M9 6a3 3 0 0 1 6 0V11a3 3 0 0 1-6 0ZM5 10a7 7 0 0 0 14 0M12 17V22',
  steering: circle + 'M3 10H21M12 21V14L5 10M12 14L19 10',
  trophy: 'M6 3H18V8Q18 15 12 16 6 15 6 8ZM6 6H2Q2 12 7 12M18 6H22Q22 12 17 12M12 16V21M7 21H17',
  gate: 'M3 21V4H21V21M3 9H21M9 4V9M15 4V9',
  lap: 'M5 21V3H20L16 8 20 13H5',
  clock: circle + 'M12 6V12L16 15',
  left: 'M21 12H3L11 4M3 12L11 20',
  right: 'M3 12H21L13 4M21 12L13 20',
  brake: 'M7 4V20M17 4V20M2 8V16M22 8V16M7 12H17',
  tilt: 'M5 7H19V17H5ZM2 4Q4 2 6 3M22 20Q20 22 18 21',
  help: circle + 'M9 9a3 3 0 1 1 4 3Q12 13 12 14.5M12 17.5V17.6',
  close: 'M5 5 19 19M19 5 5 19',
  check: 'M3 12 9 18 21 5',
};
export type SymbolName = keyof typeof paths;
export function Icon({ name }: { name: SymbolName }) {
  return (
    <svg
      aria-hidden="true"
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
