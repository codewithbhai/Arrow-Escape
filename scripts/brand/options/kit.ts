/** Small 3D kit for drawing icon ideas: puffy arrows, tubes, soft studio light. The view spans -5..5 both ways. */
import {
  ACESFilmicToneMapping, BackSide, BoxGeometry, CanvasTexture, CatmullRomCurve3, Color, CustomBlending, DirectionalLight, ExtrudeGeometry, FloatType, FramebufferTexture, Group, HemisphereLight, Mesh,
  MeshBasicMaterial, LinearToneMapping, MeshPhysicalMaterial, Object3D, OneFactor, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, ShadowMaterial,
  Shape, SphereGeometry, SRGBColorSpace, TubeGeometry, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type BufferGeometry, type Material, type Texture,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export type P = [number, number];
export const SIZE = innerWidth;

export function paint(draw: (g: CanvasRenderingContext2D, s: number) => void, s = 2048): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d')!;
  draw(g, s);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Radial glow from `inner` to `outer`, centred at x,y (0..1), with optional sun rays. */
export function glow(inner: string, outer: string, x = 0.5, y = 0.42, rays = 0, ray = 'rgba(255,255,255,.13)'): Texture {
  return paint((g, s) => {
    const r = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, s * 0.78);
    r.addColorStop(0, inner);
    r.addColorStop(1, outer);
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
    if (!rays) return;
    const f = g.createRadialGradient(x * s, y * s, s * 0.1, x * s, y * s, s * 0.85);
    f.addColorStop(0, ray);
    f.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = f;
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * Math.PI * 2 + 0.1, w = Math.PI / rays / 1.0;
      g.beginPath();
      g.moveTo(x * s, y * s);
      g.lineTo(x * s + Math.cos(a) * s * 2, y * s + Math.sin(a) * s * 2);
      g.lineTo(x * s + Math.cos(a + w) * s * 2, y * s + Math.sin(a + w) * s * 2);
      g.fill();
    }
  });
}

/** A polyline with round corners, as closely spaced points. */
export function bend(pts: P[], r: number): Vector2[] {
  const v = pts.map(([x, y]) => new Vector2(x, y));
  const out: Vector2[] = [];
  const line = (a: Vector2, b: Vector2) => {
    const n = Math.max(2, Math.ceil(a.distanceTo(b) / 0.12));
    for (let i = 0; i <= n; i++) {
      const p = a.clone().lerp(b, i / n);
      if (!out.length || out[out.length - 1].distanceTo(p) > 1e-3) out.push(p);
    }
  };
  let from = v[0];
  for (let i = 1; i < v.length - 1; i++) {
    const a = v[i - 1].clone().sub(v[i]).normalize(), b = v[i + 1].clone().sub(v[i]).normalize();
    const half = Math.acos(Math.max(-1, Math.min(1, a.dot(b)))) / 2;
    const d = r / Math.tan(half);
    const s = v[i].clone().addScaledVector(a, d), e = v[i].clone().addScaledVector(b, d);
    const o = v[i].clone().addScaledVector(a.clone().add(b).normalize(), r / Math.sin(half));
    line(from, s);
    let a0 = Math.atan2(s.y - o.y, s.x - o.x), a1 = Math.atan2(e.y - o.y, e.x - o.x);
    if (a1 - a0 > Math.PI) a1 -= Math.PI * 2;
    if (a0 - a1 > Math.PI) a0 -= Math.PI * 2;
    for (let k = 1; k < 20; k++) { const t = a0 + ((a1 - a0) * k) / 20; out.push(new Vector2(o.x + Math.cos(t) * r, o.y + Math.sin(t) * r)); }
    from = e;
  }
  line(from, v[v.length - 1]);
  return out;
}

export interface Look { color: string; rough?: number; metal?: number; coat?: number; glow?: number; env?: number }
export const paintOf = (l: Look): MeshPhysicalMaterial => new MeshPhysicalMaterial({
  color: l.color, roughness: l.rough ?? 0.34, metalness: l.metal ?? 0, clearcoat: l.coat ?? 1, clearcoatRoughness: 0.08,
  emissive: l.color, emissiveIntensity: l.glow ?? 0.06, envMapIntensity: l.env ?? 0.9,
});

export function solid(geo: BufferGeometry, m: Material): Mesh {
  const mesh = new Mesh(geo, m);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
/** Extrude a thin core and swell it, so the outline comes out pillowy. */
export function puff(shape: Shape, swell: number, depth: number, m: Material, curve = 24): Mesh {
  const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: swell, bevelThickness: swell * 0.92, bevelSegments: 14, curveSegments: curve });
  g.translate(0, 0, -depth / 2);
  return solid(toCreasedNormals(g, 0.9), m);
}
export function roundedPoly(c: P[], r: number): Shape {
  const s = new Shape();
  c.forEach(([x, y], i) => {
    const [px, py] = c[(i + c.length - 1) % c.length], [nx, ny] = c[(i + 1) % c.length];
    const a = Math.hypot(px - x, py - y), b = Math.hypot(nx - x, ny - y);
    const sx = x + ((px - x) / a) * r, sy = y + ((py - y) / a) * r;
    if (i) s.lineTo(sx, sy); else s.moveTo(sx, sy);
    s.quadraticCurveTo(x, y, x + ((nx - x) / b) * r, y + ((ny - y) / b) * r);
  });
  s.closePath();
  return s;
}

/** One-piece arrow along a path. `w` is half the body's width, `head` is [length, half width]. */
export function arrow(path: Vector2[], w: number, head: P, look: Look | Material, depth = 0.5, swell = 0.72): Mesh {
  const b = w * swell, c = w - b;
  const n = path.length, L: P[] = [], R: P[] = [];
  const dir = path[n - 1].clone().sub(path[n - 2]).normalize();
  path.forEach((p, i) => {
    const t = (i === n - 1 ? dir : path[i + 1].clone().sub(path[Math.max(0, i - 1)])).clone().normalize();
    L.push([p.x - t.y * c, p.y + t.x * c]);
    R.push([p.x + t.y * c, p.y - t.x * c]);
  });
  const e = path[n - 1], at = (f: number, s: number): P => [e.x + dir.x * f - dir.y * s, e.y + dir.y * f + dir.x * s];
  const [hl, hw] = head, r = Math.min(0.34, hw * 0.16);
  const s = new Shape();
  s.moveTo(...L[0]);
  for (const p of L.slice(1)) s.lineTo(...p);
  const corner = (p: P, q: P, k: P) => { // rounded corner at q between p and k
    const a = Math.hypot(p[0] - q[0], p[1] - q[1]), z = Math.hypot(k[0] - q[0], k[1] - q[1]);
    s.lineTo(q[0] + ((p[0] - q[0]) / a) * r, q[1] + ((p[1] - q[1]) / a) * r);
    s.quadraticCurveTo(q[0], q[1], q[0] + ((k[0] - q[0]) / z) * r, q[1] + ((k[1] - q[1]) / z) * r);
  };
  const wing = hw - b * 1.2, back = b * 0.95, tip = hl - b * 1.35;
  const j1 = at(back, c), l = at(back, wing), t = at(tip, 0), q = at(back, -wing), j2 = at(back, -c);
  s.lineTo(...j1);
  corner(j1, l, t);
  corner(l, t, q);
  corner(t, q, j2);
  s.lineTo(...j2);
  for (const p of R.slice().reverse()) s.lineTo(...p);
  const t0 = path[1].clone().sub(path[0]).normalize();
  for (let i = 1; i < 26; i++) { const a = Math.PI * (i / 26); s.lineTo(path[0].x + (t0.y * Math.cos(a) - t0.x * Math.sin(a)) * c, path[0].y + (-t0.x * Math.cos(a) - t0.y * Math.sin(a)) * c); }
  s.closePath();
  return puff(s, b, depth, look instanceof Object && 'isMaterial' in look ? look : paintOf(look as Look), 22);
}

export function tube(points: Vector3[], r: number, m: Material, steps = 260): Group {
  const g = new Group();
  const c = new CatmullRomCurve3(points, false, 'centripetal');
  g.add(solid(new TubeGeometry(c, steps, r, 36), m));
  for (const p of [points[0], points[points.length - 1]]) { const s = solid(new SphereGeometry(r, 36, 24), m); s.position.copy(p); g.add(s); }
  return g;
}
export const ball = (r: number, m: Material, x = 0, y = 0, z = 0): Mesh => { const s = solid(new SphereGeometry(r, 56, 40), m); s.position.set(x, y, z); return s; };

export class Studio {
  scene = new Scene();
  root = new Group();
  cam: PerspectiveCamera;
  gl: WebGLRenderer;
  sun: DirectionalLight;
  private sky: DirectionalLight;
  constructor(back: Texture, o: { fov?: number; exposure?: number; sun?: number; sky?: number; film?: boolean; from?: [number, number, number]; env?: number } = {}) {
    this.gl = new WebGLRenderer({ canvas: document.querySelector<HTMLCanvasElement>('#c')!, antialias: false, preserveDrawingBuffer: true });
    this.gl.setPixelRatio(devicePixelRatio);
    this.gl.setSize(SIZE, SIZE, false);
    this.gl.toneMapping = o.film ? ACESFilmicToneMapping : LinearToneMapping;
    this.gl.toneMappingExposure = o.exposure ?? 0.94;
    this.gl.shadowMap.enabled = true;
    this.gl.shadowMap.type = PCFShadowMap;
    const fov = o.fov ?? 24;
    this.cam = new PerspectiveCamera(fov, 1, 1, 100);
    this.cam.position.z = 5 / Math.tan((fov * Math.PI) / 360);
    this.scene.background = back;
    this.scene.environment = this.softboxes();
    this.scene.environmentIntensity = o.env ?? 0.42;
    this.scene.add(new HemisphereLight('#ffffff', '#b9a7c9', 0.15), this.root);
    this.sun = new DirectionalLight('#fff6e6', (o.sun ?? 2.4) * 0.78);
    this.sun.position.set(...(o.from ?? [-5, 9, 12]));
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 });
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun);
    this.sky = new DirectionalLight('#eef2ff', (o.sky ?? 1) * 1.55);
    this.sky.castShadow = true;
    this.sky.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sky.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 50 });
    this.sky.shadow.normalBias = 0.06;
    this.scene.add(this.sky);
  }
  /** Big white panels to reflect, which is what makes glossy things look glossy. */
  private softboxes(): Texture {
    const s = new Scene();
    s.add(new Mesh(new BoxGeometry(40, 40, 40), new MeshBasicMaterial({ color: '#8f93a6', side: BackSide })));
    const panel = (w: number, h: number, p: [number, number, number], k: number) => {
      const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(k, k, k) }));
      m.position.set(...p);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
    panel(16, 9, [-8, 15, 9], 7);
    panel(5, 18, [17, 3, 6], 3.2);
    panel(22, 5, [0, -16, 8], 1.1);
    panel(6, 6, [-16, -4, 8], 1.6);
    return new PMREMGenerator(this.gl).fromScene(s, 0.02).texture;
  }
  /** Something behind the object that only catches its shadow. */
  ground(z: number, color: string, opacity: number): void {
    const m = new Mesh(new PlaneGeometry(60, 60), new ShadowMaterial({ color, opacity }));
    m.position.z = z;
    m.receiveShadow = true;
    this.scene.add(m);
  }
  add(...o: Object3D[]): void { this.root.add(...o); }
  /** Average many frames with the lights moved a little each time: real soft shadows and contact shading. */
  shoot(frames = 64): void {
    const gl = this.gl, n = gl.domElement.width, home = this.sun.position.clone();
    const halton = (i: number, b: number) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
    const shot = new FramebufferTexture(n, n), sum = new WebGLRenderTarget(n, n, { type: FloatType, depthBuffer: false });
    const quad = (fragmentShader: string, uniforms: Record<string, { value: unknown }>, add: boolean) => new FullScreenQuad(new ShaderMaterial({
      uniforms, fragmentShader, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', depthTest: false, depthWrite: false,
      toneMapped: false, ...(add ? { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor } : {}),
    }));
    const plus = quad('varying vec2 v; uniform sampler2D t; uniform float k; void main(){ gl_FragColor = vec4(texture2D(t, v).rgb * k, 1.); }', { t: { value: shot }, k: { value: 1 / frames } }, true);
    const show = quad('varying vec2 v; uniform sampler2D t; void main(){ float r = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5; gl_FragColor = vec4(texture2D(t, v).rgb + r / 255., 1.); }', { t: { value: sum.texture } }, false);
    gl.setRenderTarget(sum); gl.setClearColor('#000000', 1); gl.clear(); gl.setRenderTarget(null);
    for (let i = 1; i <= frames; i++) {
      const a = halton(i, 2) * Math.PI * 2, r = Math.sqrt(halton(i, 3)) * 2.1;
      this.sun.position.set(home.x + Math.cos(a) * r, home.y + Math.sin(a) * r, home.z);
      const q = halton(i, 5) * Math.PI * 2, k = Math.sqrt(halton(i, 7)) * 0.97;
      this.sky.position.set(Math.cos(q) * k, Math.sin(q) * k + 0.15, Math.sqrt(1 - k * k) + 0.1).multiplyScalar(20);
      this.cam.setViewOffset(SIZE, SIZE, halton(i, 11) - 0.5, halton(i, 13) - 0.5, SIZE, SIZE);
      gl.autoClear = true;
      gl.render(this.scene, this.cam);
      gl.copyFramebufferToTexture(shot);
      gl.autoClear = false;
      gl.setRenderTarget(sum); plus.render(gl); gl.setRenderTarget(null);
    }
    show.render(gl);
  }
}
