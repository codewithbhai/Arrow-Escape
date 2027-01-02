import { describe, expect, it } from 'vitest';
import { generate } from '../src/core/generator';
import { FORMS } from '../src/data/forms';
import { formOf, isDanger, journeyLevel, themeOf } from '../src/core/levels';

describe('level design', () => {
  it('gives every player the same board', () => {
    const a = generate(journeyLevel(57).spec, 16), b = generate(journeyLevel(57).spec, 16);
    expect(a.arrows).toEqual(b.arrows);
  });
  it('introduces each mechanic where its explanation appears', () => {
    const kinds = (n: number) => new Set(generate(journeyLevel(n).spec, 16).arrows.map((a) => a.kind));
    const shown = (m: string) => Array.from({ length: 300 }, (_, i) => i + 1).filter((n) => journeyLevel(n).intro === m);
    expect(shown('two')).toEqual([41]);
    expect(kinds(41).has('two')).toBe(true);
    expect(shown('turn')).toEqual([61]);
    expect(generate(journeyLevel(61).spec, 16).topo.tiles.size).toBeGreaterThan(0);
    expect(shown('ice')).toEqual([81]);
    expect(kinds(81).has('ice')).toBe(true);
    expect(shown('lock')).toEqual([101]);
    expect(kinds(101).has('lock') && kinds(101).has('key')).toBe(true);
    expect(shown('cube')).toEqual([10]);
    expect(journeyLevel(10).spec.board.type).toBe('cuboid');
    // Nothing turns up before it has been explained, not even on danger levels.
    for (let n = 1; n < 101; n++) {
      const k = kinds(n);
      expect(k.has('lock'), `lock on ${n}`).toBe(false);
      if (n < 81) expect(k.has('ice'), `ice on ${n}`).toBe(false);
      if (n < 41) expect(k.has('two'), `two-way on ${n}`).toBe(false);
    }
  });
  it('grows with progress', () => {
    const size = (n: number) => generate(journeyLevel(n).spec, 16).arrows.length;
    expect(size(1)).toBeLessThan(6);
    expect(size(99)).toBeGreaterThan(size(9) * 2);
    expect(size(699)).toBeGreaterThan(size(99));
  });
  it('turns arrows into snakes, and snakes into something else', () => {
    expect([1, 20, 21, 60, 61, 101, 141, 161, 201].map(formOf))
      .toEqual(['arrow', 'arrow', 'snake', 'snake', 'train', 'caterpillar', 'shark', 'dragon', 'rocket']);
    for (const f of FORMS) expect(formOf(f.from), f.id).toBe(f.id);
    // Later journeys keep mixing worlds and looks without repeating a pair for a long time.
    const pairs = Array.from({ length: 84 }, (_, i) => 241 + i * 20).map((n) => `${themeOf(n)} ${formOf(n)}`);
    expect(new Set(pairs).size).toBe(84);
  });
  it('ends every world with a danger level and every hundred with the worst', () => {
    for (let n = 1; n <= 400; n++) {
      const p = journeyLevel(n);
      expect(p.lives, `level ${n}`).toBe(n % 100 === 0 ? 1 : isDanger(n) ? 2 : 3);
      expect(p.theme === 'danger').toBe(n % 20 === 0);
      expect(p.rating === 'deadly').toBe(n % 100 === 0);
    }
  });
});
