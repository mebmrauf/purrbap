import { describe, expect, it } from 'vitest';
import {
  addSmallWin,
  advanceSessionPhase,
  applyDailyCheckIn,
  awardHangoutInteraction,
  deleteSmallWin,
  earlyExitPhraseMatches,
  feedCatSnack,
  getEarlyExitPolicy,
  grantExcusePass,
  pauseFocusSession,
  recordBapStats,
  recordCalmBreath,
  recordGiftReceived,
  recordStrikeAndCheckLock,
  resumeFocusSession,
  setActiveToy,
  setUserFeeling,
  startFocusSession,
  stopFocusSession,
  updateSmallWin
} from '../src/background/state-machine';
import {
  createDefaultHabit,
  createDefaultSession,
  createDefaultSettings,
  createDefaultStats
} from '../src/shared/constants';

describe('PurrBap session state machine', () => {
  it('starts, pauses, resumes, and stops focus sessions using timestamps', () => {
    const start = 1_000_000;
    const started = startFocusSession(createDefaultSession(), 'Physics Ch 3', 50, 10, start);
    expect(started.phase).toBe('studying');
    expect(started.endsAt).toBe(start + 50 * 60 * 1000);

    const paused = pauseFocusSession(started, start + 10 * 60 * 1000);
    expect(paused.endsAt).toBeNull();
    expect(paused.pausedRemainingMs).toBe(40 * 60 * 1000);

    const resumed = resumeFocusSession(paused, start + 15 * 60 * 1000);
    expect(resumed.endsAt).toBe(start + 55 * 60 * 1000);
    expect(resumed.pausedRemainingMs).toBeNull();

    const stopped = stopFocusSession(resumed);
    expect(stopped.phase).toBe('idle');
    expect(stopped.endsAt).toBeNull();
  });

  it('tracks autoPausedByBlur separately from manual pauses', () => {
    const started = startFocusSession(createDefaultSession(), 'Algorithms', 50, 10, 0);
    const autoPaused = pauseFocusSession(started, 5 * 60 * 1000, true);
    expect(autoPaused.autoPausedByBlur).toBe(true);

    const resumed = resumeFocusSession(autoPaused, 6 * 60 * 1000);
    expect(resumed.autoPausedByBlur).toBe(false);

    const manualPaused = pauseFocusSession(resumed, 8 * 60 * 1000, false);
    expect(manualPaused.autoPausedByBlur).toBe(false);
  });

  it('transitions studying to break and logs focus minutes', () => {
    const session = startFocusSession(createDefaultSession(), 'History', 25, 5, 0);
    const stats = createDefaultStats();

    const toBreak = advanceSessionPhase(session, stats, 25 * 60 * 1000);
    expect(toBreak.session.phase).toBe('break');
    expect(toBreak.stats.focusMinutes).toBe(25);
    expect(toBreak.stats.bestStreakMinutes).toBe(25);

    const toIdle = advanceSessionPhase(toBreak.session, toBreak.stats, 30 * 60 * 1000);
    expect(toIdle.session.phase).toBe('idle');
  });

  it('escalates strikes and locks a domain on balanced threshold', () => {
    const settings = createDefaultSettings();
    let session = startFocusSession(createDefaultSession(), 'BIO120', 50, 10, 0);

    const s1 = recordStrikeAndCheckLock(session, 'www.instagram.com', settings, 100);
    expect(s1.strike).toBe(1);
    expect(s1.locked).toBe(false);
    session = s1.session;

    const s2 = recordStrikeAndCheckLock(session, 'instagram.com', settings, 200);
    expect(s2.strike).toBe(2);
    expect(s2.locked).toBe(false);
    session = s2.session;

    const s3 = recordStrikeAndCheckLock(session, 'instagram.com', settings, 300);
    expect(s3.strike).toBe(3);
    expect(s3.locked).toBe(true);
    expect(s3.session.lockedHosts).toContain('instagram.com');
  });

  it('never full-domain locks mixed platforms like YouTube or Reddit', () => {
    const settings = { ...createDefaultSettings(), strictness: 'strict' as const };
    let session = startFocusSession(createDefaultSession(), 'BIO120', 50, 10, 0);

    for (let i = 0; i < 4; i++) {
      const next = recordStrikeAndCheckLock(session, 'www.youtube.com', settings, i * 100);
      expect(next.locked).toBe(false);
      session = next.session;
    }
    expect(session.lockedHosts).not.toContain('youtube.com');
  });

  it('grants excuse passes and records bap stats cleanly', () => {
    const session = startFocusSession(createDefaultSession(), 'Math', 50, 10, 0);
    const stats = createDefaultStats();

    const pass = grantExcusePass(session, stats, 'www.instagram.com', 'project DM', 2, 1000);
    expect(pass.session.excusePasses['instagram.com'].expiresAt).toBe(1000 + 2 * 60 * 1000);
    expect(pass.stats.excusesGranted).toBe(1);

    const nextStats = recordBapStats(pass.stats, 'instagram.com');
    expect(nextStats.tabsBapped).toBe(1);
    expect(nextStats.bapsByHost['instagram.com']).toBe(1);
  });

  it('scales early-exit friction by strictness and phase', () => {
    expect(getEarlyExitPolicy('break', 'strict', 'Math').requireConfirm).toBe(false);
    expect(getEarlyExitPolicy('studying', 'chill', 'Math').requireConfirm).toBe(false);

    const balanced = getEarlyExitPolicy('studying', 'balanced', 'BIO120 cells');
    expect(balanced.requireConfirm).toBe(true);
    expect(balanced.cooldownSeconds).toBe(5);
    expect(balanced.requireTyping).toBe(false);

    const strict = getEarlyExitPolicy('studying', 'strict', 'BIO120 cells');
    expect(strict.requireConfirm).toBe(true);
    expect(strict.cooldownSeconds).toBe(10);
    expect(strict.requireTyping).toBe(true);
    expect(strict.expectedPhrase).toBe('BIO120 cells');

    expect(earlyExitPhraseMatches('bio120 cells', 'BIO120 cells')).toBe(true);
    expect(earlyExitPhraseMatches('nope', 'BIO120 cells')).toBe(false);
  });

  it('tracks daily check-in streaks and caps hangout interaction treats per day', () => {
    const day1 = new Date(2026, 11, 29, 10, 0).getTime();
    const day2 = new Date(2026, 11, 30, 10, 0).getTime();
    const day4 = new Date(2027, 0, 1, 10, 0).getTime();

    const first = applyDailyCheckIn(createDefaultHabit(), day1);
    expect(first.checkedIn).toBe(true);
    expect(first.habit.streakDays).toBe(1);
    expect(first.habit.treats).toBe(3);

    const sameDay = applyDailyCheckIn(first.habit, day1 + 60_000);
    expect(sameDay.checkedIn).toBe(false);

    const consecutive = applyDailyCheckIn(first.habit, day2);
    expect(consecutive.habit.streakDays).toBe(2);
    expect(consecutive.habit.treats).toBe(6);

    const resetStreak = applyDailyCheckIn(consecutive.habit, day4);
    expect(resetStreak.habit.streakDays).toBe(1);

    let habit = resetStreak.habit;
    const beforeTreats = habit.treats;
    for (let i = 0; i < 5; i++) {
      const res = awardHangoutInteraction(habit, day4 + i * 1000);
      habit = res.habit;
      expect(res.earnedTreat).toBe(i < 3);
    }
    expect(habit.treats).toBe(beforeTreats + 3);
    expect(habit.bondXp).toBe(resetStreak.habit.bondXp + 10);
  });

  it('feeds gourmet treats when available and free snacks when treats are zero', () => {
    const base = { ...createDefaultHabit(), treats: 1, bondXp: 10 };
    const gourmet = feedCatSnack(base, 5000);
    expect(gourmet.gourmet).toBe(true);
    expect(gourmet.habit.treats).toBe(0);
    expect(gourmet.habit.bondXp).toBe(16);
    expect(gourmet.habit.lastCaredAt).toBe(5000);

    const snack = feedCatSnack(gourmet.habit, 6000);
    expect(snack.gourmet).toBe(false);
    expect(snack.habit.treats).toBe(0);
    expect(snack.habit.bondXp).toBe(18);
    expect(snack.habit.lastCaredAt).toBe(6000);
  });

  it('stores small wins, calm breaths, gifts, feelings, and toy preferences', () => {
    let habit = createDefaultHabit();
    habit = addSmallWin(habit, 'Finished recursion practice');
    habit = addSmallWin(habit, 'finished recursion practice');
    expect(habit.smallWins).toHaveLength(1);
    expect(habit.smallWins[0]).toBe('Finished recursion practice');

    habit = recordCalmBreath(habit, 1000);
    expect(habit.breathsTaken).toBe(1);

    habit = recordGiftReceived(habit);
    expect(habit.giftsReceived).toBe(1);

    habit = setUserFeeling(habit, 'stressed', 2000);
    expect(habit.lastFeeling).toBe('stressed');

    habit = setActiveToy(habit, 'butterfly');
    expect(habit.activeToy).toBe('butterfly');
  });

  it('defaults showWhenIdle, wellnessNudgesEnabled, and typingSound in v0.2.0', () => {
    const settings = createDefaultSettings();
    expect(settings.showWhenIdle).toBe(true);
    expect(settings.wellnessNudgesEnabled).toBe(true);
    expect(settings.typingSound).toBe('thock');
    expect(settings.settingsVersion).toBe(2);
  });

  it('edits and deletes small wins safely without corrupting bounds', () => {
    let habit = addSmallWin(createDefaultHabit(), 'First win');
    habit = addSmallWin(habit, 'Second win');
    expect(habit.smallWins).toEqual(['Second win', 'First win']);

    habit = updateSmallWin(habit, 1, 'Edited first win');
    expect(habit.smallWins[1]).toBe('Edited first win');
    expect(updateSmallWin(habit, 9, 'Nope').smallWins).toHaveLength(2);
    expect(updateSmallWin(habit, 0, '   ').smallWins[0]).toBe('Second win');

    habit = deleteSmallWin(habit, 0);
    expect(habit.smallWins).toEqual(['Edited first win']);
    expect(deleteSmallWin(habit, -1).smallWins).toEqual(['Edited first win']);
  });
});
