export type Ambient =
  | 'petals' | 'kites' | 'sand' | 'snow' | 'rain' | 'lanterns' | 'leaves' | 'bubbles' | 'blossom' | 'embers' | 'stars';
export type ThemeId =
  | 'mango' | 'jungle' | 'patang' | 'haveli' | 'himalaya' | 'monsoon' | 'valley' | 'ocean' | 'volcano' | 'ladakh' | 'diwali' | 'space' | 'danger';

export interface Theme {
  id: ThemeId;
  /** Sky from top to bottom. */
  sky: [string, string, string];
  sun: string;
  cloud: string;
  /** Board top, the contrasting layer beneath it, the inlaid line and the cell dimples. */
  slab: string;
  under: string;
  inlay: string;
  dot: string;
  arrows: [string, string, string, string, string, string];
  /** Text on the sky. */
  ink: string;
  cta: string;
  ctaInk: string;
  panel: string;
  panelInk: string;
  /** Quiet fills inside panels. */
  panelSoft: string;
  ambient: Ambient;
  light: string;
  /** Semitone offsets used for the escape notes and the background music. */
  scale: number[];
  root: number;
  /** Dark sky: text on it is light, and so are the status bar icons. */
  night?: boolean;
  /** Light board top, so guide lines and locked levels need dark ink. */
  pale?: boolean;
  /** How much arrows shine by themselves. */
  glow?: number;
}

/** One theme per world, in the order the journey visits them. */
export const THEMES: Theme[] = [
  {
    id: 'mango',
    sky: ['#ff9d1e', '#ffc247', '#ffe9ad'], sun: '#fff2c4', cloud: '#fff4d9',
    slab: '#0f4f55', under: '#e8336d', inlay: '#f7c548', dot: '#2f777c',
    arrows: ['#ff4d85', '#fff1d0', '#ffb31f', '#8be065', '#4fd4e4', '#ff7436'],
    ink: '#0a3a3f', cta: '#d81f5c', ctaInk: '#ffffff',
    panel: '#ffffff', panelInk: '#0a3a3f', panelSoft: '#fff0cc',
    ambient: 'petals', light: '#fff3dc', scale: [0, 2, 4, 7, 9], root: 60,
  },
  {
    id: 'jungle',
    sky: ['#1d7a46', '#63b455', '#e6f2a2'], sun: '#fbffd6', cloud: '#d9efb0',
    slab: '#2b1a0e', under: '#f2b632', inlay: '#b5e35a', dot: '#5a3f28',
    arrows: ['#ffd23f', '#ff6a4d', '#f6ffe8', '#7ee06a', '#4fd8d2', '#ff93cf'],
    ink: '#0b2a16', cta: '#c9401a', ctaInk: '#ffffff',
    panel: '#ffffff', panelInk: '#1c2f14', panelSoft: '#e6f3cf',
    ambient: 'leaves', light: '#fbffe6', scale: [0, 1, 4, 5, 7], root: 58,
  },
  {
    id: 'patang',
    sky: ['#1f9fc8', '#6ccbdd', '#e4f7ec'], sun: '#ffffff', cloud: '#ffffff',
    slab: '#fff4dc', under: '#f2a33a', inlay: '#e8505b', dot: '#dcc79c',
    arrows: ['#d7263d', '#1d4f99', '#0e8a5f', '#e34f95', '#e68a00', '#5b3a8e'],
    ink: '#06303f', cta: '#d7263d', ctaInk: '#ffffff',
    panel: '#ffffff', panelInk: '#06303f', panelSoft: '#dff3f5',
    ambient: 'kites', light: '#ffffff', scale: [0, 2, 5, 7, 9], root: 62, pale: true,
  },
  {
    id: 'haveli',
    sky: ['#ea6b7d', '#f8aa9c', '#ffe4cd'], sun: '#fff0dd', cloud: '#ffe9dd',
    slab: '#5a1431', under: '#e7a13c', inlay: '#f0c36b', dot: '#8a3757',
    arrows: ['#ffd166', '#fff1e2', '#7be0c3', '#ff8fa8', '#ff9850', '#9ad0ff'],
    ink: '#430b22', cta: '#5a1431', ctaInk: '#ffe4cd',
    panel: '#ffffff', panelInk: '#430b22', panelSoft: '#ffe6de',
    ambient: 'sand', light: '#ffeedd', scale: [0, 1, 5, 7, 8], root: 59,
  },
  {
    id: 'himalaya',
    sky: ['#7fb2df', '#bcd9f1', '#f6fbff'], sun: '#ffffff', cloud: '#ffffff',
    slab: '#17375e', under: '#e2493f', inlay: '#9fc6e8', dot: '#38628f',
    arrows: ['#ffffff', '#ffc94d', '#ff7b7b', '#7fe3d8', '#c3b1ff', '#8ce08a'],
    ink: '#12304f', cta: '#cf3a30', ctaInk: '#ffffff',
    panel: '#ffffff', panelInk: '#12304f', panelSoft: '#e3eefa',
    ambient: 'snow', light: '#ffffff', scale: [0, 2, 3, 7, 9], root: 64,
  },
  {
    id: 'monsoon',
    sky: ['#0f3a3f', '#25625f', '#4f8f7f'], sun: '#a7d8b4', cloud: '#7fb3a3',
    slab: '#0a2725', under: '#c6e05a', inlay: '#c6e05a', dot: '#1f5750',
    arrows: ['#d9f25b', '#ffffff', '#ff8a7a', '#7fe0f0', '#ffcf5c', '#f59ad0'],
    ink: '#f2ffe6', cta: '#d9f25b', ctaInk: '#0a2725',
    panel: '#f7fff0', panelInk: '#0a2f2c', panelSoft: '#dcefd4',
    ambient: 'rain', light: '#eafff2', scale: [0, 3, 5, 7, 10], root: 57, night: true,
  },
  {
    id: 'valley',
    sky: ['#9a86f0', '#dcb6f7', '#fff0f6'], sun: '#fff7d9', cloud: '#ffffff',
    slab: '#fff6fb', under: '#ff7fb5', inlay: '#8f6bea', dot: '#e0c9e6',
    arrows: ['#d6336c', '#5b3fd1', '#0f8f6b', '#e8590c', '#1877c9', '#a3309f'],
    ink: '#2d1a5c', cta: '#7b3ff2', ctaInk: '#ffffff',
    panel: '#ffffff', panelInk: '#2d1a5c', panelSoft: '#f0e4ff',
    ambient: 'blossom', light: '#ffffff', scale: [0, 2, 4, 5, 9], root: 65, pale: true,
  },
  {
    id: 'ocean',
    sky: ['#052a52', '#0b5f8a', '#1a8898'], sun: '#27a5b0', cloud: '#3f8fa8',
    slab: '#06203b', under: '#ff7d5c', inlay: '#7df0dc', dot: '#1d4a70',
    arrows: ['#ff8a5c', '#ffffff', '#ffd557', '#5ff0c8', '#ff8fc2', '#8fc4ff'],
    ink: '#eafcff', cta: '#ff7d5c', ctaInk: '#2a0d05',
    panel: '#f2fdff', panelInk: '#06304a', panelSoft: '#d3f0f3',
    ambient: 'bubbles', light: '#dffcff', scale: [0, 2, 4, 7, 11], root: 57, night: true,
  },
  {
    id: 'volcano',
    sky: ['#33181d', '#8f3320', '#d9762f'], sun: '#ef7a2c', cloud: '#5c3236',
    slab: '#171214', under: '#ff5a1f', inlay: '#ffb02e', dot: '#4a3232',
    arrows: ['#ffb02e', '#ff5f45', '#fff2d8', '#ff9ec2', '#7fe8d6', '#d9f25b'],
    ink: '#fff0dc', cta: '#ffb02e', ctaInk: '#2a100a',
    panel: '#fff6ec', panelInk: '#34140d', panelSoft: '#ffe2c9',
    ambient: 'embers', light: '#ffdcb8', scale: [0, 1, 3, 7, 8], root: 52, night: true, glow: 0.14,
  },
  {
    id: 'ladakh',
    sky: ['#061533', '#0e4a5e', '#2c9a76'], sun: '#2f9f83', cloud: '#2f6e7e',
    slab: '#0b1a3a', under: '#5af0b0', inlay: '#9ad8ff', dot: '#2a4677',
    arrows: ['#7dffc8', '#ffffff', '#b9a2ff', '#ffd166', '#ff8fb0', '#6fd6ff'],
    ink: '#e8fff6', cta: '#b9a2ff', ctaInk: '#17123d',
    panel: '#f3fffb', panelInk: '#0b2740', panelSoft: '#d6f3ea',
    ambient: 'snow', light: '#e2fff4', scale: [0, 2, 5, 7, 9], root: 54, night: true, glow: 0.12,
  },
  {
    id: 'diwali',
    sky: ['#0e1538', '#2b2350', '#b04e3c'], sun: '#ff9f4a', cloud: '#5a3b63',
    slab: '#2d1440', under: '#ff962b', inlay: '#ffb84a', dot: '#55306b',
    arrows: ['#ffc24a', '#ff6f91', '#fff0c9', '#5fe3c0', '#ff8230', '#8fb7ff'],
    ink: '#fff1d0', cta: '#ff962b', ctaInk: '#2a0f38',
    panel: '#fff8ea', panelInk: '#2a0f38', panelSoft: '#ffe7c2',
    ambient: 'lanterns', light: '#ffe2bd', scale: [0, 2, 4, 6, 9], root: 55, night: true, glow: 0.2,
  },
  {
    id: 'space',
    sky: ['#05061a', '#1d1550', '#6b2f96'], sun: '#8a4bc9', cloud: '#3a2a78',
    slab: '#0b0c2c', under: '#8a63ff', inlay: '#6ff0ff', dot: '#34367a',
    arrows: ['#6ff0ff', '#ffe066', '#ff7bd5', '#ffffff', '#8affa8', '#ff9a5c'],
    ink: '#f2ecff', cta: '#6ff0ff', ctaInk: '#07123a',
    panel: '#f7f4ff', panelInk: '#1a1248', panelSoft: '#e2dafc',
    ambient: 'stars', light: '#efe6ff', scale: [0, 2, 4, 6, 8], root: 54, night: true, glow: 0.18,
  },
];

/** Every danger level looks like this, whatever world it is in. */
export const DANGER: Theme = {
  id: 'danger',
  sky: ['#12030a', '#57081a', '#b81527'], sun: '#f0283a', cloud: '#3a0a16',
  slab: '#0d0306', under: '#ff2438', inlay: '#ffd9d0', dot: '#43141d',
  arrows: ['#ff5a4d', '#ffffff', '#ffc531', '#8dff7a', '#6fe3ff', '#ff9ad5'],
  ink: '#ffe9e4', cta: '#ffc531', ctaInk: '#2a0508',
  panel: '#fff3f0', panelInk: '#2b060c', panelSoft: '#ffdcd6',
  ambient: 'embers', light: '#ffe0d8', scale: [0, 1, 3, 6, 7], root: 50, night: true, glow: 0.12,
};

export const themeById = (id: string): Theme => (id === 'danger' ? DANGER : THEMES.find((t) => t.id === id) ?? THEMES[0]);
