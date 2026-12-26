import { it } from 'vitest';
import { journeyLevel } from '../src/core/levels';
import { checkFair } from './fair';

it('journey 201 to 300 can always be cleared', () => {
  for (let n = 201; n <= 300; n++) checkFair(journeyLevel(n));
});
