export type SkinId = 'enamel' | 'candy' | 'bandhani' | 'bamboo' | 'moti' | 'diya' | 'brass' | 'chrome' | 'peacock';

export interface Skin {
  id: SkinId;
  price: number;
  roughness: number;
  metalness: number;
  clearcoat: number;
  /** 0 plain, 1 spiral stripe, 2 dots, 3 beads, 4 segments, 5 colour shift. */
  pattern: 0 | 1 | 2 | 3 | 4 | 5;
  glow: number;
  /** When set, replaces the board's arrow colours with metal tones. */
  tones?: [string, string, string, string, string, string];
}

export const SKINS: Skin[] = [
  { id: 'enamel', price: 0, roughness: 0.32, metalness: 0, clearcoat: 1, pattern: 0, glow: 0 },
  { id: 'candy', price: 250, roughness: 0.28, metalness: 0, clearcoat: 1, pattern: 1, glow: 0 },
  { id: 'bandhani', price: 400, roughness: 0.62, metalness: 0, clearcoat: 0.1, pattern: 2, glow: 0 },
  { id: 'bamboo', price: 550, roughness: 0.5, metalness: 0, clearcoat: 0.35, pattern: 4, glow: 0 },
  { id: 'moti', price: 700, roughness: 0.22, metalness: 0.05, clearcoat: 1, pattern: 3, glow: 0 },
  { id: 'diya', price: 900, roughness: 0.4, metalness: 0, clearcoat: 0.4, pattern: 0, glow: 0.62 },
  {
    id: 'brass', price: 1200, roughness: 0.24, metalness: 1, clearcoat: 0.3, pattern: 0, glow: 0,
    tones: ['#f2b64a', '#f7d9a0', '#e08a4a', '#ffd76a', '#c98a3a', '#f0a07a'],
  },
  {
    id: 'chrome', price: 1500, roughness: 0.1, metalness: 1, clearcoat: 0.6, pattern: 0, glow: 0,
    tones: ['#ffffff', '#ffc7d8', '#c6e6ff', '#ffe3a8', '#c9f5dc', '#dccfff'],
  },
  { id: 'peacock', price: 2000, roughness: 0.2, metalness: 0.55, clearcoat: 1, pattern: 5, glow: 0.08 },
];

export const skinById = (id: string): Skin => SKINS.find((s) => s.id === id) ?? SKINS[0];
