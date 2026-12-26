import { describe, expect, it } from 'vitest';
import { Board } from '../src/core/board';
import type { ArrowSpec, Puzzle } from '../src/core/generator';
import { shapeMask } from '../src/core/shapes';
import { cuboidTopology, flatTopology, type Topology } from '../src/core/topology';

const arrow = (id: number, cells: number[], dir: ArrowSpec['dir'], extra: Partial<ArrowSpec> = {}): ArrowSpec =>
  ({ id, cells, dir, tailDir: 0, kind: 'plain', ice: 0, pair: -1, color: 0, ...extra });
const puzzle = (topo: Topology, arrows: ArrowSpec[]): Puzzle =>
  ({ spec: { seed: 0, board: { type: 'flat', shape: 'rect', w: 4, h: 4 }, length: 3, challenge: 0 }, topo, arrows, solution: [], coverage: 1, openness: 1 });
// 4 × 4 grid, cells numbered left to right, top to bottom.
const grid = () => flatTopology(shapeMask('rect', 4, 4));

describe('rules', () => {
  it('lets an arrow leave only when its way is clear', () => {
    const b = new Board(puzzle(grid(), [arrow(0, [0, 1], 0), arrow(1, [7, 3], 1)]));
    expect(b.check(0)).toMatchObject({ type: 'blocked', by: 1, gap: 1 });
    expect(b.check(1).type).toBe('free');
    b.remove(1);
    expect(b.check(0).type).toBe('free');
  });
  it('thaws ice after enough escapes', () => {
    const b = new Board(puzzle(grid(), [arrow(0, [0, 1], 0, { kind: 'ice', ice: 1 }), arrow(1, [12, 13], 0)]));
    expect(b.check(0)).toEqual({ type: 'frozen', left: 1 });
    b.remove(1);
    expect(b.check(0).type).toBe('free');
  });
  it('opens a lock once its key has gone', () => {
    const b = new Board(puzzle(grid(), [arrow(0, [0, 1], 0, { kind: 'lock', pair: 0 }), arrow(1, [12, 13], 0, { kind: 'key', pair: 0 })]));
    expect(b.check(0)).toEqual({ type: 'locked', key: 1 });
    b.remove(1);
    expect(b.check(0).type).toBe('free');
  });
  it('sends a two-way arrow out of whichever end is open', () => {
    const b = new Board(puzzle(grid(), [arrow(0, [5, 6], 0, { kind: 'two', tailDir: 2 }), arrow(1, [11, 7], 1)]));
    expect(b.check(0)).toMatchObject({ type: 'free', end: 'tail' });
  });
  it('hints at the arrow that frees the most others', () => {
    const b = new Board(puzzle(grid(), [arrow(0, [0, 1], 0), arrow(1, [7, 3], 1), arrow(2, [12, 13], 0)]));
    expect(b.hint()).toBe(1);
  });
});

describe('surfaces', () => {
  it('bends a path at a turn tile', () => {
    const topo = grid();
    topo.tiles.set(6, 0); // "/" turns rightward travel upward
    const ray = topo.ray(5, 0);
    expect(ray.steps.map((s) => s.cell)).toEqual([6, 2]);
    expect(ray.exit).toEqual([0, 1, 0]);
  });
  it('spots a path that never leaves', () => {
    const topo = flatTopology(shapeMask('rect', 5, 5));
    topo.tiles.set(6, 0).set(8, 1).set(18, 0).set(16, 1);
    expect(topo.ray(7, 0).loops).toBe(true);
  });
  it('walks all the way round a cuboid and back', () => {
    const topo = cuboidTopology(3, 4, 5);
    expect(topo.cells.length).toBe(2 * (12 + 20 + 15));
    let at = { cell: 0, dir: 0 as 0 | 1 | 2 | 3 };
    for (let i = 0; i < 16; i++) at = topo.step(at.cell, at.dir)!;
    expect(at).toEqual({ cell: 0, dir: 0 });
  });
  it('ends a cuboid path at the edge of its own side', () => {
    const topo = cuboidTopology(3, 3, 3);
    for (const c of topo.cells) for (const s of topo.ray(c.id, 1).steps) expect(topo.cells[s.cell].face).toBe(c.face);
  });
});
