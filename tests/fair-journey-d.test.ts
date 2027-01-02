import { it } from 'vitest';
import { journeyLevel } from '../src/core/levels';
import { checkFair } from './fair';

it('danger levels up to 1,000 and a sample of the endless levels can always be cleared', () => {
  for (let n = 320; n <= 1000; n += 20) checkFair(journeyLevel(n));
  for (let n = 301; n <= 2000; n += 37) checkFair(journeyLevel(n));
});
