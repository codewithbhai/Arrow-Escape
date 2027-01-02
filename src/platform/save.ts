import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type { Mechanic, Mode } from '../core/levels';
import type { FormId } from '../data/forms';
import type { SkinId } from '../data/skins';
import type { ThemeId } from '../data/themes';

export interface ResumeState {
  mode: Mode;
  number: number;
  /** Day key for daily boards. */
  key: string;
  removed: number[];
  lives: number;
  mistakes: number;
  time: number;
}

export interface SaveData {
  v: 2;
  /** False until the welcome tour has been finished or skipped. */
  onboarded: boolean;
  /** Next journey level to play. */
  level: number;
  stars: Record<number, number>;
  coins: number;
  hints: number;
  cuts: number;
  skins: SkinId[];
  skin: SkinId;
  /** Looks bought for use on every level; 'auto' lets the journey choose. */
  forms: FormId[];
  form: FormId | 'auto';
  /** Arrow power, from 1. Raises coins earned and brightens trails. */
  power: number;
  /** 'auto' follows the level being played. */
  theme: ThemeId | 'auto';
  cube: number;
  daily: Record<string, number>;
  gift: string;
  rushBest: number;
  stats: {
    arrows: number; boards: number; perfect: number; mistakes: number; cubes: number;
    bestCombo: number; seconds: number; bestStreak: number;
    /** Danger levels cleared for the first time, and how many of those were the most dangerous kind. */
    danger: number; deadly: number;
  };
  badges: string[];
  /** Explanations already shown: mechanics, and looks as `form-snake`. */
  seen: (Mechanic | `form-${FormId}`)[];
  resume: ResumeState | null;
  settings: {
    sound: boolean; music: boolean; haptics: boolean; calm: boolean; saver: boolean; mono: boolean; lang: 'en' | 'hi';
  };
}

const KEY = 'arrow-escape-save';

const fresh = (): SaveData => ({
  v: 2, onboarded: false, level: 1, stars: {}, coins: 100, hints: 3, cuts: 1, skins: ['enamel'], skin: 'enamel', forms: ['arrow'], form: 'auto', power: 1, theme: 'auto', cube: 1,
  daily: {}, gift: '', rushBest: 0,
  stats: { arrows: 0, boards: 0, perfect: 0, mistakes: 0, cubes: 0, bestCombo: 0, seconds: 0, bestStreak: 0, danger: 0, deadly: 0 },
  badges: [], seen: [], resume: null,
  settings: {
    sound: true, music: true, haptics: true,
    calm: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
    saver: false, mono: false,
    lang: typeof navigator !== 'undefined' && navigator.language?.startsWith('hi') ? 'hi' : 'en',
  },
});

export let save: SaveData = fresh();

/** Merge stored data over defaults so older saves keep working when fields are added. */
export function mergeSave(text: string | null): SaveData {
  const base = fresh();
  if (!text) return base;
  try {
    const got = JSON.parse(text) as Partial<SaveData>;
    if (typeof got !== 'object' || got === null) return base;
    return {
      ...base, ...got, v: 2,
      // Boards were redrawn in version 2, so a half-played one from before cannot be picked up again.
      resume: got.v === 2 ? got.resume ?? null : null,
      stats: { ...base.stats, ...got.stats },
      settings: { ...base.settings, ...got.settings },
    };
  } catch {
    return base;
  }
}

export async function loadSave(): Promise<void> {
  let text: string | null = null;
  try {
    text = Capacitor.isNativePlatform() ? (await Preferences.get({ key: KEY })).value : localStorage.getItem(KEY);
  } catch { /* storage unavailable: play on with defaults */ }
  save = mergeSave(text);
}

let timer = 0;
function write(): void {
  timer = 0;
  const text = JSON.stringify(save);
  if (Capacitor.isNativePlatform()) void Preferences.set({ key: KEY, value: text });
  else try { localStorage.setItem(KEY, text); } catch { /* private mode */ }
}
/** Save soon; several changes in a row become one write. */
export function persist(): void {
  if (!timer) timer = window.setTimeout(write, 250);
}
export function persistNow(): void {
  clearTimeout(timer);
  write();
}
export function resetSave(): void {
  const { settings } = save;
  save = { ...fresh(), settings };
  persistNow();
}
