import { it } from 'vitest';
import { journeyLevel } from '../src/core/levels';
import { checkFair } from './fair';

it('journey 101 to 200 can always be cleared', () => {
  for (let n = 101; n <= 200; n++) checkFair(journeyLevel(n));
});
