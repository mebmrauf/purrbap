import { describe, expect, it } from 'vitest';
import {
  buildWhiskerLetter,
  getBondInfo,
  getBreakRitualLine,
  getCareMoodLabel,
  getCelebrateLine,
  getDayGreeting,
  getDayMood,
  getFeelingLine,
  getGiftLine,
  pickCompanionLine,
  pickRandomGift
} from '../src/shared/companion';
import { createDefaultHabit, createDefaultSettings, createDefaultStats } from '../src/shared/constants';

describe('PurrBap companion features', () => {
  it('computes gentle bond levels without negative values', () => {
    expect(getBondInfo(-5).level).toBe(1);
    expect(getBondInfo(0).title).toBe('New Friend');
    expect(getBondInfo(25).level).toBe(2);
    expect(getBondInfo(75).level).toBe(3);
    expect(getBondInfo(200).title).toBe('Soulmate Cat');
  });

  it('picks time-of-day moods and greetings across English, Banglish, and Bangla', () => {
    expect(getDayMood(new Date(2026, 0, 1, 8, 0))).toBe('morning');
    expect(getDayMood(new Date(2026, 0, 1, 14, 0))).toBe('afternoon');
    expect(getDayMood(new Date(2026, 0, 1, 19, 0))).toBe('evening');
    expect(getDayMood(new Date(2026, 0, 1, 23, 0))).toBe('night');
    expect(getDayMood(new Date(2026, 0, 1, 2, 0))).toBe('latenight');

    expect(getDayGreeting('en').length).toBeGreaterThan(5);
    expect(getDayGreeting('banglish').length).toBeGreaterThan(5);
    expect(getDayGreeting('bn').length).toBeGreaterThan(5);
  });

  it('returns celebration, break ritual, hangout, wellness, and personalized lines in all languages', () => {
    for (const lang of ['en', 'banglish', 'bn'] as const) {
      expect(pickCompanionLine('cheers', lang, 'Puchka').length).toBeGreaterThan(4);
      expect(pickCompanionLine('petted', lang, 'Milo').length).toBeGreaterThan(4);
      expect(pickCompanionLine('caught', lang, 'Biscuit').length).toBeGreaterThan(4);
      expect(pickCompanionLine('hangout', lang, 'Puchka').length).toBeGreaterThan(4);
      expect(pickCompanionLine('wellness', lang, 'Milo').length).toBeGreaterThan(4);
      expect(pickCompanionLine('fed', lang, 'Puchka').length).toBeGreaterThan(4);
      expect(pickCompanionLine('booped', lang, 'Milo').length).toBeGreaterThan(4);
      expect(pickCompanionLine('nap', lang, 'Biscuit').length).toBeGreaterThan(4);
      expect(pickCompanionLine('wake', lang, 'Puchka').length).toBeGreaterThan(4);
      expect(pickCompanionLine('playfight', lang, 'Puchka').length).toBeGreaterThan(4);
      expect(pickCompanionLine('bonk', lang, 'Milo').length).toBeGreaterThan(4);
      expect(getCelebrateLine(lang).length).toBeGreaterThan(4);
      expect(getBreakRitualLine(lang).length).toBeGreaterThan(4);
    }
    const now = 1_000_000_000;
    expect(getCareMoodLabel(undefined, now)).toBe('Cozy');
    expect(getCareMoodLabel(now - 5 * 60_000, now)).toBe('Happy');
    expect(getCareMoodLabel(now - 30 * 60_000, now)).toBe('Playful');
    expect(getCareMoodLabel(now - 120 * 60_000, now)).toBe('Cozy');
    expect(getCareMoodLabel(now - 300 * 60_000, now)).toBe('Sleepy');

    for (const lang of ['en', 'banglish', 'bn'] as const) {
      expect(getFeelingLine('stressed', lang).length).toBeGreaterThan(5);
      expect(getGiftLine('crane', lang).length).toBeGreaterThan(5);
      expect(buildWhiskerLetter(createDefaultHabit(), createDefaultStats(), 'Puchka', lang)).toContain('Puchka');
    }
    expect(['crane', 'leaf', 'flower', 'cookie']).toContain(pickRandomGift());
  });

  it('returns localized lines for Phase 1 play activities and defaults quietMode off', () => {
    for (const lang of ['en', 'banglish', 'bn'] as const) {
      for (const kind of ['highfive', 'peekaboo', 'bubbles'] as const) {
        const line = pickCompanionLine(kind, lang, 'Milo');
        expect(line.length).toBeGreaterThan(4);
      }
    }
    const defaults = createDefaultSettings();
    expect(defaults.quietMode).toBe(false);
    expect(defaults.sfxVolume).toBeGreaterThan(0);
    expect(defaults.sfxVolume).toBeLessThanOrEqual(1);
  });
});
