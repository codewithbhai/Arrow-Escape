/** Arrow power: an upgrade that needs both progress and coins, and keeps going for most of the first journey. */
export const MAX_POWER = 26;

/** Coins for the step from `p` to `p + 1`. */
export const powerPrice = (p: number): number => Math.round((60 * p ** 1.35) / 10) * 10 + 20;
/** Journey level needed for the step from `p` to `p + 1`. */
export const powerLevel = (p: number): number => p * 5;
/** Extra coins on every win, as a percentage. */
export const powerBonus = (p: number): number => (Math.min(p, MAX_POWER) - 1) * 4;

export type Trail = 'none' | 'sparks' | 'stars' | 'gold' | 'rainbow' | 'storm';
const TRAILS: [number, Trail][] = [[21, 'storm'], [15, 'rainbow'], [10, 'gold'], [6, 'stars'], [3, 'sparks']];
/** What a leaving arrow sheds behind it. */
export const powerTrail = (p: number): Trail => TRAILS.find(([from]) => p >= from)?.[1] ?? 'none';
/** The next trail to look forward to, and the power that brings it. */
export const nextTrail = (p: number): [number, Trail] | null => TRAILS.slice().reverse().find(([from]) => p < from) ?? null;

export function trailColors(trail: Trail, own: string): { colors: string[]; count: number; size: number } | null {
  switch (trail) {
    case 'none': return null;
    case 'sparks': return { colors: [own, '#ffffff'], count: 1, size: 0.5 };
    case 'stars': return { colors: [own, '#fff3b0', '#ffffff'], count: 2, size: 0.6 };
    case 'gold': return { colors: ['#ffd24a', '#fff0b8', '#ff9f2e'], count: 2, size: 0.75 };
    case 'rainbow': return { colors: ['#ff4d6d', '#ffb02e', '#7be065', '#4fd4e4', '#9b7bff'], count: 3, size: 0.75 };
    case 'storm': return { colors: ['#ffffff', '#8ff0ff', '#ffe066', own], count: 4, size: 0.95 };
  }
}
