import { Color, MeshPhysicalMaterial, MeshStandardMaterial } from 'three';
import type { Skin } from '../data/skins';

/** Uniforms shared by every arrow, so one write per frame animates the whole board. */
export const shared = {
  uTime: { value: 0 },
  uWave: { value: 0.035 },
  uFlow: { value: 1 },
};

export interface ArrowUniforms {
  uTint: { value: Color };
  uGlow: { value: number };
  uDim: { value: number };
  /** Body length, length of one repeated part, and strength of the idle wave. */
  uLen: { value: number };
  uPitch: { value: number };
  uFloat: { value: number };
}

const VERT_HEAD = /* glsl */ `
attribute float aAlong;
attribute float aRound;
attribute vec3 aUp;
uniform float uTime;
uniform float uWave;
uniform float uFloat;
varying float vAlong;
varying float vRound;
`;

const FRAG_HEAD = /* glsl */ `
uniform float uTime;
uniform float uFlow;
uniform float uGlow;
uniform float uDim;
uniform vec3 uTint;
uniform float uLen;
uniform float uPitch;
varying float vAlong;
varying float vRound;
`;

/** Surface patterns, by number. Each may change `diffuseColor` and add to `shine`, the light the surface gives off. */
const PATTERNS: Record<number, string> = {
  0: '',
  1: 'float st = smoothstep(0.42, 0.5, abs(fract(vAlong * 0.9 + vRound) - 0.5) * 2.0 * 0.92); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.98, 0.94), (1.0 - st) * body);',
  2: 'vec2 q = vec2(vAlong * 3.2, vRound * 6.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 g = fract(q) - 0.5; float dt = length(g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.97, 0.9), (1.0 - smoothstep(0.17, 0.25, dt)) * body); diffuseColor.rgb *= 1.0 - 0.45 * (1.0 - smoothstep(0.04, 0.09, dt)) * body;',
  3: '',
  4: 'float sg = abs(fract(vAlong * 1.25) - 0.5) * 2.0; diffuseColor.rgb *= mix(1.0, 0.52, smoothstep(0.86, 0.95, sg) * body); diffuseColor.rgb *= 0.92 + 0.08 * sin(vRound * 62.0);',
  5: 'float ir = 0.5 + 0.5 * sin(vAlong * 1.1 + dot(normalize(vViewPosition), vec3(2.0, 3.0, 0.0)) * 2.5 + uTime * 0.6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.62, 0.66), ir * 0.62);',
  // Snake: dark-edged diamonds along the spine, fine scales, pale belly.
  6: /* glsl */ `
    float dia = abs(fract(vAlong * 1.5) - 0.5) * 2.0 + abs(vRound - 0.25) * 6.4;
    float core = 1.0 - smoothstep(0.52, 0.62, dia);
    float rim = (1.0 - smoothstep(0.86, 0.98, dia)) - core;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.26, rim * body);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(1.0, 0.96, 0.82), 0.72), core * body);
    vec2 sc = vec2(vAlong * 9.0, vRound * 18.0); sc.x += 0.5 * mod(floor(sc.y), 2.0);
    diffuseColor.rgb *= 1.0 - 0.2 * smoothstep(0.3, 0.5, length(fract(sc) - 0.5)) * body;
    diffuseColor.rgb = mix(vec3(1.0, 0.94, 0.78), diffuseColor.rgb, mix(1.0, smoothstep(-0.75, -0.35, sin(vRound * 6.2832)), body));`,
  // Train: pale roof with vents, lit windows along the sides.
  7: /* glsl */ `
    float car = fract(vAlong / uPitch), up = abs(vRound - 0.25);
    float on = step(0.07, car) * step(car, 0.93) * body;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.14, 0.15), (1.0 - on) * body);
    float roof = (1.0 - smoothstep(0.045, 0.06, up)) * on;
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(1.0, 0.98, 0.93), 0.3), roof);
    float vent = (1.0 - smoothstep(0.16, 0.2, length(vec2((abs(car - 0.5) - 0.22) * uPitch * 2.6, (vRound - 0.25) * 6.0)))) * on;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.18, 0.2), vent);
    float side = smoothstep(0.155, 0.165, up) * (1.0 - smoothstep(0.235, 0.245, up)) * on;
    float win = side * step(0.3, fract(car * 4.0)) * step(0.1, car) * step(car, 0.9);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.9, 0.55), win); shine += win * 0.5;`,
  // Shark: dark back, white belly, gill slits.
  8: /* glsl */ `
    float lie = sin(vRound * 6.2832);
    diffuseColor.rgb *= mix(1.0, 0.78, smoothstep(0.55, 0.95, lie) * body);
    diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(1.0), 0.9), diffuseColor.rgb, mix(1.0, smoothstep(-0.3, 0.1, lie), body));
    float gill = (1.0 - smoothstep(0.028, 0.05, abs(fract(vAlong * 6.5) - 0.5) / 6.5 * 2.0)) * step(0.42, vAlong) * step(vAlong, 0.9) * step(0.06, lie) * step(lie, 0.8);
    diffuseColor.rgb *= 1.0 - 0.6 * gill;`,
  // Caterpillar: every other ring is pale, with a spot on each.
  9: /* glsl */ `
    float seg = vAlong / uPitch; float odd = mod(floor(seg), 2.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(1.0, 0.98, 0.88), 0.55), odd * body);
    float spot = 1.0 - smoothstep(0.2, 0.25, length(vec2(fract(seg) - 0.5, (vRound - 0.25) * 3.0)));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(0.42, 0.55, odd), spot * body);
    diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.62, 0.9, -sin(vRound * 6.2832)) * body;`,
  // Dragon: chevron scales, gold belly plates, bright spikes.
  10: /* glsl */ `
    float lift = abs(vRound - 0.25);
    float vee = abs(fract(vAlong * 2.27 - lift * 2.6) - 0.5) * 2.0;
    diffuseColor.rgb *= 1.0 - 0.46 * smoothstep(0.66, 0.86, vee) * body;
    float low = smoothstep(0.3, 0.36, lift) * body;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.8, 0.34) * (0.72 + 0.28 * step(0.3, fract(vAlong * 4.0))), low);
    float spine = (1.0 - smoothstep(0.03, 0.075, lift)) * step(0.42, vAlong);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.86, 0.45), spine * 0.85);`,
  // Rocket: the body is its own exhaust, white-hot at the nozzle.
  11: /* glsl */ `
    float way = clamp(vAlong / uLen, 0.0, 1.0);
    float lick = 0.5 + 0.5 * sin(vAlong * 7.0 - uTime * 11.0 + sin(vRound * 12.566) * 1.4);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.95, 0.72), (1.0 - smoothstep(0.02, 0.34, way)) * body);
    shine += (0.5 + 0.4 * lick * uFlow) * body;`,
  12: /* glsl */ `
    float cr = sin(vAlong * 5.0 + sin(vRound * 18.85) * 1.3) * sin(vRound * 25.13 + sin(vAlong * 3.1) * 2.0);
    float crack = 1.0 - smoothstep(0.0, 0.2, abs(cr));
    diffuseColor.rgb = mix(vec3(0.07, 0.035, 0.035), mix(vec3(1.0, 0.36, 0.04), diffuseColor.rgb, 0.45), mix(1.0, crack, body));
    shine += crack * (0.75 + 0.25 * sin(uTime * 2.0 + vAlong)) * body;`,
  13: /* glsl */ `
    vec3 deep = mix(vec3(0.05, 0.03, 0.2), diffuseColor.rgb, 0.3 + 0.28 * sin(vAlong * 1.3 + vRound * 6.2832 + uTime * 0.4));
    diffuseColor.rgb = mix(diffuseColor.rgb, deep, body);
    vec2 cell = vec2(vAlong * 7.0, vRound * 12.0); vec2 id = floor(cell);
    float h1 = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5); float h2 = fract(h1 * 57.3);
    float star = (1.0 - smoothstep(0.05, 0.2, length(fract(cell) - vec2(0.3 + 0.4 * h1, 0.3 + 0.4 * h2)))) * step(0.55, h2);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), star * body); shine += star * (0.6 + 0.4 * sin(uTime * 3.0 + h1 * 40.0)) * body;`,
  14: 'float tg = sin(vAlong * 6.4 + sin(vRound * 12.566 + 1.0) * 1.25); diffuseColor.rgb *= 1.0 - 0.9 * smoothstep(0.42, 0.62, tg) * body; diffuseColor.rgb = mix(vec3(1.0, 0.96, 0.88), diffuseColor.rgb, mix(1.0, smoothstep(-0.8, -0.4, sin(vRound * 6.2832)), body));',
  15: /* glsl */ `
    vec2 fc = vec2(vAlong * 2.6 + vRound * 4.0, vAlong * 2.6 - vRound * 4.0);
    float fv = fract(sin(dot(floor(fc), vec2(41.3, 289.1))) * 4375.8);
    vec2 edge = abs(fract(fc) - 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.66 + 0.4 * fv), vec3(1.0), (0.5 * fv * fv + 0.55 * smoothstep(0.44, 0.5, max(edge.x, edge.y))) * body);
    shine += 0.9 * pow(0.5 + 0.5 * sin(uTime * 2.2 + fv * 60.0), 10.0) * body;`,
};

/**
 * One material for body and head. `aAlong` is the distance back from the head, which drives
 * the travelling wave, the light that runs towards the head, and the patterns. A form brings its
 * own pattern, which shows when the skin is plain.
 */
export function arrowMaterial(skin: Skin, color: string, rich: boolean, own = 0): { mat: MeshStandardMaterial; uniforms: ArrowUniforms } {
  const base = new Color(color);
  const pattern = skin.pattern || own;
  const opts = {
    color: base,
    roughness: skin.roughness,
    metalness: skin.metalness,
    emissive: base.clone(),
    emissiveIntensity: skin.glow,
    envMapIntensity: skin.metalness > 0.5 ? 1.6 : 0.42,
  };
  const mat = rich && skin.clearcoat > 0.2
    ? new MeshPhysicalMaterial({ ...opts, clearcoat: skin.clearcoat, clearcoatRoughness: 0.12 })
    : new MeshStandardMaterial(opts);
  const uniforms: ArrowUniforms = { uTint: { value: new Color('#ffffff') }, uGlow: { value: 0 }, uDim: { value: 0 }, uLen: { value: 1 }, uPitch: { value: 1 }, uFloat: { value: 1 } };

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, uniforms);
    shader.vertexShader = VERT_HEAD + shader.vertexShader.replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
      vAlong = aAlong;
      vRound = aRound;
      ${pattern === 3 ? 'if (aAlong > 0.45) transformed += objectNormal * (abs(sin((aAlong - 0.45) * 7.6)) * 0.085 - 0.06);' : ''}
      transformed += aUp * uWave * uFloat * sin(aAlong * 1.7 + uTime * 2.6) * smoothstep(-0.6, 1.2, aAlong);`,
    );
    shader.fragmentShader = FRAG_HEAD + shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float body = step(0.35, vAlong);
        float shine = 0.0;
        ${PATTERNS[pattern]}
        float grey = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grey) * 0.62, uDim);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float run = fract(vAlong / 9.0 + uTime * 0.22);
        float band = smoothstep(0.0, 0.1, run) * (1.0 - smoothstep(0.1, 0.2, run));
        totalEmissiveRadiance += diffuseColor.rgb * shine;
        totalEmissiveRadiance *= 1.0 - uDim;
        totalEmissiveRadiance += diffuseColor.rgb * band * 0.42 * uFlow * (1.0 - uDim);
        totalEmissiveRadiance = mix(totalEmissiveRadiance, uTint, uGlow);`,
      );
  };
  mat.customProgramCacheKey = () => `arrow-${pattern}-${rich}`;
  return { mat, uniforms };
}
