import { dayKey, isDanger, isDeadly } from '../core/levels';
import { BADGES, type Badge } from '../data/badges';
import { persist, save } from '../platform/save';
import { powerBonus } from './power';
import type { Outcome } from './session';

/** Consecutive finished days ending today, or yesterday if today is still open. */
export function streakOf(daily: Record<string, number>, today = new Date()): number {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
  if (!daily[dayKey(d)]) d.setDate(d.getDate() - 1);
  let n = 0;
  while (daily[dayKey(d)]) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export interface Reward { coins: number; record: boolean; badges: Badge[] }

/** Record a finished session in the save and work out what it earned. */
export function award(o: Outcome, key: string): Reward {
  const s = save.stats;
  let coins = 0;
  let record = false;
  s.seconds += o.time;
  if (o.plan.mode === 'rush') {
    s.boards += o.boards;
    coins = Math.floor(o.score / 3);
    record = o.score > save.rushBest;
    save.rushBest = Math.max(save.rushBest, o.score);
  } else if (o.won) {
    s.boards++;
    if (o.mistakes === 0) s.perfect++;
    if (o.plan.spec.board.type === 'cuboid') s.cubes++;
    const n = o.plan.number;
    const base = 10 + o.stars * 5 + { easy: 0, normal: 5, hard: 15, expert: 25, danger: 75, deadly: 275 }[o.plan.rating];
    if (o.plan.mode === 'journey') {
      coins = save.stars[n] ? 5 : base;
      if (!save.stars[n] && isDanger(n)) s.danger++;
      if (!save.stars[n] && isDeadly(n)) s.deadly++;
      save.stars[n] = Math.max(save.stars[n] ?? 0, o.stars);
      save.level = Math.max(save.level, n + 1);
    } else if (o.plan.mode === 'daily') {
      coins = save.daily[key] ? 5 : base + 30;
      save.daily[key] = Math.max(save.daily[key] ?? 0, o.stars);
      s.bestStreak = Math.max(s.bestStreak, streakOf(save.daily));
    } else if (o.plan.mode === 'cube') {
      coins = n < save.cube ? 5 : base + 10;
      save.cube = Math.max(save.cube, n + 1);
    } else coins = 8;
  }
  coins = Math.round(coins * (1 + powerBonus(save.power) / 100));
  const badges = BADGES.filter((b) => !save.badges.includes(b.id) && b.value(save) >= b.goal);
  for (const b of badges) {
    save.badges.push(b.id);
    save.coins += b.coins;
  }
  save.coins += coins;
  persist();
  return { coins, record, badges };
}
