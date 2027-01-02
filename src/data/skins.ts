export type SkinId = 'enamel' | 'candy' | 'bandhani' | 'bamboo' | 'moti' | 'diya' | 'brass' | 'chrome' | 'peacock'
  | 'tiger' | 'neon' | 'lava' | 'galaxy' | 'heera';

export interface Skin {
  id: SkinId;
  price: number;
  /** Journey level that puts it on sale. */
  from: number;
  roughness: number;
  metalness: number;
  clearcoat: number;
  /** 0 plain, 1 spiral stripe, 2 dots, 3 beads, 4 segments, 5 colour shift, 12 cracks, 13 stars, 14 tiger, 15 facets. 6 to 11 belong to forms. */
  pattern: number;
  glow: number;
  /** When set, replaces the board's arrow colours with metal tones. */
  tones?: [string, string, string, string, string, string];
}

export const SKINS: Skin[] = [
  { id: 'enamel', price: 0, from: 1, roughness: 0.32, metalness: 0, clearcoat: 1, pattern: 0, glow: 0 },
  { id: 'candy', price: 250, from: 5, roughness: 0.28, metalness: 0, clearcoat: 1, pattern: 1, glow: 0 },
  { id: 'bandhani', price: 400, from: 12, roughness: 0.62, metalness: 0, clearcoat: 0.1, pattern: 2, glow: 0 },
  { id: 'bamboo', price: 550, from: 20, roughness: 0.5, metalness: 0, clearcoat: 0.35, pattern: 4, glow: 0 },
  { id: 'moti', price: 700, from: 30, roughness: 0.22, metalness: 0.05, clearcoat: 1, pattern: 3, glow: 0 },
  { id: 'diya', price: 900, from: 40, roughness: 0.4, metalness: 0, clearcoat: 0.4, pattern: 0, glow: 0.62 },
  {
    id: 'brass', price: 1200, from: 50, roughness: 0.24, metalness: 1, clearcoat: 0.3, pattern: 0, glow: 0,
    tones: ['#f2b64a', '#f7d9a0', '#e08a4a', '#ffd76a', '#c98a3a', '#f0a07a'],
  },
  {
    id: 'chrome', price: 1500, from: 65, roughness: 0.1, metalness: 1, clearcoat: 0.6, pattern: 0, glow: 0,
    tones: ['#ffffff', '#ffc7d8', '#c6e6ff', '#ffe3a8', '#c9f5dc', '#dccfff'],
  },
  { id: 'peacock', price: 2000, from: 80, roughness: 0.2, metalness: 0.55, clearcoat: 1, pattern: 5, glow: 0.08 },
  { id: 'tiger', price: 2500, from: 100, roughness: 0.45, metalness: 0, clearcoat: 0.5, pattern: 14, glow: 0 },
  { id: 'neon', price: 3000, from: 120, roughness: 0.35, metalness: 0, clearcoat: 0.6, pattern: 0, glow: 0.95 },
  { id: 'lava', price: 3800, from: 160, roughness: 0.6, metalness: 0, clearcoat: 0.1, pattern: 12, glow: 0 },
  { id: 'galaxy', price: 4800, from: 200, roughness: 0.25, metalness: 0.2, clearcoat: 1, pattern: 13, glow: 0.05 },
  {
    id: 'heera', price: 6000, from: 240, roughness: 0.04, metalness: 0.08, clearcoat: 1, pattern: 15, glow: 0.1,
    tones: ['#5fc8ff', '#f4fbff', '#ff8fd0', '#6ff0b8', '#ffd84f', '#a78bff'],
  },
];

export const skinById = (id: string): Skin => SKINS.find((s) => s.id === id) ?? SKINS[0];
