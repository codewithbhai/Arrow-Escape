import type { ArrowSpec, Puzzle } from './generator';
import type { Dir, Ray } from './topology';

export type End = 'head' | 'tail';

export type Verdict =
  | { type: 'free'; end: End; ray: Ray }
  | { type: 'blocked'; end: End; ray: Ray; by: number; gap: number }
  | { type: 'frozen'; left: number }
  | { type: 'locked'; key: number };

/** The live state of a puzzle: who is still on the board and who can leave. */
export class Board {
  readonly owner: Int32Array;
  readonly alive = new Set<number>();
  cleared = 0;

  constructor(readonly puzzle: Puzzle) {
    this.owner = new Int32Array(puzzle.topo.cells.length).fill(-1);
    for (const a of puzzle.arrows) {
      this.alive.add(a.id);
      for (const c of a.cells) this.owner[c] = a.id;
    }
  }

  arrow(id: number): ArrowSpec {
    return this.puzzle.arrows[id];
  }

  get left(): number {
    return this.alive.size;
  }

  iceLeft(a: ArrowSpec): number {
    return a.kind === 'ice' ? Math.max(0, a.ice - this.cleared) : 0;
  }

  keyFor(a: ArrowSpec): number {
    if (a.kind !== 'lock') return -1;
    const key = this.puzzle.arrows.find((k) => k.kind === 'key' && k.pair === a.pair);
    return key && this.alive.has(key.id) ? key.id : -1;
  }

  private look(a: ArrowSpec, end: End): Extract<Verdict, { type: 'free' | 'blocked' }> {
    const cell = end === 'head' ? a.cells[a.cells.length - 1] : a.cells[0];
    const dir: Dir = end === 'head' ? a.dir : a.tailDir;
    const ray = this.puzzle.topo.ray(cell, dir);
    for (let i = 0; i < ray.steps.length; i++) {
      const c = ray.steps[i].cell;
      if (c >= 0 && this.owner[c] >= 0) return { type: 'blocked', end, ray, by: this.owner[c], gap: i };
    }
    return { type: 'free', end, ray };
  }

  /** What would happen if this arrow were tapped now. */
  check(id: number): Verdict {
    const a = this.arrow(id);
    const left = this.iceLeft(a);
    if (left > 0) return { type: 'frozen', left };
    const key = this.keyFor(a);
    if (key >= 0) return { type: 'locked', key };
    const head = this.look(a, 'head');
    if (head.type === 'free' || a.kind !== 'two') return head;
    const tail = this.look(a, 'tail');
    return tail.type === 'free' ? tail : head;
  }

  remove(id: number): void {
    if (!this.alive.delete(id)) return;
    for (const c of this.arrow(id).cells) this.owner[c] = -1;
    this.cleared++;
  }

  /** Arrows that can leave right now. */
  open(): number[] {
    return [...this.alive].filter((id) => this.check(id).type === 'free');
  }

  /** The most useful arrow to point at: the free one that unblocks the most others. */
  hint(): number {
    let best = -1, bestScore = -1;
    for (const id of this.open()) {
      const a = this.arrow(id);
      let score = a.kind === 'key' ? 5 : 0;
      for (const other of this.alive) {
        if (other === id) continue;
        const v = this.check(other);
        if (v.type === 'blocked' && v.by === id) score += 2;
      }
      if (score > bestScore) { bestScore = score; best = id; }
    }
    return best;
  }
}
