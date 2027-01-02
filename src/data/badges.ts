import type { SaveData } from '../platform/save';

export interface Badge { id: string; goal: number; coins: number; value: (s: SaveData) => number }

export const BADGES: Badge[] = [
  { id: 'first', goal: 1, coins: 30, value: (s) => s.stats.boards },
  { id: 'arrows1', goal: 500, coins: 100, value: (s) => s.stats.arrows },
  { id: 'perfect1', goal: 10, coins: 100, value: (s) => s.stats.perfect },
  { id: 'combo1', goal: 15, coins: 80, value: (s) => s.stats.bestCombo },
  { id: 'streak1', goal: 7, coins: 200, value: (s) => s.stats.bestStreak },
  { id: 'cube', goal: 10, coins: 200, value: (s) => s.stats.cubes },
  { id: 'rush', goal: 80, coins: 200, value: (s) => s.rushBest },
  { id: 'combo2', goal: 40, coins: 250, value: (s) => s.stats.bestCombo },
  { id: 'arrows2', goal: 5000, coins: 500, value: (s) => s.stats.arrows },
  { id: 'perfect2', goal: 60, coins: 500, value: (s) => s.stats.perfect },
  { id: 'streak2', goal: 30, coins: 800, value: (s) => s.stats.bestStreak },
  { id: 'danger1', goal: 1, coins: 100, value: (s) => s.stats.danger },
  { id: 'deadly', goal: 1, coins: 600, value: (s) => s.stats.deadly },
  { id: 'danger2', goal: 10, coins: 800, value: (s) => s.stats.danger },
  { id: 'power', goal: 10, coins: 400, value: (s) => s.power },
  { id: 'world', goal: 240, coins: 1500, value: (s) => s.level - 1 },
  { id: 'far', goal: 1000, coins: 5000, value: (s) => s.level - 1 },
];
