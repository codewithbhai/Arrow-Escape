import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubGlobal('window', globalThis);
const store = await import('../src/platform/save');
const { award, streakOf } = await import('../src/game/progress');
const { journeyLevel, dailyLevel } = await import('../src/core/levels');
const { t } = await import('../src/data/i18n');

const outcome = (plan: ReturnType<typeof journeyLevel>, lives = 3) =>
  ({ won: true, plan, lives, mistakes: 3 - lives, time: 60, bestCombo: 4, left: 0, score: 10, boards: 1 });

beforeEach(() => store.resetSave());

describe('progress', () => {
  it('counts a streak that ends today or yesterday', () => {
    const now = new Date(2026, 0, 2);
    expect(streakOf({ '2026-01-02': 3, '2026-01-01': 1, '2025-12-31': 2 }, now)).toBe(3);
    expect(streakOf({ '2026-01-01': 1, '2025-12-31': 2 }, now)).toBe(2);
    expect(streakOf({ '2025-12-31': 2 }, now)).toBe(0);
  });
  it('unlocks the next level and keeps the best score', () => {
    award(outcome(journeyLevel(1), 3), '');
    award(outcome(journeyLevel(1), 1), '');
    expect(store.save.level).toBe(2);
    expect(store.save.stars[1]).toBe(3);
  });
  it('pays in full only the first time', () => {
    const first = award(outcome(journeyLevel(1)), '').coins;
    expect(first).toBeGreaterThan(award(outcome(journeyLevel(1)), '').coins);
  });
  it('marks a daily board as done', () => {
    award(outcome(dailyLevel('2026-12-26'), 2), '2026-12-26');
    expect(store.save.daily['2026-12-26']).toBe(2);
  });
});

describe('saved data', () => {
  it('survives damage and fills in new fields', () => {
    expect(store.mergeSave('{broken').level).toBe(1);
    expect(store.mergeSave(null).coins).toBe(100);
    const old = store.mergeSave('{"level":9,"settings":{"sound":false}}');
    expect(old.level).toBe(9);
    expect(old.settings.sound).toBe(false);
    expect(old.settings.music).toBe(true);
    expect(old.stats.arrows).toBe(0);
  });
  it('speaks both languages', () => {
    store.save.settings.lang = 'hi';
    expect(t('play', { n: 7 })).toBe('लेवल 7 खेलें');
    store.save.settings.lang = 'en';
    expect(t('play', { n: 7 })).toBe('Play level 7');
  });
});
