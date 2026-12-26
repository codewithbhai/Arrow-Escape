export type Ambient = 'petals' | 'kites' | 'sand' | 'snow' | 'rain' | 'lanterns';
export type ThemeId = 'mango' | 'patang' | 'haveli' | 'himalaya' | 'monsoon' | 'diwali';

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
}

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
    id: 'patang',
    sky: ['#1f9fc8', '#6ccbdd', '#e4f7ec'], sun: '#ffffff', cloud: '#ffffff',
    slab: '#fff4dc', under: '#f2a33a', inlay: '#e8505b', dot: '#dcc79c',
    arrows: ['#d7263d', '#1d4f99', '#0e8a5f', '#e34f95', '#e68a00', '#5b3a8e'],
    ink: '#06303f', cta: '#d7263d', ctaInk: '#ffffff',
    panel: '#ffffff', panelInk: '#06303f', panelSoft: '#dff3f5',
    ambient: 'kites', light: '#ffffff', scale: [0, 2, 5, 7, 9], root: 62,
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
    ambient: 'rain', light: '#eafff2', scale: [0, 3, 5, 7, 10], root: 57,
  },
  {
    id: 'diwali',
    sky: ['#0e1538', '#2b2350', '#b04e3c'], sun: '#ff9f4a', cloud: '#5a3b63',
    slab: '#2d1440', under: '#ff962b', inlay: '#ffb84a', dot: '#55306b',
    arrows: ['#ffc24a', '#ff6f91', '#fff0c9', '#5fe3c0', '#ff8230', '#8fb7ff'],
    ink: '#fff1d0', cta: '#ff962b', ctaInk: '#2a0f38',
    panel: '#fff8ea', panelInk: '#2a0f38', panelSoft: '#ffe7c2',
    ambient: 'lanterns', light: '#ffe2bd', scale: [0, 2, 4, 6, 9], root: 55,
  },
];

export const themeById = (id: string): Theme => THEMES.find((t) => t.id === id) ?? THEMES[0];
