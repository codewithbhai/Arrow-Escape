import {
  BackSide, BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Euler, Float32BufferAttribute, Group,
  IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, PMREMGenerator,
  Quaternion, Scene, SphereGeometry, SRGBColorSpace, Vector3, type Texture, type WebGLRenderer,
} from 'three';
import type { Ambient, Theme } from '../data/themes';

/** Colours a studio-like environment from the sky so arrows reflect the world they are in. */
export function skyReflections(renderer: WebGLRenderer, theme: Theme): Texture {
  const scene = new Scene();
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 128;
  const c = canvas.getContext('2d')!;
  const g = c.createLinearGradient(0, 0, 0, 128);
  const night = theme.night;
  g.addColorStop(0, theme.sky[0]);
  g.addColorStop(0.45, night ? theme.sky[1] : '#ffffff');
  g.addColorStop(0.6, theme.sky[2]);
  g.addColorStop(1, theme.sky[1]);
  c.fillStyle = g;
  c.fillRect(0, 0, 4, 128);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  const dome = new Mesh(new SphereGeometry(20, 32, 24), new MeshBasicMaterial({ map: tex, side: BackSide }));
  scene.add(dome);
  // Two soft boxes give the enamel its long, clean highlights.
  const light = new MeshBasicMaterial({ color: new Color(theme.light).multiplyScalar(night ? 5 : 7) });
  const key = new Mesh(new PlaneGeometry(9, 5), light);
  key.position.set(-7, 9, 9);
  key.lookAt(0, 0, 0);
  const rim = new Mesh(new PlaneGeometry(12, 1.6), light);
  rim.position.set(9, -3, 8);
  rim.lookAt(0, 0, 0);
  scene.add(key, rim);
  const pmrem = new PMREMGenerator(renderer);
  const out = pmrem.fromScene(scene, 0.03).texture;
  pmrem.dispose();
  tex.dispose();
  dome.geometry.dispose();
  return out;
}

interface Mote {
  p: Vector3;
  r: Euler;
  speed: number;
  phase: number;
  size: number;
}

function kiteGeometry(): BufferGeometry {
  // Diamond sail in two tones with a fluttering tail.
  const v = [
    0, 0.6, 0, -0.45, 0.05, 0.04, 0, 0.05, 0.1, 0, 0.6, 0, 0, 0.05, 0.1, 0.45, 0.05, 0.04,
    -0.45, 0.05, 0.04, 0, -0.62, 0, 0, 0.05, 0.1, 0, 0.05, 0.1, 0, -0.62, 0, 0.45, 0.05, 0.04,
    0, -0.6, 0, -0.14, -0.86, 0, 0.14, -0.86, 0, 0, -0.86, 0, 0.03, -1.7, 0.1, -0.03, -1.7, 0.1,
  ];
  const shade = [1, 1, 1, 0.78, 0.78, 0.78, 0.78, 0.78, 0.78, 1, 1, 1, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6];
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.setAttribute('color', new Float32BufferAttribute(shade.flatMap((s) => [s, s, s]), 3));
  g.computeVertexNormals();
  return g;
}

const AMBIENT: Record<Ambient, { count: number; geo: () => BufferGeometry; colors: (t: Theme) => string[]; opacity: number }> = {
  petals: { count: 26, geo: () => new CircleGeometry(0.16, 9).scale(1, 0.62, 1), colors: () => ['#ff7a1a', '#ff5a1f', '#fff0b8'], opacity: 1 },
  kites: { count: 9, geo: kiteGeometry, colors: (t) => t.arrows.slice(), opacity: 1 },
  sand: { count: 34, geo: () => new CircleGeometry(0.06, 8), colors: () => ['#fff3d6', '#ffd98a'], opacity: 0.9 },
  snow: { count: 60, geo: () => new IcosahedronGeometry(0.07, 1), colors: () => ['#ffffff'], opacity: 0.95 },
  rain: { count: 70, geo: () => new BoxGeometry(0.018, 0.75, 0.018), colors: () => ['#cfeee2'], opacity: 0.45 },
  lanterns: { count: 16, geo: () => new CylinderGeometry(0.2, 0.14, 0.4, 10), colors: () => ['#ffb648', '#ff8a30', '#ffd27a'], opacity: 1 },
  leaves: { count: 24, geo: () => new CircleGeometry(0.2, 7).scale(1, 0.46, 1), colors: () => ['#2f8f3e', '#9ccf3a', '#ffd84a'], opacity: 1 },
  bubbles: { count: 30, geo: () => new IcosahedronGeometry(0.15, 2), colors: () => ['#d8fbff', '#9be9f5'], opacity: 0.42 },
  blossom: { count: 34, geo: () => new CircleGeometry(0.17, 9).scale(1, 0.7, 1), colors: () => ['#ff8fc0', '#ffd3e6', '#ffffff'], opacity: 1 },
  embers: { count: 46, geo: () => new IcosahedronGeometry(0.055, 0), colors: () => ['#ffb13b', '#ff5a1f', '#ffe08a'], opacity: 1 },
  stars: { count: 90, geo: () => new IcosahedronGeometry(0.05, 0), colors: () => ['#ffffff', '#cfe6ff', '#ffe9b8'], opacity: 1 },
};

/** Clay clouds and drifting weather behind the board. */
export class Sky {
  readonly group = new Group();
  private readonly clouds: InstancedMesh;
  private readonly puffs: { cluster: number; off: Vector3; r: number }[] = [];
  private readonly clusters: { p: Vector3; v: number; s: number }[] = [];
  private motes: Mote[] = [];
  private weather: InstancedMesh | null = null;
  private kind: Ambient = 'petals';
  still = false;

  constructor() {
    const rand = mulberry(11);
    const spots: [number, number, number, number][] = [
      [-6.4, 8.2, -9, 1.15], [6.2, 5.6, -13, 1.35], [-7.2, -1.4, -12, 1.1], [7.4, -3.2, -9, 1.2], [-4.6, -9.4, -8, 1.5], [5, -11, -11, 1.7], [0.6, 12, -15, 1.2],
    ];
    spots.forEach(([x, y, z, s], i) => {
      this.clusters.push({ p: new Vector3(x, y, z), v: 0.1 + rand() * 0.12, s });
      const n = 6 + Math.floor(rand() * 3);
      for (let k = 0; k < n; k++) {
        const t = k / (n - 1) - 0.5;
        const r = 0.62 + (0.5 - Math.abs(t)) * 0.95 + rand() * 0.22;
        this.puffs.push({ cluster: i, off: new Vector3(t * 4.4, (r - 0.6) * 0.42 + rand() * 0.12, (rand() - 0.5) * 0.9), r });
      }
    });
    this.clouds = new InstancedMesh(new IcosahedronGeometry(1, 4), new MeshLambertMaterial({ color: '#ffffff' }), this.puffs.length);
    this.clouds.frustumCulled = false;
    this.group.add(this.clouds);
  }

  setTheme(theme: Theme): void {
    const mat = this.clouds.material as MeshLambertMaterial;
    mat.color.set(theme.cloud);
    mat.emissive.set(theme.cloud).multiplyScalar(theme.night && theme.id !== 'monsoon' ? 0.25 : 0.55);
    if (this.weather) {
      this.group.remove(this.weather);
      this.weather.geometry.dispose();
      (this.weather.material as MeshBasicMaterial).dispose();
      this.weather.dispose();
    }
    const spec = AMBIENT[theme.ambient];
    this.kind = theme.ambient;
    const rand = mulberry(theme.id.length * 97 + 5);
    this.weather = new InstancedMesh(
      spec.geo(),
      new MeshBasicMaterial({ side: DoubleSide, transparent: spec.opacity < 1, opacity: spec.opacity, vertexColors: theme.ambient === 'kites', toneMapped: false }),
      spec.count,
    );
    this.weather.frustumCulled = false;
    const colors = spec.colors(theme);
    this.motes = [];
    for (let i = 0; i < spec.count; i++) {
      const p = new Vector3((rand() - 0.5) * 18, (rand() - 0.5) * 28, -3 - rand() * 11);
      if (this.kind === 'kites') p.set((i % 2 ? 1 : -1) * (3.2 + rand() * 3.4), -10 + i * 2.6, -6 - rand() * 6);
      this.motes.push({ p, r: new Euler(rand() * 6, rand() * 6, rand() * 6), speed: 0.6 + rand() * 0.8, phase: rand() * 6.3, size: 0.75 + rand() * 0.7 });
      this.weather.setColorAt(i, new Color(colors[i % colors.length]));
    }
    this.group.add(this.weather);
    this.update(0, 0);
  }

  update(dt: number, time: number): void {
    if (this.still && dt > 0) return;
    const m = new Matrix4(), q = new Quaternion(), s = new Vector3(), p = new Vector3(), e = new Euler();
    for (const c of this.clusters) {
      c.p.x += c.v * dt;
      if (c.p.x > 12) c.p.x = -12;
    }
    this.puffs.forEach((puff, i) => {
      const c = this.clusters[puff.cluster];
      p.copy(puff.off).multiplyScalar(c.s).add(c.p);
      m.compose(p, q.identity(), s.set(puff.r * c.s, puff.r * c.s * 0.82, puff.r * c.s));
      this.clouds.setMatrixAt(i, m);
    });
    this.clouds.instanceMatrix.needsUpdate = true;

    if (!this.weather) return;
    this.motes.forEach((o, i) => {
      e.copy(o.r);
      s.setScalar(o.size);
      p.copy(o.p);
      switch (this.kind) {
        case 'petals':
        case 'leaves':
        case 'blossom':
          o.p.y -= o.speed * 0.9 * dt;
          p.x += Math.sin(time * 0.9 + o.phase) * 0.7;
          e.set(o.r.x + time * o.speed, o.r.y + time * 0.7, o.r.z);
          break;
        case 'kites':
          p.x += Math.sin(time * 0.5 + o.phase) * 0.8;
          p.y += Math.sin(time * 0.8 + o.phase * 2) * 0.5;
          e.set(-0.3, Math.sin(time * 0.6 + o.phase) * 0.5, Math.sin(time * 0.9 + o.phase) * 0.28 + (o.p.x > 0 ? 0.35 : -0.35));
          break;
        case 'sand':
          o.p.y += o.speed * 0.35 * dt;
          p.x += Math.sin(time * 0.5 + o.phase) * 0.9;
          e.set(0, 0, 0);
          s.multiplyScalar(0.5 + 0.7 * Math.abs(Math.sin(time * 1.1 + o.phase)));
          break;
        case 'snow':
          o.p.y -= o.speed * 0.8 * dt;
          p.x += Math.sin(time * 0.6 + o.phase) * 0.6;
          break;
        case 'rain':
          o.p.y -= (9 + o.speed * 5) * dt;
          o.p.x -= 1.6 * dt;
          e.set(0, 0, -0.14);
          break;
        case 'bubbles':
          o.p.y += o.speed * 0.9 * dt;
          p.x += Math.sin(time * 1.3 + o.phase) * 0.3;
          e.set(0, 0, 0);
          break;
        case 'embers':
          o.p.y += o.speed * 1.5 * dt;
          p.x += Math.sin(time * 1.1 + o.phase) * 0.8;
          s.multiplyScalar(0.6 + 0.6 * Math.abs(Math.sin(time * 5 + o.phase * 3)));
          break;
        case 'stars':
          o.p.y += o.speed * 0.05 * dt;
          s.multiplyScalar(0.5 + 0.8 * Math.abs(Math.sin(time * 0.9 + o.phase * 2)));
          break;
        case 'lanterns':
          o.p.y += o.speed * 0.42 * dt;
          p.x += Math.sin(time * 0.4 + o.phase) * 0.5;
          e.set(0.25, 0, Math.sin(time * 0.7 + o.phase) * 0.12);
          s.multiplyScalar(0.96 + 0.06 * Math.sin(time * 7 + o.phase * 5));
          break;
      }
      if (o.p.y < -14) o.p.y += 28;
      if (o.p.y > 14) o.p.y -= 28;
      if (o.p.x < -10) o.p.x += 20;
      m.compose(p, q.setFromEuler(e), s);
      this.weather!.setMatrixAt(i, m);
    });
    this.weather.instanceMatrix.needsUpdate = true;
  }
}

function mulberry(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
