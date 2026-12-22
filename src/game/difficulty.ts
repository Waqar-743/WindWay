// Speeds in m/s, acceleration in m/s². Event rates are per second.
export const DIFFICULTY = {
  Easy:   { speed: 26, snowSpeed: 15, acceleration: 7, cornerPenalty: 1.25, lineError: 1.35, mistakeRate: 0.12, gridSpread: 0.032, fireRate: 0.18, launchRate: 0.008 },
  Medium: { speed: 43, snowSpeed: 27, acceleration: 13, cornerPenalty: 0.76, lineError: 0.5, mistakeRate: 0.036, gridSpread: 0.024, fireRate: 0.85, launchRate: 0.035 },
  Hard:   { speed: 55, snowSpeed: 39, acceleration: 17, cornerPenalty: 0.46, lineError: 0.09, mistakeRate: 0.003, gridSpread: 0.012, fireRate: 3.2, launchRate: 0.085 },
};
export type Difficulty = keyof typeof DIFFICULTY;
