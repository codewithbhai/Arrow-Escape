import { it } from 'vitest';
import { dailyLevel, dayKey } from '../src/core/levels';
import { checkFair } from './fair';

it('a year of daily boards can always be cleared', () => {
  for (let d = 0; d < 365; d++) checkFair(dailyLevel(dayKey(new Date(2026, 11, 1 + d))));
});
