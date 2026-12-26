import { describe, expect, it } from 'vitest';
import { generate } from '../src/core/generator';
import { journeyLevel } from '../src/core/levels';

describe('level design', () => {
  it('gives every player the same board', () => {
    const a = generate(journeyLevel(57).spec, 16), b = generate(journeyLevel(57).spec, 16);
    expect(a.arrows).toEqual(b.arrows);
  });
  it('introduces each mechanic where its explanation appears', () => {
    const kinds = (n: number) => new Set(generate(journeyLevel(n).spec, 16).arrows.map((a) => a.kind));
    expect(kinds(21).has('two')).toBe(true);
    expect(generate(journeyLevel(41).spec, 16).topo.tiles.size).toBeGreaterThan(0);
    expect(kinds(61).has('ice')).toBe(true);
    expect(kinds(81).has('lock') && kinds(81).has('key')).toBe(true);
    expect(journeyLevel(10).spec.board.type).toBe('cuboid');
  });
  it('grows with progress', () => {
    const size = (n: number) => generate(journeyLevel(n).spec, 16).arrows.length;
    expect(size(1)).toBeLessThan(6);
    expect(size(99)).toBeGreaterThan(size(9) * 2);
  });
});
