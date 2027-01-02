import type { LevelSpec } from './generator';
import { hashSeed, Rng } from './rng';
import type { ShapeId } from './shapes';
import { FORMS, type FormId } from '../data/forms';
import { THEMES, type ThemeId } from '../data/themes';

export type Rating = 'easy' | 'normal' | 'hard' | 'expert' | 'danger' | 'deadly';
export type Mode = 'journey' | 'daily' | 'cube' | 'rush' | 'zen';
export type Mechanic = 'cube' | 'two' | 'turn' | 'ice' | 'lock';
export type ZenSize = 'small' | 'medium' | 'large';

export interface LevelPlan {
  mode: Mode;
  /** Level number, or the running board count in rush and zen. */
  number: number;
  theme: ThemeId;
  form: FormId;
  rating: Rating;
  /** Kites the player starts with. */
  lives: number;
  spec: LevelSpec;
  /** Mechanic to explain the first time it appears. */
  intro?: Mechanic;
}

export const KITES = 3;
export const PER_WORLD = 20;
type Extra = 'twoWay' | 'turns' | 'ice' | 'locks';
interface World { form: FormId; has: Extra[] }

/** What each world of the first journey looks and plays like, in the same order as THEMES. */
const TOUR: World[] = [
  { form: 'arrow', has: [] },
  { form: 'snake', has: [] },
  { form: 'snake', has: ['twoWay'] },
  { form: 'train', has: ['turns'] },
  { form: 'train', has: ['ice'] },
  { form: 'caterpillar', has: ['locks'] },
  { form: 'caterpillar', has: ['turns', 'twoWay'] },
  { form: 'shark', has: ['twoWay', 'ice'] },
  { form: 'dragon', has: ['ice', 'locks'] },
  { form: 'dragon', has: ['twoWay', 'turns', 'locks'] },
  { form: 'rocket', has: ['twoWay', 'turns', 'ice'] },
  { form: 'rocket', has: ['twoWay', 'turns', 'ice', 'locks'] },
];
const INTROS: Record<number, Mechanic> = { 10: 'cube', 41: 'two', 61: 'turn', 81: 'ice', 101: 'lock' };

export const worldOf = (level: number) => Math.floor((level - 1) / PER_WORLD);
export const themeOf = (level: number): ThemeId => THEMES[worldOf(level) % THEMES.length].id;
/** After the first journey the looks go round out of step with the worlds, so 84 worlds pass before a pair repeats. */
export const formOf = (level: number): FormId => {
  const w = worldOf(level);
  return w < TOUR.length ? TOUR[w].form : FORMS[w % FORMS.length].id;
};
/** The last level of every world is a danger level, and every hundredth level is the most dangerous of all. */
export const isDeadly = (level: number) => level % 100 === 0;
export const isDanger = (level: number) => level % PER_WORLD === 0;

const SHAPE_ORDER: ShapeId[] = [
  'heart', 'kite', 'star', 'mango', 'cat', 'fish', 'ring', 'butterfly', 'diya', 'crown',
  'moon', 'damru', 'gem', 'leaf', 'jharokha', 'lotus', 'tree', 'drop', 'bell', 'arrow',
];
const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.min(1, Math.max(0, t));

function rate(challenge: number, cells: number): Rating {
  const x = challenge * 0.6 + Math.min(1, cells / 230) * 0.55;
  return x < 0.3 ? 'easy' : x < 0.58 ? 'normal' : x < 0.86 ? 'hard' : 'expert';
}

/** Cuboid sizes grow from a small die to a tall tower. */
function cuboidFor(step: number): { a: number; b: number; c: number } {
  const sizes = [
    [2, 2, 2], [3, 3, 3], [3, 4, 3], [4, 4, 4], [4, 3, 5], [3, 6, 3], [4, 5, 4], [5, 5, 5],
    [4, 7, 4], [5, 6, 5], [6, 4, 6], [6, 6, 6], [5, 8, 5], [6, 7, 6], [7, 6, 7], [6, 9, 6], [7, 7, 7],
  ];
  const [a, b, c] = sizes[Math.min(step, sizes.length - 1)];
  return { a, b, c };
}

function shapeWidth(shape: ShapeId, cells: number): number {
  const fill: Partial<Record<ShapeId, number>> = {
    rect: 1, kite: 0.62, star: 0.62, moon: 0.6, arrow: 0.62, butterfly: 0.76, crown: 0.76, gem: 0.66, tree: 0.56, skull: 0.66,
  };
  const aspect: Record<ShapeId, number> = {
    rect: 1.35, heart: 0.98, kite: 1.35, mango: 1.25, star: 1, lotus: 0.82, fish: 0.72, butterfly: 0.9,
    moon: 1.1, diya: 1, damru: 1.3, jharokha: 1.35, leaf: 1.3, ring: 1, arrow: 1.15, drop: 1.35,
    crown: 0.86, bell: 1.15, gem: 1, tree: 1.25, cat: 0.98, skull: 1.15,
  };
  return Math.max(9, Math.min(17, Math.round(Math.sqrt(cells / ((fill[shape] ?? 0.72) * aspect[shape])))));
}

export function journeyLevel(n: number): LevelPlan {
  const world = worldOf(n);
  const seed = hashSeed(`journey-${n}`);
  const danger = isDanger(n), deadly = isDeadly(n);
  const t = (n - 1) / 170;
  // Each run of five climbs, then eases off, so hard boards are followed by a breather.
  const wave = [0, 0.08, 0.16, 0.26, 0.12][(n - 1) % 5];
  // Past the first ramp boards keep growing, slowly, for hundreds of levels.
  const late = Math.min(1, Math.max(0, n - 170) / 600);
  const challenge = Math.min(1, lerp(0.05, 0.78, t) + late * 0.1 + wave + (danger ? 0.25 : 0));
  const cells = Math.round((lerp(20, 205, t ** 0.72) + late * 60) * (1 + wave * 0.5));
  const length = lerp(3, 7.2, t ** 0.6) + late * 0.6;

  const scale = Math.max(1, Math.round(cells / 70));
  // Danger levels mix in everything the player has met so far.
  const has = new Set(
    world >= TOUR.length ? TOUR[TOUR.length - 1].has : danger ? TOUR.slice(0, world + 1).flatMap((w) => w.has) : TOUR[world].has,
  );
  const extras: Partial<LevelSpec> = {};
  if (has.has('twoWay')) extras.twoWay = 1 + scale;
  if (has.has('turns')) extras.turns = 1 + scale;
  if (has.has('ice')) extras.ice = 1 + scale;
  if (has.has('locks')) extras.locks = Math.min(3, scale);

  let spec: LevelSpec;
  let rating = rate(challenge, cells);
  let lives = KITES;
  const box = (step: number, len: number): LevelSpec => ({
    seed, board: { type: 'cuboid', ...cuboidFor(step) }, length: Math.min(len, length), challenge,
    ice: extras.ice, locks: extras.locks, twoWay: extras.twoWay,
  });
  if (n === 1) {
    spec = { seed, board: { type: 'flat', shape: 'rect', w: 3, h: 4 }, length: 3, challenge: 0 };
  } else if (danger) {
    rating = deadly ? 'deadly' : 'danger';
    lives = deadly ? 1 : 2;
    const w = deadly ? 17 : Math.max(11, Math.min(16, shapeWidth('skull', cells * 1.4)));
    // Skulls and giant cubes take turns; the most dangerous level is always the biggest skull.
    spec = deadly || (n / PER_WORLD) % 2 === 1
      ? { seed, board: { type: 'flat', shape: 'skull', w }, length, challenge, ...extras }
      : box(Math.floor(n / 12) + 2, 6.5);
  } else if (n % 10 === 0) {
    spec = box(Math.floor(n / 13), 6);
  } else if (n % 5 === 0 || (n > 10 && n % 5 === 3)) {
    const shape = SHAPE_ORDER[Math.floor(n / 5 + (n % 5 === 3 ? 9 : 0)) % SHAPE_ORDER.length];
    spec = { seed, board: { type: 'flat', shape, w: shapeWidth(shape, Math.max(62, cells)) }, length, challenge, ...extras };
  } else {
    const width = Math.max(4, Math.min(15, Math.round(Math.sqrt(cells / 1.32))));
    const height = Math.max(4, Math.min(20, Math.round(cells / width)));
    spec = { seed, board: { type: 'flat', shape: 'rect', w: width, h: height }, length, challenge, ...extras };
  }

  return { mode: 'journey', number: n, theme: danger ? 'danger' : themeOf(n), form: formOf(n), rating, lives, spec, intro: INTROS[n] };
}

export const dayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function dailyLevel(key: string): LevelPlan {
  const rng = new Rng(hashSeed(`daily-${key}`));
  const [y, m, d] = key.split('-').map(Number);
  const weekday = new Date(y, m - 1, d).getDay();
  const seed = hashSeed(`daily-board-${key}`);
  const theme = rng.pick(THEMES).id;
  const form = new Rng(hashSeed(`daily-form-${key}`)).pick(FORMS).id;
  if (weekday === 0) {
    const box = cuboidFor(rng.int(5, 8));
    return {
      mode: 'daily', number: d, theme, form, rating: 'hard', lives: KITES,
      spec: { seed, board: { type: 'cuboid', ...box }, length: 5.5, challenge: 0.6, ice: 2, twoWay: 2 },
    };
  }
  const shape = rng.pick(SHAPE_ORDER);
  const challenge = 0.35 + weekday * 0.09;
  const special = rng.pick(['twoWay', 'turns', 'ice', 'locks'] as const);
  return {
    mode: 'daily', number: d, theme, form, rating: weekday < 4 ? 'normal' : 'hard', lives: KITES,
    spec: { seed, board: { type: 'flat', shape, w: 12 + (weekday > 3 ? 2 : 0) }, length: 6, challenge, [special]: special === 'locks' ? 1 : 3 },
  };
}

export function cubeLevel(n: number): LevelPlan {
  const box = cuboidFor(Math.min(13, Math.floor((n + 1) / 2)));
  const challenge = Math.min(1, 0.15 + n * 0.035);
  const cells = 2 * (box.a * box.b + box.b * box.c + box.a * box.c);
  return {
    mode: 'cube', number: n, theme: THEMES[(n * 5 + 1) % THEMES.length].id, form: FORMS[(n - 1) % FORMS.length].id,
    rating: rate(challenge, cells), lives: KITES,
    spec: {
      seed: hashSeed(`cube-${n}`), board: { type: 'cuboid', ...box }, length: Math.min(6.5, 3.6 + n * 0.16), challenge,
      twoWay: n > 6 ? 2 : 0, ice: n > 10 ? 2 : 0, locks: n > 14 ? 1 : 0,
    },
    intro: n === 1 ? 'cube' : undefined,
  };
}

export function rushLevel(index: number, runSeed: number): LevelPlan {
  const cells = Math.min(110, 20 + index * 11);
  const w = Math.max(4, Math.round(Math.sqrt(cells / 1.32)));
  return {
    mode: 'rush', number: index + 1, theme: THEMES[(runSeed + index) % THEMES.length].id, form: FORMS[index % FORMS.length].id, rating: 'normal', lives: KITES,
    spec: {
      seed: (runSeed * 7919 + index * 104729) >>> 0,
      board: { type: 'flat', shape: 'rect', w, h: Math.round(cells / w) },
      length: 3.4 + index * 0.25, challenge: Math.min(0.8, 0.1 + index * 0.07),
    },
  };
}

export function zenLevel(size: ZenSize, index: number, runSeed: number): LevelPlan {
  const rng = new Rng((runSeed * 6151 + index * 7907) >>> 0);
  const cells = { small: 60, medium: 120, large: 215 }[size];
  const cube = rng.chance(0.22);
  const shape = rng.pick(['rect', ...SHAPE_ORDER] as ShapeId[]);
  const boxes = { small: [3, 3, 3], medium: [4, 5, 4], large: [6, 6, 6] }[size];
  return {
    mode: 'zen', number: index + 1, theme: rng.pick(THEMES).id, form: FORMS[(runSeed + index) % FORMS.length].id, rating: 'normal', lives: KITES,
    spec: {
      seed: rng.int(1, 2 ** 31), length: { small: 4, medium: 5.5, large: 7 }[size], challenge: rng.next() * 0.8,
      board: cube
        ? { type: 'cuboid', a: boxes[0], b: boxes[1], c: boxes[2] }
        : { type: 'flat', shape, w: shape === 'rect' ? Math.round(Math.sqrt(cells / 1.35)) : shapeWidth(shape, cells) },
    },
  };
}
