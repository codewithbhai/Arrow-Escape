import {
  BufferAttribute, BufferGeometry, CapsuleGeometry, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Euler, Matrix4, MeshStandardMaterial,
  Quaternion, Shape, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { FormId } from '../data/forms';

/** One cross-section of a body: how far along it sits (0 tail, 1 head), and its half width, half height and crest. */
export interface Ring { f: number; w: number; t: number; crest: number }

/** Geometry for a head: `skin` takes the arrow's own material, `extra` is pre-coloured. +x is forward, +z is up. */
export interface Part { skin?: BufferGeometry; extra?: BufferGeometry }
export interface Head extends Part {
  /** Upper jaw, hinged at `hinge`, that swings up by `gape` radians. */
  jaw?: Part & { hinge: number; gape: number };
  /** Flicks in and out. */
  tongue?: BufferGeometry;
}

export interface FormShape {
  /** Segments around the body. */
  round: number;
  /** 2 is a round body, larger is boxier. */
  square: number;
  /** Strength of the idle floating wave. */
  wave: number;
  /** Side-to-side swing and up-down hump while moving. */
  sway: number;
  hump: number;
  /** Shader pattern used when the skin has none of its own. */
  pattern: number;
  /** Length of one repeated body part, or 0. */
  pitch(length: number): number;
  rings(length: number, both: boolean): Ring[];
  head(): Head;
  /** Worn at the tail end of one-headed bodies. */
  tail?(): Part;
}

export const RADIUS = 0.22;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/* ---------- building blocks ---------- */

interface Section { x: number; w: number; top: number; bottom: number; z?: number }

/** A smooth skin stretched over cross-sections, listed from back to front. */
function loft(sections: Section[], square = 2, seg = 16): BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / square);
  for (const s of sections) {
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const q = bend(Math.sin(a));
      pos.push(s.x, s.w * bend(Math.cos(a)), (s.z ?? 0) + q * (q > 0 ? s.top : s.bottom));
    }
  }
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j, b = i * seg + ((j + 1) % seg), c = a + seg, d = b + seg;
      index.push(a, b, c, b, d, c);
    }
  }
  for (const [i, flip] of [[0, true], [sections.length - 1, false]] as const) {
    const s = sections[i];
    const mid = pos.length / 3;
    pos.push(s.x, 0, (s.z ?? 0) + (s.top - s.bottom) / 2);
    for (let j = 0; j < seg; j++) {
      const a = i * seg + j, b = i * seg + ((j + 1) % seg);
      index.push(...(flip ? [mid, b, a] : [mid, a, b]));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A flat blade with soft edges, drawn in plan view. */
function blade(points: [number, number][], thick: number, z = 0): BufferGeometry {
  const s = new Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
  g.translate(0, 0, z - thick / 2);
  return toCreasedNormals(g, 0.6);
}

const at = (g: BufferGeometry, x: number, y: number, z: number, rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1]) =>
  g.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(...scale)));
const ball = (r: number, x: number, y: number, z: number, scale: [number, number, number] = [1, 1, 1]) => at(new SphereGeometry(r, 14, 10), x, y, z, [0, 0, 0], scale);
const both = (make: (side: 1 | -1) => BufferGeometry[]) => [...make(1), ...make(-1)];

function strip(g: BufferGeometry, names: string[]): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  for (const n of Object.keys(out.attributes)) if (!names.includes(n)) out.deleteAttribute(n);
  return out;
}
/** Join pieces that wear the arrow's own colour. */
function skin(...parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts.map((p) => strip(p, ['position', 'normal'])))!;
  const n = g.attributes.position.count;
  const up = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) up[i * 3 + 2] = 1;
  g.setAttribute('aUp', new BufferAttribute(up, 3));
  g.setAttribute('aAlong', new BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aRound', new BufferAttribute(new Float32Array(n), 1));
  return g;
}
/** Join pieces with fixed colours: eyes, teeth, horns, lamps. */
function extra(...parts: [string, ...BufferGeometry[]][]): BufferGeometry {
  const all: BufferGeometry[] = [];
  for (const [color, ...geos] of parts) {
    const c = new Color(color);
    for (const g of geos) {
      const s = strip(g, ['position', 'normal']);
      const n = s.attributes.position.count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(col, i * 3);
      s.setAttribute('color', new BufferAttribute(col, 3));
      all.push(s);
    }
  }
  return mergeGeometries(all)!;
}

/** Shared by eyes, teeth and trimmings on every arrow. */
export const extraMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.28, envMapIntensity: 0.7 });

/** Rounded, bevelled arrowhead lying flat. */
function arrowhead(): BufferGeometry {
  const tip = 0.42, back = -0.22, half = 0.36, notch = -0.14;
  const corners: [number, number, number][] = [[tip, 0, 0.1], [back, half, 0.1], [notch, 0, 0.12], [back, -half, 0.1]];
  const shape = new Shape();
  corners.forEach(([x, y, r], i) => {
    const [px, py] = corners[(i + 3) % 4];
    const [nx, ny] = corners[(i + 1) % 4];
    const a = Math.hypot(px - x, py - y), b = Math.hypot(nx - x, ny - y);
    const sx = x + ((px - x) / a) * r, sy = y + ((py - y) / a) * r;
    if (i === 0) shape.moveTo(sx, sy);
    else shape.lineTo(sx, sy);
    shape.quadraticCurveTo(x, y, x + ((nx - x) / b) * r, y + ((ny - y) / b) * r);
  });
  shape.closePath();
  const raw = new ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.075, bevelOffset: -0.03, bevelSegments: 5, curveSegments: 6 });
  raw.translate(0, 0, -0.08);
  return toCreasedNormals(raw, 0.7);
}

/* ---------- body profiles ---------- */

/** Evenly spaced rings shaped by distance from the tail and from the head. */
function profile(length: number, perCell: number, shape: (tail: number, head: number) => Omit<Ring, 'f'>): Ring[] {
  const n = Math.max(8, Math.ceil(length * perCell));
  return Array.from({ length: n }, (_, i) => {
    const f = i / (n - 1);
    return { f, ...shape(f * length, (1 - f) * length) };
  });
}
/** Close the tail so no hole shows. */
const capped = (rings: Ring[]): Ring[] => [{ ...rings[0], w: 0.004, t: 0.004, crest: 0 }, ...rings];

/** Cut a body into equal parts and repeat one outline in each. */
function repeat(length: number, size: number, outline: [number, number, number][]): Ring[] {
  const n = Math.max(1, Math.round(length / size));
  const out: Ring[] = [];
  for (let k = 0; k < n; k++) for (const [u, w, t] of outline) out.push({ f: (k + u) / n, w, t, crest: 0 });
  return out;
}
const fit = (length: number, size: number) => length / Math.max(1, Math.round(length / size));

const COACH = 1.08;
const BEAD = 0.52;
const coach: [number, number, number][] = [
  [0, 0.07, 0.06], [0.045, 0.07, 0.06], [0.05, 0.235, 0.2], [0.07, 0.25, 0.215], [0.2, 0.25, 0.215], [0.35, 0.25, 0.215], [0.5, 0.25, 0.215],
  [0.65, 0.25, 0.215], [0.8, 0.25, 0.215], [0.93, 0.25, 0.215], [0.95, 0.235, 0.2], [0.955, 0.07, 0.06], [1, 0.07, 0.06],
];
const bead: [number, number, number][] = Array.from({ length: 9 }, (_, i) => {
  const r = 0.1 + 0.145 * Math.sqrt(Math.sin((i / 8) * Math.PI));
  return [i / 8, r, r * 0.94];
});

/* ---------- the forms ---------- */

/** Head of a biting animal: a fixed lower jaw with a red mouth, and an upper jaw that swings open. */
function jaws(scale: number): { lower: BufferGeometry; mouth: BufferGeometry } {
  const s = scale;
  return {
    lower: loft([
      { x: -0.3, w: 0.15 * s, top: 0.03, bottom: 0.1 }, { x: -0.1, w: 0.25 * s, top: 0.03, bottom: 0.15 }, { x: 0.12, w: 0.24 * s, top: 0.02, bottom: 0.14 },
      { x: 0.32, w: 0.15 * s, top: 0.02, bottom: 0.09 }, { x: 0.42, w: 0.07 * s, top: 0.02, bottom: 0.05 },
    ].map((q) => ({ ...q, z: -0.05 }))),
    mouth: loft([
      { x: -0.1, w: 0.2 * s, top: 0.02, bottom: 0.02 }, { x: 0.14, w: 0.2 * s, top: 0.02, bottom: 0.02 }, { x: 0.33, w: 0.11 * s, top: 0.02, bottom: 0.02 },
    ].map((q) => ({ ...q, z: -0.02 }))),
  };
}
const tooth = (x: number, y: number, len: number, r = 0.03) => at(new ConeGeometry(r, len, 8), x, y, -len / 2, [-Math.PI / 2, 0, 0]);

const SHAPES: Record<FormId, FormShape> = {
  arrow: {
    round: 12, square: 2, wave: 1, sway: 0, hump: 0, pattern: 0,
    pitch: () => 0,
    rings(length) {
      const caps = 5;
      const round = Array.from({ length: caps }, (_, i) => {
        const a = (i / caps) * (Math.PI / 2);
        return { f: (-RADIUS * Math.cos(a)) / length, w: Math.max(0.002, RADIUS * Math.sin(a)), t: Math.max(0.002, RADIUS * Math.sin(a)), crest: 0 };
      });
      return [...round, ...profile(length, 9, () => ({ w: RADIUS, t: RADIUS, crest: 0 }))];
    },
    head: () => ({ skin: skin(arrowhead()) }),
  },

  snake: {
    round: 14, square: 2, wave: 1.1, sway: 0.13, hump: 0, pattern: 6,
    pitch: () => 0,
    rings(length, two) {
      const thin = Math.min(1.9, length * 0.62);
      return capped(profile(length, 9, (tail, head) => {
        const taper = two ? 1 : 0.2 + 0.8 * smooth(tail / thin);
        const neck = 1 - 0.3 * Math.exp(-(((head - 0.42) / 0.3) ** 2)) - (two ? 0.3 * Math.exp(-(((tail - 0.42) / 0.3) ** 2)) : 0);
        const r = 0.225 * taper * neck;
        return { w: r, t: r * 0.92, crest: 0 };
      }));
    },
    head() {
      const { lower, mouth } = jaws(1.08);
      const top = loft([
        { x: -0.34, w: 0.13, top: 0.13, bottom: 0.03 }, { x: -0.22, w: 0.24, top: 0.17, bottom: 0.03 }, { x: -0.06, w: 0.335, top: 0.2, bottom: 0.03 },
        { x: 0.1, w: 0.3, top: 0.19, bottom: 0.03 }, { x: 0.25, w: 0.21, top: 0.14, bottom: 0.03 }, { x: 0.38, w: 0.15, top: 0.1, bottom: 0.03 },
        { x: 0.46, w: 0.08, top: 0.05, bottom: 0.02 },
      ]);
      return {
        skin: skin(lower),
        extra: extra(['#b3122e', mouth]),
        jaw: {
          hinge: -0.16, gape: 1.05,
          skin: skin(top, ...both((s) => [ball(0.1, 0.06, s * 0.2, 0.14, [1.2, 0.8, 0.8])])),
          extra: extra(
            ['#ffe24a', ...both((s) => [ball(0.078, 0.1, s * 0.215, 0.175)])],
            ['#12100c', ...both((s) => [ball(0.05, 0.125, s * 0.235, 0.205, [1.25, 0.42, 1])]), ...both((s) => [ball(0.022, 0.4, s * 0.06, 0.085)])],
            ['#ffffff', ...both((s) => [tooth(0.33, s * 0.085, 0.2, 0.035), tooth(0.2, s * 0.15, 0.08)])],
            ['#c92a45', at(loft([{ x: -0.1, w: 0.2, top: 0.01, bottom: 0.01 }, { x: 0.12, w: 0.22, top: 0.01, bottom: 0.01 }, { x: 0.36, w: 0.1, top: 0.01, bottom: 0.01 }]), 0, 0, -0.025)],
          ),
        },
        tongue: extra(['#e5143f', at(new CapsuleGeometry(0.017, 0.2, 3, 6), 0.5, 0, 0, [0, 0, Math.PI / 2]),
          ...both((s) => [at(new CapsuleGeometry(0.013, 0.1, 3, 6), 0.645, s * 0.032, 0, [0, 0, Math.PI / 2 + s * 0.55])])]),
      };
    },
  },

  train: {
    round: 16, square: 5, wave: 0.15, sway: 0, hump: 0, pattern: 7,
    pitch: (length) => fit(length, COACH),
    rings: (length) => repeat(length, COACH, coach),
    head() {
      const cab = loft([{ x: -0.36, w: 0.25, top: 0.27, bottom: 0.2 }, { x: -0.34, w: 0.26, top: 0.29, bottom: 0.2 }, { x: -0.1, w: 0.26, top: 0.29, bottom: 0.2 }, { x: -0.08, w: 0.25, top: 0.27, bottom: 0.2 }], 6);
      const boiler = loft([{ x: -0.1, w: 0.185, top: 0.2, bottom: 0.16 }, { x: 0.22, w: 0.185, top: 0.2, bottom: 0.16 }, { x: 0.26, w: 0.16, top: 0.17, bottom: 0.13 }]);
      const ram = loft([{ x: 0.14, w: 0.29, top: 0.02, bottom: 0.1, z: -0.1 }, { x: 0.24, w: 0.27, top: 0.03, bottom: 0.1, z: -0.1 }, { x: 0.47, w: 0.03, top: 0.01, bottom: 0.08, z: -0.12 }], 4);
      return {
        skin: skin(cab, boiler, loft([{ x: -0.42, w: 0.3, top: 0.035, bottom: 0.02, z: 0.29 }, { x: -0.04, w: 0.3, top: 0.035, bottom: 0.02, z: 0.29 }], 6)),
        extra: extra(
          ['#2a2622', at(new CylinderGeometry(0.1, 0.07, 0.17, 14), 0.14, 0, 0.27, [Math.PI / 2, 0, 0]), at(new CylinderGeometry(0.19, 0.19, 0.03, 16), 0.225, 0, 0.01, [0, 0, Math.PI / 2])],
          ['#ffcf3f', ram, at(new TorusGeometry(0.188, 0.022, 8, 22), 0.02, 0, 0.02, [0, Math.PI / 2, 0]), ball(0.055, 0, 0, 0.23)],
          ['#fff6c8', ball(0.075, 0.27, 0, 0.1)],
        ),
      };
    },
    tail: () => ({ extra: extra(['#ff3030', ...both((s) => [ball(0.05, -0.03, s * 0.13, 0.05)])]) }),
  },

  caterpillar: {
    round: 12, square: 2, wave: 1.3, sway: 0, hump: 0.15, pattern: 9,
    pitch: (length) => fit(length, BEAD),
    rings: (length) => repeat(length, BEAD, bead),
    head: () => ({
      skin: skin(loft([
        { x: -0.28, w: 0.08, top: 0.08, bottom: 0.08 }, { x: -0.22, w: 0.2, top: 0.2, bottom: 0.17 }, { x: -0.06, w: 0.3, top: 0.28, bottom: 0.2 }, { x: 0.12, w: 0.3, top: 0.27, bottom: 0.2 },
        { x: 0.28, w: 0.2, top: 0.17, bottom: 0.14 }, { x: 0.36, w: 0.08, top: 0.07, bottom: 0.06 },
      ])),
      extra: extra(
        ['#ffffff', ...both((s) => [ball(0.115, 0.13, s * 0.135, 0.2)])],
        ['#1a1420', ...both((s) => [ball(0.068, 0.185, s * 0.135, 0.255)]), ...both((s) => [at(new CapsuleGeometry(0.016, 0.24, 3, 6), 0.27, s * 0.22, 0.24, [0, 0, Math.PI / 2 + s * 0.62])])],
        ['#ffd23f', ...both((s) => [ball(0.05, 0.4, s * 0.31, 0.24)])],
        ['#ff6f91', ...both((s) => [ball(0.06, 0.2, s * 0.24, 0.06)]), ball(0.045, 0.375, 0, 0.05)],
      ),
    }),
  },

  shark: {
    round: 14, square: 2, wave: 1.1, sway: 0.12, hump: 0, pattern: 8,
    pitch: () => 0,
    rings(length, two) {
      const fins = length > 4.5 ? [length * 0.38, length * 0.66] : [length * 0.58];
      return capped(profile(length, 11, (tail, head) => {
        const taper = two ? 1 : 0.3 + 0.7 * smooth(tail / (length * 0.6));
        const r = 0.235 * taper;
        let crest = 0;
        for (const f of fins) {
          const u = (tail - f) / 0.62; // rises from the front and falls away sharply behind
          if (u > 0 && u < 1 && head > 0.6) crest = Math.max(crest, 0.34 * Math.min(u / 0.22, (1 - u) / 0.78));
        }
        return { w: r, t: r * 0.9, crest: crest * (0.5 + 0.5 * taper) };
      }));
    },
    head() {
      const { lower, mouth } = jaws(1);
      const top = loft([
        { x: -0.36, w: 0.2, top: 0.19, bottom: 0.03 }, { x: -0.12, w: 0.27, top: 0.22, bottom: 0.03 }, { x: 0.1, w: 0.255, top: 0.19, bottom: 0.03 },
        { x: 0.28, w: 0.17, top: 0.12, bottom: 0.03 }, { x: 0.42, w: 0.08, top: 0.06, bottom: 0.03 }, { x: 0.49, w: 0.02, top: 0.02, bottom: 0.01 },
      ]);
      const fin = (s: 1 | -1) => blade([[0.0, s * 0.2], [-0.2, s * 0.49], [-0.33, s * 0.5], [-0.26, s * 0.18]], 0.05, -0.04);
      return {
        skin: skin(lower, fin(1), fin(-1)),
        extra: extra(['#c21f3a', mouth]),
        jaw: {
          hinge: -0.2, gape: 0.95,
          skin: skin(top),
          extra: extra(
            ['#ffffff', ...both((s) => [0.06, 0.14, 0.22, 0.3].map((x) => tooth(x, s * (0.215 - x * 0.45), 0.09, 0.032))), ...both((s) => [ball(0.06, 0.1, s * 0.205, 0.125)])],
            ['#0c1420', ...both((s) => [ball(0.046, 0.118, s * 0.222, 0.145)])],
            ['#d6405a', at(loft([{ x: -0.1, w: 0.2, top: 0.01, bottom: 0.01 }, { x: 0.12, w: 0.2, top: 0.01, bottom: 0.01 }, { x: 0.34, w: 0.1, top: 0.01, bottom: 0.01 }]), 0, 0, -0.025)],
          ),
        },
      };
    },
    tail: () => ({ skin: skin(blade([[0.16, 0], [-0.24, 0.36], [-0.36, 0.34], [-0.16, 0], [-0.36, -0.34], [-0.24, -0.36]], 0.05)) }),
  },

  dragon: {
    round: 12, square: 2, wave: 1.3, sway: 0.14, hump: 0.05, pattern: 10,
    pitch: () => 0,
    rings(length, two) {
      const thin = Math.min(2.4, length * 0.66);
      return capped(profile(length, 11, (tail, head) => {
        const taper = two ? 1 : 0.18 + 0.82 * smooth(tail / thin);
        const r = 0.22 * taper * (1 - 0.14 * Math.exp(-(((head - 0.4) / 0.26) ** 2)));
        const saw = (head % 0.44) / 0.44; // spikes lean towards the tail
        const spike = head > 0.42 && (two ? tail > 0.42 : tail > 0.3) ? 0.2 * (saw < 0.72 ? saw / 0.72 : (1 - saw) / 0.28) * (0.35 + 0.65 * taper) : 0;
        return { w: r, t: r * 0.94, crest: spike };
      }));
    },
    head() {
      const { lower, mouth } = jaws(0.95);
      const top = loft([
        { x: -0.34, w: 0.16, top: 0.17, bottom: 0.03 }, { x: -0.16, w: 0.27, top: 0.24, bottom: 0.03 }, { x: 0, w: 0.26, top: 0.24, bottom: 0.03 },
        { x: 0.13, w: 0.17, top: 0.16, bottom: 0.03 }, { x: 0.28, w: 0.155, top: 0.13, bottom: 0.03 }, { x: 0.41, w: 0.16, top: 0.13, bottom: 0.03 }, { x: 0.48, w: 0.09, top: 0.06, bottom: 0.02 },
      ]);
      const frill = (s: 1 | -1) => blade([[-0.02, s * 0.2], [-0.3, s * 0.47], [-0.36, s * 0.3], [-0.34, s * 0.14]], 0.05, 0.02);
      return {
        skin: skin(lower, frill(1), frill(-1)),
        extra: extra(['#ff5a1f', mouth]),
        jaw: {
          hinge: -0.2, gape: 0.95,
          skin: skin(top, ...both((s) => [ball(0.06, 0.4, s * 0.1, 0.12)])),
          extra: extra(
            ['#ffd166', ...both((s) => [at(new ConeGeometry(0.07, 0.44, 10), -0.31, s * 0.15, 0.3, [0, 0, Math.PI / 2 - s * 0.2])])],
            ['#fff36b', ...both((s) => [ball(0.068, 0.03, s * 0.19, 0.19, [1.3, 0.8, 0.8])])],
            ['#1b0a06', ...both((s) => [ball(0.036, 0.055, s * 0.215, 0.215, [1.2, 0.5, 1])]), ...both((s) => [ball(0.026, 0.43, s * 0.1, 0.165)])],
            ['#ffffff', ...both((s) => [tooth(0.38, s * 0.11, 0.13), tooth(0.24, s * 0.12, 0.08), tooth(0.14, s * 0.13, 0.07)])],
          ),
        },
      };
    },
  },

  rocket: {
    round: 12, square: 2, wave: 0.5, sway: 0, hump: 0, pattern: 11,
    pitch: () => 0,
    rings: (length, two) => capped(profile(length, 8, (tail) => {
      const r = two ? 0.15 : 0.05 + 0.125 * smooth(tail / length);
      return { w: r, t: r, crest: 0 };
    })),
    head: () => ({
      skin: skin(
        loft([{ x: -0.3, w: 0.14, top: 0.14, bottom: 0.14 }, { x: -0.26, w: 0.19, top: 0.19, bottom: 0.18 }, { x: -0.1, w: 0.225, top: 0.225, bottom: 0.2 }, { x: 0.1, w: 0.205, top: 0.205, bottom: 0.19 }, { x: 0.16, w: 0.19, top: 0.19, bottom: 0.18 }]),
        ...both((s) => [blade([[0, s * 0.16], [-0.3, s * 0.42], [-0.42, s * 0.42], [-0.28, s * 0.12]], 0.05)]),
      ),
      extra: extra(
        ['#ff3b4e', loft([{ x: 0.15, w: 0.192, top: 0.192, bottom: 0.182 }, { x: 0.28, w: 0.145, top: 0.145, bottom: 0.14 }, { x: 0.4, w: 0.075, top: 0.075, bottom: 0.07 }, { x: 0.48, w: 0.012, top: 0.012, bottom: 0.012 }])],
        ['#ffffff', at(new TorusGeometry(0.096, 0.026, 8, 22), -0.05, 0, 0.215)],
        ['#3fb7ff', ball(0.092, -0.05, 0, 0.19, [1, 1, 0.55])],
        ['#39404e', at(new CylinderGeometry(0.15, 0.11, 0.09, 16), -0.32, 0, 0, [0, 0, -Math.PI / 2])],
      ),
    }),
  },
};

export const shapeOf = (id: FormId): FormShape => SHAPES[id];

const heads = new Map<FormId, Head>();
const tails = new Map<FormId, Part>();
/** Head and tail geometry is built once per form and shared. */
export function headOf(id: FormId): Head {
  let h = heads.get(id);
  if (!h) heads.set(id, (h = SHAPES[id].head()));
  return h;
}
const shut = new Map<FormId, Part>();
/** A biting head with its mouth closed, joined into as few pieces as possible: most heads look like this most of the time. */
export function shutOf(id: FormId): Part | null {
  const h = headOf(id);
  if (!h.jaw) return null;
  let s = shut.get(id);
  if (!s) shut.set(id, (s = { skin: mergeGeometries([h.skin!, h.jaw.skin!])!, extra: mergeGeometries([h.extra!, h.jaw.extra!])! }));
  return s;
}
export function tailOf(id: FormId): Part | null {
  const make = SHAPES[id].tail;
  if (!make) return null;
  let t = tails.get(id);
  if (!t) tails.set(id, (t = make()));
  return t;
}
