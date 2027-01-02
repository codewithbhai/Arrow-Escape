/**
 * Board silhouettes. Each shape answers "is this point inside?" on a -1..1 square
 * (x to the right, y up), so one definition works at any board size.
 */
export type ShapeId =
  | 'rect' | 'heart' | 'kite' | 'mango' | 'star' | 'lotus' | 'fish' | 'butterfly'
  | 'moon' | 'diya' | 'damru' | 'jharokha' | 'leaf' | 'ring' | 'arrow' | 'drop'
  | 'crown' | 'bell' | 'gem' | 'tree' | 'cat' | 'skull';

type Inside = (x: number, y: number) => boolean;

const circle = (x: number, y: number, cx: number, cy: number, r: number) =>
  (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
const ellipse = (x: number, y: number, cx: number, cy: number, rx: number, ry: number) =>
  ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

export const SHAPES: Record<ShapeId, { aspect: number; inside: Inside }> = {
  rect: { aspect: 1.35, inside: () => true },
  heart: {
    aspect: 0.98,
    inside: (x, y) => {
      const px = x * 1.18;
      const py = y * 1.16 + 0.1;
      const a = px * px + py * py - 1;
      return a * a * a - px * px * py * py * py <= 0;
    },
  },
  kite: {
    aspect: 1.35,
    inside: (x, y) => {
      const body = y > -0.55 && Math.abs(x) <= (y > 0.2 ? (1 - y) / 0.8 : (y + 0.62) / 0.82);
      const tail = y <= -0.5 && Math.abs(x) <= 0.16 + Math.max(0, -y - 0.55) * 0.75;
      return body || tail;
    },
  },
  mango: {
    aspect: 1.25,
    inside: (x, y) => {
      if (ellipse(x, y, -0.08, -0.26, 0.92, 0.76)) return true;
      const t = (y - 0.1) / 0.9;
      if (t < 0 || t > 1) return false;
      const mid = -0.3 + 1.0 * t * t;
      return Math.abs(x - mid) <= 0.62 * (1 - t) + 0.14;
    },
  },
  star: {
    aspect: 1,
    inside: (x, y) => {
      const a = Math.atan2(x, y + 0.06);
      const r = Math.hypot(x, y + 0.06);
      const k = Math.PI / 5;
      const m = Math.abs((((a % (2 * k)) + 2 * k) % (2 * k)) - k) / k;
      return r <= 0.56 + 0.5 * m;
    },
  },
  lotus: {
    aspect: 0.82,
    inside: (x, y) => {
      const ax = Math.abs(x);
      const mid = ellipse(x, y, 0, 0.12, 0.36, 0.88);
      const side = ellipse(ax * 0.82 + y * 0.42, y * 0.82 - ax * 0.42, 0.42, -0.2, 0.3, 0.78) ||
        ellipse(ax, y, 0.5, -0.1, 0.32, 0.62);
      const low = ellipse(x, y, 0, -0.52, 1, 0.42);
      return mid || side || low;
    },
  },
  fish: {
    aspect: 0.72,
    inside: (x, y) =>
      ellipse(x, y, -0.2, 0, 0.8, 0.82) ||
      (x > 0.42 && Math.abs(y) <= (x - 0.3) * 1.42),
  },
  butterfly: {
    aspect: 0.9,
    inside: (x, y) => {
      const ax = Math.abs(x);
      return ellipse(ax, y, 0.55, 0.4, 0.47, 0.58) || ellipse(ax, y, 0.45, -0.52, 0.4, 0.46) ||
        (ax < 0.16 && Math.abs(y) < 0.72);
    },
  },
  moon: {
    aspect: 1.1,
    inside: (x, y) => circle(x * 1.02, y, 0, 0, 1.01) && !circle(x, y, 0.62, 0.26, 0.66),
  },
  diya: {
    aspect: 1,
    inside: (x, y) => {
      const bowl = y <= -0.1 && y >= -0.95 && Math.abs(x) <= Math.sqrt(Math.max(0, 1 - ((y + 0.1) / 0.92) ** 2));
      const t = (y + 0.1) / 1.1;
      const flame = t >= 0 && t <= 1 && Math.abs(x) <= 0.46 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) + 0.06;
      return bowl || flame;
    },
  },
  damru: {
    aspect: 1.3,
    inside: (x, y) => Math.abs(x) <= 0.36 + 0.64 * Math.min(1, Math.abs(y) * 1.12),
  },
  jharokha: {
    aspect: 1.35,
    inside: (x, y) => {
      if (y < -0.72) return true;
      if (y < 0.28) return Math.abs(x) <= 0.82;
      const t = (y - 0.28) / 0.72;
      return Math.abs(x) <= 0.82 * Math.sqrt(Math.max(0, 1 - t * t)) + 0.08 * (1 - t);
    },
  },
  leaf: {
    aspect: 1.3,
    inside: (x, y) => Math.abs(x) <= 1.02 * Math.cos((Math.PI / 2) * Math.min(1, Math.abs(y * 0.93))) ** 0.85,
  },
  ring: {
    aspect: 1,
    inside: (x, y) => {
      const r = Math.hypot(x, y);
      return r <= 1.03 && r >= 0.36;
    },
  },
  arrow: {
    aspect: 1.15,
    inside: (x, y) => (y >= 0 ? Math.abs(x) <= (1.08 - y) * 0.98 : Math.abs(x) <= 0.5),
  },
  drop: {
    aspect: 1.35,
    inside: (x, y) => {
      if (ellipse(x, y, 0, -0.32, 0.96, 0.7)) return true;
      const t = (y + 0.1) / 1.1;
      return t >= 0 && t <= 1 && Math.abs(x) <= 0.9 * (1 - t) ** 0.8 + 0.05;
    },
  },
  crown: {
    aspect: 0.86,
    inside: (x, y) => {
      if (y < -0.1) return Math.abs(x) <= 0.9;
      const ax = Math.abs(x);
      return y <= 1 - Math.min(ax, Math.abs(ax - 0.9)) * 2.5;
    },
  },
  bell: {
    aspect: 1.15,
    inside: (x, y) => {
      if (y < -0.72) return Math.abs(x) <= 0.34;
      if (y < -0.48) return true;
      const t = (y + 0.48) / 1.48;
      return Math.abs(x) <= 0.3 + 0.52 * Math.sqrt(Math.max(0, 1 - t * t)) - 0.2 * t;
    },
  },
  gem: {
    aspect: 1,
    inside: (x, y) => (y > 0.35 ? Math.abs(x) <= 1.02 - (y - 0.35) * 0.72 : Math.abs(x) <= (y + 1.06) * 0.76),
  },
  tree: {
    aspect: 1.25,
    inside: (x, y) => {
      if (y < -0.62) return Math.abs(x) <= 0.26;
      const t = y > 0.3 ? (1 - y) / 0.7 : y > -0.18 ? 0.42 + (0.3 - y) * 1.1 : 0.5 + (-0.18 - y) * 1.15;
      return Math.abs(x) <= t * (y > 0.3 ? 0.66 : 1);
    },
  },
  cat: {
    aspect: 0.98,
    inside: (x, y) => {
      const ax = Math.abs(x);
      return ellipse(x, y, 0, -0.2, 0.96, 0.8) || (y > 0.1 && y <= 1 - Math.abs(ax - 0.66) * 2.4 && ax > 0.2);
    },
  },
  skull: {
    aspect: 1.15,
    inside: (x, y) => {
      const ax = Math.abs(x);
      const bone = ellipse(x, y, 0, 0.22, 1, 0.8) || (y < -0.2 && ax <= 0.58);
      const eye = ellipse(ax, y, 0.42, 0.1, 0.25, 0.23);
      const nose = y < -0.16 && y > -0.42 && ax < 0.12;
      return bone && !eye && !nose;
    },
  },
};

export interface Mask {
  w: number;
  h: number;
  on: boolean[];
}

/** Rasterise a shape to a grid of cells, `w` cells wide. */
export function shapeMask(id: ShapeId, w: number, hOverride?: number): Mask {
  const shape = SHAPES[id];
  const h = hOverride ?? Math.max(3, Math.round(w * shape.aspect));
  const on = new Array<boolean>(w * h).fill(false);
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const x = ((c + 0.5) / w) * 2 - 1;
      const y = 1 - ((r + 0.5) / h) * 2;
      on[r * w + c] = shape.inside(x, y);
    }
  }
  return tidyMask({ w, h, on });
}

/** Remove cells that only touch the board at a corner, then keep the largest connected piece. */
export function tidyMask(mask: Mask): Mask {
  const { w, h } = mask;
  const on = mask.on.slice();
  const at = (c: number, r: number) => c >= 0 && r >= 0 && c < w && r < h && on[r * w + c];
  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    for (let r = 0; r < h - 1; r++) {
      for (let c = 0; c < w - 1; c++) {
        const a = at(c, r), b = at(c + 1, r), d = at(c, r + 1), e = at(c + 1, r + 1);
        if (a && e && !b && !d) { on[r * w + c + 1] = true; changed = true; }
        if (b && d && !a && !e) { on[r * w + c] = true; changed = true; }
      }
    }
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        if (!at(c, r)) continue;
        const n = +at(c - 1, r) + +at(c + 1, r) + +at(c, r - 1) + +at(c, r + 1);
        if (n < 2) { on[r * w + c] = false; changed = true; }
      }
    }
    if (!changed) break;
  }
  const seen = new Int32Array(w * h).fill(-1);
  let best = -1, bestSize = 0, group = 0;
  for (let i = 0; i < on.length; i++) {
    if (!on[i] || seen[i] >= 0) continue;
    const stack = [i];
    seen[i] = group;
    let size = 0;
    while (stack.length) {
      const k = stack.pop()!;
      size++;
      const c = k % w, r = (k / w) | 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc, nr = r + dr;
        if (at(nc, nr) && seen[nr * w + nc] < 0) {
          seen[nr * w + nc] = group;
          stack.push(nr * w + nc);
        }
      }
    }
    if (size > bestSize) { bestSize = size; best = group; }
    group++;
  }
  for (let i = 0; i < on.length; i++) if (seen[i] !== best) on[i] = false;
  return { w, h, on };
}
