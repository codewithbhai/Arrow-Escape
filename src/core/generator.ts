import { Rng } from './rng';
import { cuboidTopology, flatTopology, opposite, type Dir, type Topology, type TurnTile } from './topology';
import { shapeMask, type ShapeId } from './shapes';

export type ArrowKind = 'plain' | 'two' | 'ice' | 'lock' | 'key';

export interface ArrowSpec {
  id: number;
  /** Cells from tail to head. */
  cells: number[];
  /** Exit direction at the head. */
  dir: Dir;
  /** Exit direction at the tail; only used by two-way arrows. */
  tailDir: Dir;
  kind: ArrowKind;
  /** Ice: how many other arrows must leave first. */
  ice: number;
  /** Lock and key: which pair this belongs to, or -1. */
  pair: number;
  color: number;
}

export type BoardShape =
  | { type: 'flat'; shape: ShapeId; w: number; h?: number }
  | { type: 'cuboid'; a: number; b: number; c: number };

export interface LevelSpec {
  seed: number;
  board: BoardShape;
  /** Typical arrow length in cells. */
  length: number;
  /** 0 (open, easy) to 1 (tangled, hard). */
  challenge: number;
  twoWay?: number;
  ice?: number;
  locks?: number;
  turns?: number;
}

export interface Puzzle {
  spec: LevelSpec;
  topo: Topology;
  arrows: ArrowSpec[];
  /** One full solution, as arrow ids in the order they can leave. */
  solution: number[];
  /** Share of cells covered by arrows. */
  coverage: number;
  /** Share of arrows that can already leave on the untouched board. */
  openness: number;
}

export const COLORS = 6;

interface Draft {
  cells: number[]; // head first while drafting
  dir: Dir;
  tailDir: Dir;
  ray: Set<number>;
}

/**
 * Boards are built backwards. Arrows are placed so that each one's way out is clear of every
 * arrow placed before it; taking them off in reverse order is therefore always a solution.
 * Removing an arrow only ever frees space, so no order of correct taps can reach a dead end.
 */
function draftBoard(topo: Topology, spec: LevelSpec, rng: Rng): Draft[] {
  const total = topo.cells.length;
  const used = new Uint8Array(total);
  for (const id of topo.tiles.keys()) used[id] = 1;
  const drafts: Draft[] = [];
  const noise = 1.2 + (1 - spec.challenge) * 2.5;
  const depth = topo.cells.map((c) => topo.depth(c.id));

  const freeAround = (cell: number) => {
    let n = 0;
    for (let d = 0; d < 4; d++) {
      const s = topo.step(cell, d as Dir);
      if (s && !used[s.cell]) n++;
    }
    return n;
  };

  const grow = (head: number, dir: Dir, target: number): Draft | null => {
    const ray = topo.ray(head, dir);
    if (ray.loops) return null;
    const raySet = new Set<number>();
    for (const s of ray.steps) if (s.cell >= 0) raySet.add(s.cell);
    if (raySet.has(head)) return null;
    const first = topo.step(head, opposite(dir));
    if (!first || used[first.cell] || raySet.has(first.cell)) return null;
    const cells = [head, first.cell];
    used[head] = used[first.cell] = 1;
    let at = first;
    while (cells.length < target + 6) {
      const options: { cell: number; dir: Dir; w: number }[] = [];
      for (const turn of [0, 1, 3]) {
        const s = topo.step(at.cell, ((at.dir + turn) % 4) as Dir);
        if (!s || used[s.cell] || raySet.has(s.cell)) continue;
        const room = freeAround(s.cell);
        // Sweep up cells that are about to be cut off, and otherwise mix straights with bends.
        const w = (room === 0 ? 14 : room === 1 ? 5 : 1.4) * (turn === 0 ? 1.7 : 1);
        options.push({ ...s, w });
      }
      if (!options.length) break;
      if (cells.length >= target && !options.some((o) => freeAround(o.cell) === 0)) break;
      let roll = rng.next() * options.reduce((sum, o) => sum + o.w, 0);
      let next = options[options.length - 1];
      for (const o of options) {
        roll -= o.w;
        if (roll <= 0) { next = o; break; }
      }
      used[next.cell] = 1;
      cells.push(next.cell);
      at = next;
    }
    return { cells, dir, tailDir: at.dir, ray: raySet };
  };

  const undo = (d: Draft) => { for (const c of d.cells) used[c] = 0; };
  const lengthTarget = () => Math.max(2, Math.round(spec.length * (0.45 + rng.next() * 1.25)));

  // Main pass: from the middle of the board outwards.
  const order = topo.cells
    .map((c) => ({ id: c.id, k: depth[c.id] + rng.next() * noise }))
    .sort((p, q) => q.k - p.k)
    .map((o) => o.id);
  for (let pass = 0; pass < 3; pass++) {
    for (const head of order) {
      if (used[head]) continue;
      let best: Draft | null = null;
      let bestScore = -Infinity;
      for (const d of rng.shuffle([0, 1, 2, 3] as Dir[])) {
        const ray = topo.ray(head, d);
        if (ray.loops || ray.steps.some((s) => s.cell >= 0 && used[s.cell] && !topo.tiles.has(s.cell))) continue;
        const draft = grow(head, d, lengthTarget());
        if (!draft) continue;
        undo(draft);
        if (pass === 0 && draft.cells.length < 3 && spec.length > 3) continue;
        const free = ray.steps.filter((s) => s.cell >= 0 && !used[s.cell]).length;
        const turned = ray.steps.some((s) => topo.tiles.has(s.cell));
        const score = free * (spec.challenge * 2 - 0.6) + draft.cells.length * 0.3 + (turned ? 5 : 0) + rng.next() * 3;
        if (score > bestScore) { bestScore = score; best = draft; }
      }
      if (best) {
        for (const c of best.cells) used[c] = 1;
        drafts.push(best);
      }
    }
  }

  // Clean-up: stretch tails and slot short arrows into whatever is left.
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    for (let k = 0; k < drafts.length; k++) {
      const d = drafts[k];
      if (d.cells.length > spec.length * 3 + 4) continue;
      const tail = d.cells[d.cells.length - 1];
      for (const turn of rng.shuffle([0, 1, 3])) {
        const s = topo.step(tail, ((d.tailDir + turn) % 4) as Dir);
        if (!s || used[s.cell] || d.ray.has(s.cell)) continue;
        let clear = true;
        for (let j = k + 1; j < drafts.length && clear; j++) if (drafts[j].ray.has(s.cell)) clear = false;
        if (!clear) continue;
        used[s.cell] = 1;
        d.cells.push(s.cell);
        d.tailDir = s.dir;
        changed = true;
        break;
      }
    }
    for (const head of order) {
      if (used[head]) continue;
      for (const dir of rng.shuffle([0, 1, 2, 3] as Dir[])) {
        const draft = grow(head, dir, lengthTarget());
        if (!draft) continue;
        // Find a place in the removal order where the newcomer neither blocks nor is blocked.
        let from = 0;
        for (let j = 0; j < drafts.length; j++) {
          if (draft.cells.some((c) => drafts[j].ray.has(c))) from = j + 1;
        }
        let to = drafts.length;
        for (let j = 0; j < drafts.length; j++) {
          if (drafts[j].cells.some((c) => draft.ray.has(c))) { to = j; break; }
        }
        if (from <= to) {
          drafts.splice(to, 0, draft);
          changed = true;
          break;
        }
        undo(draft);
      }
    }
    if (!changed) break;
  }
  return drafts;
}

function colourArrows(topo: Topology, arrows: ArrowSpec[], rng: Rng): void {
  const owner = new Int32Array(topo.cells.length).fill(-1);
  arrows.forEach((a) => a.cells.forEach((c) => (owner[c] = a.id)));
  const count = new Array<number>(COLORS).fill(0);
  const assigned = new Map<number, number>();
  for (const a of rng.shuffle(arrows.slice()).sort((p, q) => q.cells.length - p.cells.length)) {
    const near = new Array<number>(COLORS).fill(0);
    for (const c of a.cells) {
      for (let d = 0; d < 4; d++) {
        const s = topo.step(c, d as Dir);
        if (!s) continue;
        const o = owner[s.cell];
        if (o >= 0 && o !== a.id && assigned.has(o)) near[assigned.get(o)!]++;
      }
    }
    let best = 0, bestScore = Infinity;
    for (let k = 0; k < COLORS; k++) {
      const score = near[k] * 10 + count[k] + rng.next() * 0.5;
      if (score < bestScore) { bestScore = score; best = k; }
    }
    a.color = best;
    count[best]++;
    assigned.set(a.id, best);
  }
}

function addSpecials(topo: Topology, arrows: ArrowSpec[], solution: number[], spec: LevelSpec, rng: Rng): void {
  const rank = new Map(solution.map((id, i) => [id, i]));
  const plain = () => arrows.filter((a) => a.kind === 'plain');

  for (let i = 0; i < (spec.locks ?? 0); i++) {
    const pool = rng.shuffle(plain());
    const n = arrows.length;
    const lock = pool.find((a) => rank.get(a.id)! >= n * 0.3 && rank.get(a.id)! <= n * 0.8) ?? pool.find((a) => rank.get(a.id)! > 1);
    if (!lock) break;
    const key = pool.find((a) => a !== lock && rank.get(a.id)! < rank.get(lock.id)! && rank.get(a.id)! >= Math.min(2, rank.get(lock.id)! - 1));
    if (!key) break;
    lock.kind = 'lock';
    key.kind = 'key';
    lock.pair = key.pair = i;
  }
  let ice = spec.ice ?? 0;
  for (const a of rng.shuffle(plain())) {
    if (ice <= 0) break;
    const before = rank.get(a.id)!;
    if (before < 3) continue;
    a.kind = 'ice';
    a.ice = rng.int(2, Math.min(before, 9));
    ice--;
  }
  let two = spec.twoWay ?? 0;
  for (const a of rng.shuffle(plain())) {
    if (two <= 0) break;
    const tail = a.cells[0];
    const ray = topo.ray(tail, a.tailDir);
    if (ray.loops || ray.steps.some((s) => a.cells.includes(s.cell))) continue;
    a.kind = 'two';
    two--;
  }
}

function placeTiles(topo: Topology, count: number, rng: Rng): void {
  const inner = rng.shuffle(topo.cells.filter((c) => topo.depth(c.id) >= 2).map((c) => c.id));
  const placed: number[] = [];
  for (const id of inner) {
    if (placed.length >= count) break;
    const p = topo.cells[id].pos;
    if (placed.some((q) => Math.abs(topo.cells[q].pos[0] - p[0]) + Math.abs(topo.cells[q].pos[1] - p[1]) < 3)) continue;
    topo.tiles.set(id, rng.int(0, 1) as TurnTile);
    placed.push(id);
  }
}

export function makeTopology(board: BoardShape): Topology {
  return board.type === 'flat'
    ? flatTopology(shapeMask(board.shape, board.w, board.h))
    : cuboidTopology(board.a, board.b, board.c);
}

/** Count how many arrows can leave before anything has been tapped. */
function opennessOf(topo: Topology, drafts: Draft[]): number {
  const used = new Uint8Array(topo.cells.length);
  for (const d of drafts) for (const c of d.cells) used[c] = 1;
  let open = 0;
  for (const d of drafts) {
    let clear = true;
    for (const c of d.ray) if (used[c]) { clear = false; break; }
    if (clear) open++;
  }
  return drafts.length ? open / drafts.length : 1;
}

export function generate(spec: LevelSpec, attempts = 10): Puzzle {
  const rng = new Rng(spec.seed);
  let best: { topo: Topology; drafts: Draft[]; score: number; coverage: number; openness: number } | null = null;
  const wantOpen = 0.5 - spec.challenge * 0.38;

  for (let i = 0; i < attempts; i++) {
    const topo = makeTopology(spec.board);
    if (spec.turns) placeTiles(topo, spec.turns, rng);
    const drafts = draftBoard(topo, spec, rng);
    const covered = drafts.reduce((n, d) => n + d.cells.length, 0);
    const coverage = covered / (topo.cells.length - topo.tiles.size);
    const openness = opennessOf(topo, drafts);
    const usedTiles = [...topo.tiles.keys()].filter((t) => drafts.some((d) => d.ray.has(t))).length;
    const idleTiles = topo.tiles.size - usedTiles;
    const score = coverage * 6 - Math.abs(openness - wantOpen) * 2.4 - idleTiles * 0.6;
    if (!best || score > best.score) best = { topo, drafts, score, coverage, openness };
  }

  const { topo, drafts, coverage, openness } = best!;
  const arrows: ArrowSpec[] = drafts.map((d, id) => ({
    id,
    cells: d.cells.slice().reverse(),
    dir: d.dir,
    tailDir: d.tailDir,
    kind: 'plain',
    ice: 0,
    pair: -1,
    color: 0,
  }));
  const solution = arrows.map((a) => a.id).reverse();
  addSpecials(topo, arrows, solution, spec, rng);
  colourArrows(topo, arrows, rng);
  return { spec, topo, arrows, solution, coverage, openness };
}
