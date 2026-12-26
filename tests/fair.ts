import { expect } from 'vitest';
import { Board } from '../src/core/board';
import { generate, type Puzzle } from '../src/core/generator';
import type { LevelPlan } from '../src/core/levels';

/** Play with an arbitrary choice at every step; a fair board can never trap the player. */
function clears(p: Puzzle, salt: number): boolean {
  const b = new Board(p);
  let step = salt;
  while (b.left) {
    const open = b.open();
    if (!open.length) return false;
    b.remove(open[(step = (step * 31 + 7) % 9973) % open.length]);
  }
  return true;
}

/** Generate a planned board and prove it is well formed and can always be finished. */
export function checkFair(plan: LevelPlan): void {
  const p = generate(plan.spec, 16);
  const label = `${plan.mode} ${plan.number}`;
  const cells = p.arrows.flatMap((a) => a.cells);
  expect(new Set(cells).size, `${label}: arrows overlap`).toBe(cells.length);
  expect(cells.some((c) => p.topo.tiles.has(c)), `${label}: arrow on a turn tile`).toBe(false);
  expect(p.arrows.every((a) => a.cells.length >= 2), `${label}: arrow too short`).toBe(true);
  expect(p.coverage, `${label}: board too empty`).toBeGreaterThan(0.88);
  for (const salt of [1, 2, 3]) expect(clears(p, salt), `${label}: dead end`).toBe(true);
}
