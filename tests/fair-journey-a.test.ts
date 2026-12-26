import { it } from 'vitest';
import { journeyLevel } from '../src/core/levels';
import { checkFair } from './fair';

it('journey 1 to 100 can always be cleared', () => {
  for (let n = 1; n <= 100; n++) checkFair(journeyLevel(n));
});
