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
}

const VERT_HEAD = /* glsl */ `
attribute float aAlong;
attribute float aRound;
attribute vec3 aUp;
uniform float uTime;
uniform float uWave;
varying float vAlong;
varying float vRound;
`;

const FRAG_HEAD = /* glsl */ `
uniform float uTime;
uniform float uFlow;
uniform float uGlow;
uniform float uDim;
uniform vec3 uTint;
varying float vAlong;
varying float vRound;
`;

/**
 * One material for body and head. `aAlong` is the distance back from the head, which drives
 * the travelling wave, the light that runs towards the head, and the skin patterns.
 */
export function arrowMaterial(skin: Skin, color: string, rich: boolean): { mat: MeshStandardMaterial; uniforms: ArrowUniforms } {
  const base = new Color(color);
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
  const uniforms: ArrowUniforms = { uTint: { value: new Color('#ffffff') }, uGlow: { value: 0 }, uDim: { value: 0 } };

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, uniforms);
    shader.vertexShader = VERT_HEAD + shader.vertexShader.replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
      vAlong = aAlong;
      vRound = aRound;
      ${skin.pattern === 3 ? 'if (aAlong > 0.45) transformed += objectNormal * (abs(sin((aAlong - 0.45) * 7.6)) * 0.085 - 0.06);' : ''}
      transformed += aUp * uWave * sin(aAlong * 1.7 + uTime * 2.6) * smoothstep(-0.6, 1.2, aAlong);`,
    );
    const pattern = {
      0: '',
      1: 'float st = smoothstep(0.42, 0.5, abs(fract(vAlong * 0.9 + vRound) - 0.5) * 2.0 * 0.92); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.98, 0.94), (1.0 - st) * step(0.35, vAlong));',
      2: 'vec2 q = vec2(vAlong * 3.2, vRound * 6.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 g = fract(q) - 0.5; float dt = length(g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.97, 0.9), (1.0 - smoothstep(0.17, 0.25, dt)) * step(0.35, vAlong)); diffuseColor.rgb *= 1.0 - 0.45 * (1.0 - smoothstep(0.04, 0.09, dt)) * step(0.35, vAlong);',
      3: '',
      4: 'float sg = abs(fract(vAlong * 1.25) - 0.5) * 2.0; diffuseColor.rgb *= mix(1.0, 0.52, smoothstep(0.86, 0.95, sg) * step(0.35, vAlong)); diffuseColor.rgb *= 0.92 + 0.08 * sin(vRound * 62.0);',
      5: 'float ir = 0.5 + 0.5 * sin(vAlong * 1.1 + dot(normalize(vViewPosition), vec3(2.0, 3.0, 0.0)) * 2.5 + uTime * 0.6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02, 0.62, 0.66), ir * 0.62);',
    }[skin.pattern];
    shader.fragmentShader = FRAG_HEAD + shader.fragmentShader
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${pattern}
        float grey = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grey) * 0.62, uDim);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float run = fract(vAlong / 9.0 + uTime * 0.22);
        float band = smoothstep(0.0, 0.1, run) * (1.0 - smoothstep(0.1, 0.2, run));
        totalEmissiveRadiance *= 1.0 - uDim;
        totalEmissiveRadiance += diffuseColor.rgb * band * 0.42 * uFlow * (1.0 - uDim);
        totalEmissiveRadiance = mix(totalEmissiveRadiance, uTint, uGlow);`,
      );
  };
  mat.customProgramCacheKey = () => `arrow-${skin.pattern}-${rich}`;
  return { mat, uniforms };
}
