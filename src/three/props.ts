import {
  BoxGeometry, CanvasTexture, CapsuleGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Sprite, SpriteMaterial,
  SRGBColorSpace, TorusGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { TurnTile } from '../core/topology';
import type { Theme } from '../data/themes';

export const PAIR_COLORS = ['#ffd24a', '#e6f0fb', '#ff9fc0'];

const geo = {
  lockBody: new RoundedBoxGeometry(0.56, 0.46, 0.24, 4, 0.08),
  shackle: new TorusGeometry(0.17, 0.05, 10, 20, Math.PI),
  leg: new CylinderGeometry(0.05, 0.05, 0.12, 10),
  hole: new CylinderGeometry(0.055, 0.055, 0.04, 14),
  ring: new TorusGeometry(0.15, 0.055, 10, 22),
  shaft: new CapsuleGeometry(0.05, 0.36, 4, 10),
  tooth: new BoxGeometry(0.07, 0.13, 0.09),
  tile: new RoundedBoxGeometry(0.86, 0.86, 0.12, 4, 0.06),
  bar: new CapsuleGeometry(0.075, 0.86, 6, 14),
};

const metal = (color: string) => new MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.75, envMapIntensity: 1.3 });

function mesh(g: ConstructorParameters<typeof Mesh>[0], m: MeshStandardMaterial, x = 0, y = 0, z = 0): Mesh {
  const out = new Mesh(g, m);
  out.position.set(x, y, z);
  out.castShadow = true;
  return out;
}

export function padlock(pair: number): Group {
  const m = metal(PAIR_COLORS[pair % 3]);
  const dark = new MeshStandardMaterial({ color: '#2a1a12', roughness: 0.6 });
  const g = new Group();
  const hole = mesh(geo.hole, dark, 0, -0.06, 0.12);
  hole.rotation.x = Math.PI / 2;
  const slot = mesh(geo.tooth, dark, 0, -0.13, 0.1);
  slot.scale.set(0.6, 0.8, 0.6);
  g.add(mesh(geo.lockBody, m, 0, -0.08, 0), mesh(geo.shackle, m, 0, 0.22, 0), mesh(geo.leg, m, 0.17, 0.17, 0), mesh(geo.leg, m, -0.17, 0.17, 0), hole, slot);
  g.scale.setScalar(1.22);
  return g;
}

export function keyProp(pair: number): Group {
  const m = metal(PAIR_COLORS[pair % 3]);
  const g = new Group();
  const shaft = mesh(geo.shaft, m, 0.12, 0, 0);
  shaft.rotation.z = Math.PI / 2;
  g.add(mesh(geo.ring, m, -0.22, 0, 0), shaft, mesh(geo.tooth, m, 0.22, -0.08, 0), mesh(geo.tooth, m, 0.33, -0.08, 0));
  g.rotation.z = 0.5;
  g.scale.setScalar(1.25);
  return g;
}

export function turnTile(kind: TurnTile, theme: Theme): Group {
  const g = new Group();
  const tile = mesh(geo.tile, new MeshStandardMaterial({ color: theme.under, roughness: 0.4, envMapIntensity: 0.8 }), 0, 0, 0);
  tile.receiveShadow = true;
  const bar = mesh(geo.bar, new MeshStandardMaterial({ color: theme.slab, roughness: 0.35, envMapIntensity: 0.5 }), 0, 0, 0.13);
  bar.rotation.z = kind === 0 ? -Math.PI / 4 : Math.PI / 4;
  g.add(tile, bar);
  return g;
}

/** A round counter that always faces the player. */
export class CountBadge {
  readonly sprite: Sprite;
  private readonly canvas = document.createElement('canvas');
  private readonly tex: CanvasTexture;
  private shown = -1;
  constructor() {
    this.canvas.width = this.canvas.height = 96;
    this.tex = new CanvasTexture(this.canvas);
    this.tex.colorSpace = SRGBColorSpace;
    this.sprite = new Sprite(new SpriteMaterial({ map: this.tex, transparent: true, toneMapped: false }));
    this.sprite.scale.setScalar(0.72);
  }
  set(n: number): void {
    if (n === this.shown) return;
    this.shown = n;
    const c = this.canvas.getContext('2d')!;
    c.clearRect(0, 0, 96, 96);
    c.fillStyle = '#ffffff';
    c.beginPath();
    c.arc(48, 48, 44, 0, 7);
    c.fill();
    c.fillStyle = '#1b6aa8';
    c.beginPath();
    c.arc(48, 48, 37, 0, 7);
    c.fill();
    c.fillStyle = '#ffffff';
    c.font = '800 52px "Anek Latin Variable", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(n), 48, 52);
    this.tex.needsUpdate = true;
  }
  place(p: Vector3): void {
    this.sprite.position.copy(p);
  }
  dispose(): void {
    this.tex.dispose();
    this.sprite.material.dispose();
  }
}
