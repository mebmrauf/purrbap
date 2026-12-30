import { describe, expect, it } from 'vitest';
import { createDefaultHabit, createDefaultStats } from '../src/shared/constants';
import { STICKERS, buildStickerSvg, getStickerStatuses, mergeEarnedStickers } from '../src/shared/stickers';

describe('milestone scrapbook stickers', () => {
  it('starts with First Hello earned and never loses earned stickers', () => {
    const habit = createDefaultHabit();
    const initial = getStickerStatuses(habit);
    expect(initial.length).toBe(STICKERS.length);
    expect(initial.find((s) => s.id === 'first-hello')?.earned).toBe(true);
    expect(initial.find((s) => s.id === 'first-win')?.earned).toBe(false);

    // Earn win-keeper, then simulate losing streak / empty daily stats
    habit.smallWins = ['Finished chapter 2'];
    habit.earnedStickers = mergeEarnedStickers(habit, createDefaultStats());
    habit.streakDays = 0;
    habit.smallWins = [];
    const after = getStickerStatuses(habit, createDefaultStats());
    expect(after.find((s) => s.id === 'first-win')?.earned).toBe(true);
  });

  it('unlocks cozy-focus from daily or total focus minutes and builds valid SVG', () => {
    const habit = createDefaultHabit();
    const stats = createDefaultStats();
    stats.focusMinutes = 25;
    const earned = mergeEarnedStickers(habit, stats);
    expect(earned).toContain('cozy-focus');

    const svg = buildStickerSvg('cozy-focus', true);
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
  });
});
