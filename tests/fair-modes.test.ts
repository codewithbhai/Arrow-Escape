import { it } from 'vitest';
import { cubeLevel, rushLevel, zenLevel } from '../src/core/levels';
import { checkFair } from './fair';

it('cube, rush and zen boards can always be cleared', () => {
  for (let n = 1; n <= 40; n++) checkFair(cubeLevel(n));
  for (let i = 0; i < 25; i++) checkFair(rushLevel(i, 1234));
  for (let i = 0; i < 25; i++) for (const s of ['small', 'medium', 'large'] as const) checkFair(zenLevel(s, i, 77));
});
