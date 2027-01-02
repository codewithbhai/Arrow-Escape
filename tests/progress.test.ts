import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubGlobal('window', globalThis);
const store = await import('../src/platform/save');
const { award, streakOf } = await import('../src/game/progress');
const { journeyLevel, dailyLevel } = await import('../src/core/levels');
const { t } = await import('../src/data/i18n');
const { MAX_POWER, powerLevel, powerPrice } = await import('../src/game/power');

const outcome = (plan: ReturnType<typeof journeyLevel>, lives = 3) =>
  ({ won: true, plan, lives, stars: lives, mistakes: 3 - lives, time: 60, bestCombo: 4, left: 0, score: 10, boards: 1 });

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
  it('pays far more for danger levels, and counts each once', () => {
    const plain = award(outcome(journeyLevel(19)), '').coins;
    const danger = award(outcome(journeyLevel(20)), '').coins;
    const worst = award(outcome(journeyLevel(100)), '').coins;
    expect(danger).toBeGreaterThan(plain * 2);
    expect(worst).toBeGreaterThan(danger * 2);
    award(outcome(journeyLevel(20)), '');
    expect(store.save.stats.danger).toBe(2);
    expect(store.save.stats.deadly).toBe(1);
  });
  it('raises coins with arrow power, and asks more for each step', () => {
    const before = award(outcome(journeyLevel(20)), '').coins;
    store.resetSave();
    store.save.power = 11;
    expect(award(outcome(journeyLevel(20)), '').coins).toBe(Math.round(before * 1.4));
    for (let p = 1; p < MAX_POWER; p++) {
      expect(powerPrice(p + 1)).toBeGreaterThan(powerPrice(p));
      expect(powerLevel(p + 1)).toBeGreaterThan(powerLevel(p));
    }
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
    expect(old.power).toBe(1);
    expect(old.forms).toEqual(['arrow']);
  });
  it('drops a half-played board from before the levels were redrawn', () => {
    const half = { mode: 'journey', number: 9, key: '', removed: [1], lives: 2, mistakes: 1, time: 5 };
    expect(store.mergeSave(JSON.stringify({ v: 1, level: 9, resume: half })).resume).toBeNull();
    expect(store.mergeSave(JSON.stringify({ v: 2, level: 9, resume: half })).resume).toEqual(half);
  });
  it('speaks both languages', () => {
    store.save.settings.lang = 'hi';
    expect(t('play', { n: 7 })).toBe('लेवल 7 खेलें');
    store.save.settings.lang = 'en';
    expect(t('play', { n: 7 })).toBe('Play level 7');
  });
});
