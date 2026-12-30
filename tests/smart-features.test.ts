import { describe, expect, it } from 'vitest';
import { evaluateRabbitHoleDrift } from '../src/background/classifier/drift-detector';
import { evaluateExcuseLocally } from '../src/background/classifier/excuse-scorer';
import { addParkedTab, awardTreats, recordHabitDrift } from '../src/background/state-machine';
import { buildCatSvg } from '../src/shared/cat-profiles';
import { createDefaultHabit } from '../src/shared/constants';
import { isLikelyDistractionTab, suggestGoalFromTab } from '../src/shared/goal-suggester';
import type { PageMeta } from '../src/shared/types';

function meta(url: string, hostname: string, title: string): PageMeta {
  return {
    url,
    hostname,
    pathname: '/',
    title,
    heading: title,
    description: '',
    siteContext: { platform: 'youtube' }
  };
}

describe('PurrBap smart upgrades', () => {
  it('detects a multi-hop rabbit-hole drift away from a study anchor', () => {
    const t0 = 1_000_000;
    const h1 = evaluateRabbitHoleDrift([], meta('https://youtube.com/watch?v=1', 'youtube.com', 'BIO120 Lecture'), 0.9, 0.1, t0);
    expect(h1.isRabbitHole).toBe(false);

    const h2 = evaluateRabbitHoleDrift(h1.updatedChain, meta('https://youtube.com/watch?v=2', 'youtube.com', 'Immune System Overview'), 0.65, 0.35, t0 + 60_000);
    expect(h2.isRabbitHole).toBe(false);

    const h3 = evaluateRabbitHoleDrift(h2.updatedChain, meta('https://youtube.com/watch?v=3', 'youtube.com', 'Funny Reaction Clips'), 0.05, 0.85, t0 + 120_000);
    expect(h3.isRabbitHole).toBe(true);
    expect(h3.anchorTitle).toBe('BIO120 Lecture');
  });

  it('rejects low-effort excuses and enforces goal typing on Strike 2+', () => {
    const bored = evaluateExcuseLocally('just scrolling because bored', 2, false, 'BIO120 cells');
    expect(bored.approved).toBe(false);

    const noGoal = evaluateExcuseLocally('need slides from lab partner', 2, true, 'BIO120 cells', 'wrong');
    expect(noGoal.approved).toBe(false);

    const legit = evaluateExcuseLocally('need slides from lab partner', 2, true, 'BIO120 cells', 'BIO120 cells');
    expect(legit.approved).toBe(true);
    expect(legit.grantedMinutes).toBe(2);
  });

  it('suggests clean study goals from active tabs and PDF filenames', () => {
    expect(suggestGoalFromTab('Mitosis Lecture - YouTube', 'https://youtube.com/watch?v=1')).toBe('Mitosis Lecture');
    expect(suggestGoalFromTab('', 'file:///Users/me/BIO120_Lecture_4-Cells.pdf')).toBe('BIO120 Lecture 4 Cells');
    expect(suggestGoalFromTab('Instagram', 'https://instagram.com/')).toBe('');
    expect(suggestGoalFromTab('Funny Clips - Instagram', 'https://instagram.com/reels/abc')).toBe('');
    expect(suggestGoalFromTab('Parwarish Episode 1 - YouTube', 'https://youtube.com/watch?v=2')).toBe('');
    expect(suggestGoalFromTab('Quick Short - YouTube', 'https://youtube.com/shorts/xyz')).toBe('');
    expect(suggestGoalFromTab('YouTube Results', 'https://youtube.com/results?search_query=cat')).toBe('');
    expect(suggestGoalFromTab('React Hooks Guide', 'https://reddit.com/r/reactjs/comments/123')).toBe('React Hooks Guide');
    expect(suggestGoalFromTab('Best meme of 2026', 'https://reddit.com/r/memes/comments/123')).toBe('');
    expect(isLikelyDistractionTab('https://instagram.com/reels/1', 'Reels')).toBe(true);
    expect(isLikelyDistractionTab('https://youtube.com/watch?v=1', 'MIT Calculus Lecture')).toBe(false);
    expect(isLikelyDistractionTab('file:///Users/me/notes.pdf', 'notes.pdf')).toBe(false);
  });

  it('parks tabs for break, logs heatmap drifts, and awards treats', () => {
    let habit = createDefaultHabit();
    habit = addParkedTab(habit, {
      url: 'https://example.com/article',
      title: 'Interesting article',
      hostname: 'example.com',
      reason: 'Off-task check'
    }, 1000);
    expect(habit.parkedTabs).toHaveLength(1);

    const driftTime = new Date(2026, 11, 30, 21, 15).getTime();
    habit = recordHabitDrift(habit, driftTime);
    const d = new Date(driftTime).getDay();
    expect(habit.hourlyDrifts[d][21]).toBe(1);

    habit = awardTreats(habit, 10);
    expect(habit.treats).toBe(10);
  });

  it('renders unlockable accessories across cat SVG profiles', () => {
    expect(buildCatSvg('persian', 'female', { accessory: 'headphones' })).toContain('pb-acc-headphones');
    expect(buildCatSvg('deshi', 'male', { accessory: 'gradcap' })).toContain('pb-acc-gradcap');
    expect(buildCatSvg('tuxedo', 'classic', { accessory: 'scarf' })).toContain('pb-acc-scarf');
    expect(buildCatSvg('orange', 'male', { accessory: 'sunglasses' })).toContain('pb-acc-shades');
    expect(buildCatSvg('calico', 'female', { accessory: 'beret' })).toContain('pb-acc-beret');
  });
});
