import { CHECKIN_TREAT_BONUS, HANGOUT_DAILY_TREAT_CAP, STRICTNESS_CONFIG, todayKey, weekStartKey } from '../shared/constants';
import { clampInt, isSafeHttpUrl, phraseWordsMatch } from '../shared/format';
import { hostMatches, normalizeHost } from '../shared/hash';
import type { DailyStats, HabitData, ParkedTab, SessionState, Settings, StrictnessLevel, ToyType, UserFeeling } from '../shared/types';

export interface EarlyExitPolicy {
  requireConfirm: boolean;
  cooldownSeconds: number;
  requireTyping: boolean;
  expectedPhrase: string;
}

export function getEarlyExitPolicy(
  phase: SessionState['phase'],
  strictness: StrictnessLevel,
  goal: string
): EarlyExitPolicy {
  if (phase !== 'studying' || strictness === 'chill') {
    return { requireConfirm: false, cooldownSeconds: 0, requireTyping: false, expectedPhrase: '' };
  }
  if (strictness === 'strict') {
    return {
      requireConfirm: true,
      cooldownSeconds: 10,
      requireTyping: true,
      expectedPhrase: goal.trim() || 'quit'
    };
  }
  return {
    requireConfirm: true,
    cooldownSeconds: 5,
    requireTyping: false,
    expectedPhrase: ''
  };
}

export function earlyExitPhraseMatches(typed: string, expected: string): boolean {
  return phraseWordsMatch(typed, expected, false);
}

export function startFocusSession(
  session: SessionState,
  goal: string,
  durationMinutes: number,
  breakMinutes: number,
  now = Date.now()
): SessionState {
  const safeDuration = clampInt(durationMinutes, 1, 180, 50);
  const safeBreak = clampInt(breakMinutes, 1, 60, 10);
  return {
    ...session,
    phase: 'studying',
    goal: goal.trim().slice(0, 100),
    durationMinutes: safeDuration,
    breakMinutes: safeBreak,
    endsAt: now + safeDuration * 60 * 1000,
    pausedRemainingMs: null,
    strikesByHost: {},
    lockedHosts: [],
    excusePasses: {},
    lastBounceByHost: {},
    pendingStareTabId: null,
    pendingStareReason: null,
    recentChain: [],
    autoPausedByBlur: false
  };
}

export function pauseFocusSession(session: SessionState, now = Date.now(), auto = false): SessionState {
  if (session.phase === 'idle' || session.endsAt === null) {
    return session;
  }
  return {
    ...session,
    pausedRemainingMs: Math.max(1000, session.endsAt - now),
    endsAt: null,
    autoPausedByBlur: auto
  };
}

export function resumeFocusSession(session: SessionState, now = Date.now()): SessionState {
  if (session.phase === 'idle' || session.pausedRemainingMs === null) {
    return session;
  }
  return {
    ...session,
    endsAt: now + session.pausedRemainingMs,
    pausedRemainingMs: null,
    autoPausedByBlur: false
  };
}

export function stopFocusSession(session: SessionState): SessionState {
  return {
    ...session,
    phase: 'idle',
    endsAt: null,
    pausedRemainingMs: null,
    lastStudyTabId: null,
    lastStudyUrl: null,
    strikesByHost: {},
    lockedHosts: [],
    excusePasses: {},
    lastBounceByHost: {},
    pendingStareTabId: null,
    pendingStareReason: null,
    recentChain: [],
    autoPausedByBlur: false
  };
}

export function advanceSessionPhase(
  session: SessionState,
  stats: DailyStats,
  now = Date.now()
): { session: SessionState; stats: DailyStats } {
  if (session.phase === 'studying') {
    const updatedStats: DailyStats = {
      ...stats,
      focusMinutes: stats.focusMinutes + session.durationMinutes,
      bestStreakMinutes: Math.max(stats.bestStreakMinutes, session.durationMinutes)
    };
    return {
      session: {
        ...session,
        phase: 'break',
        endsAt: now + session.breakMinutes * 60 * 1000,
        pausedRemainingMs: null,
        strikesByHost: {},
        lockedHosts: [],
        excusePasses: {},
        lastBounceByHost: {},
        pendingStareTabId: null,
        pendingStareReason: null,
        recentChain: [],
        autoPausedByBlur: false
      },
      stats: updatedStats
    };
  }

  return {
    session: stopFocusSession(session),
    stats
  };
}

// Mixed platforms contain both educational content and distractions, so never full-domain lock them
const MIXED_PLATFORMS = ['youtube.com', 'youtu.be', 'reddit.com'];

export function recordStrikeAndCheckLock(
  session: SessionState,
  hostname: string,
  settings: Settings,
  now = Date.now()
): { session: SessionState; strike: number; locked: boolean } {
  const host = normalizeHost(hostname);
  const config = STRICTNESS_CONFIG[settings.strictness];
  const strike = (session.strikesByHost[host] ?? 0) + 1;
  const isMixed = MIXED_PLATFORMS.some((platform) => hostMatches(host, platform));
  const shouldLock = !isMixed && strike >= config.lockStrikeThreshold;
  const lockedHosts =
    shouldLock && !session.lockedHosts.includes(host)
      ? [...session.lockedHosts, host]
      : session.lockedHosts;

  return {
    session: {
      ...session,
      strikesByHost: { ...session.strikesByHost, [host]: strike },
      lastBounceByHost: { ...session.lastBounceByHost, [host]: now },
      lockedHosts
    },
    strike,
    locked: shouldLock
  };
}

export function grantExcusePass(
  session: SessionState,
  stats: DailyStats,
  hostname: string,
  reason: string,
  minutes: number,
  now = Date.now()
): { session: SessionState; stats: DailyStats; expiresAt: number } {
  const host = normalizeHost(hostname);
  const expiresAt = now + Math.max(1, Math.min(15, minutes)) * 60 * 1000;
  return {
    session: {
      ...session,
      excusePasses: {
        ...session.excusePasses,
        [host]: { hostname: host, expiresAt, reason: reason.trim().slice(0, 80) }
      }
    },
    stats: {
      ...stats,
      excusesGranted: stats.excusesGranted + 1
    },
    expiresAt
  };
}

export function recordBapStats(stats: DailyStats, hostname: string): DailyStats {
  const host = normalizeHost(hostname) || 'unknown';
  return {
    ...stats,
    tabsBapped: stats.tabsBapped + 1,
    bapsByHost: {
      ...stats.bapsByHost,
      [host]: (stats.bapsByHost[host] ?? 0) + 1
    }
  };
}

export function recordHabitDrift(habit: HabitData, now = Date.now()): HabitData {
  const d = new Date(now);
  const day = d.getDay();
  const hour = d.getHours();
  const nextMatrix = habit.hourlyDrifts.map((row, r) =>
    r === day ? row.map((val, c) => (c === hour ? val + 1 : val)) : row
  );
  return {
    ...habit,
    hourlyDrifts: nextMatrix
  };
}

export function addParkedTab(
  habit: HabitData,
  entry: { url: string; title: string; hostname: string; reason: string },
  now = Date.now()
): HabitData {
  if (!isSafeHttpUrl(entry.url)) return habit;
  const deduped = habit.parkedTabs.filter((t) => t.url !== entry.url);
  const tab: ParkedTab = {
    id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    url: entry.url,
    title: (entry.title || entry.hostname || entry.url).slice(0, 120),
    hostname: normalizeHost(entry.hostname),
    reason: entry.reason.slice(0, 120),
    parkedAt: now
  };
  return {
    ...habit,
    parkedTabs: [tab, ...deduped].slice(0, 25)
  };
}

export function awardTreats(habit: HabitData, amount: number): HabitData {
  return {
    ...habit,
    treats: Math.max(0, habit.treats + Math.round(amount))
  };
}

function yesterdayKey(now = Date.now()): string {
  const d = new Date(now);
  d.setDate(d.getDate() - 1);
  return todayKey(d);
}

function withWeeklyCareBump(habit: HabitData, now = Date.now()): { careActionsWeek: number; careWeekStart: string } {
  const wk = weekStartKey(new Date(now));
  const base = habit.careWeekStart === wk ? habit.careActionsWeek : 0;
  return { careActionsWeek: base + 1, careWeekStart: wk };
}

export function applyDailyCheckIn(
  habit: HabitData,
  now = Date.now()
): { habit: HabitData; checkedIn: boolean } {
  const today = todayKey(new Date(now));
  if (habit.lastCheckInDate === today) {
    return { habit, checkedIn: false };
  }
  const streakDays = habit.lastCheckInDate === yesterdayKey(now) ? habit.streakDays + 1 : 1;
  return {
    checkedIn: true,
    habit: {
      ...habit,
      treats: habit.treats + CHECKIN_TREAT_BONUS,
      bondXp: habit.bondXp + 3,
      streakDays,
      lastCheckInDate: today,
      hangoutTreatsDate: today,
      hangoutTreatsToday: 0
    }
  };
}

export function awardHangoutInteraction(
  habit: HabitData,
  now = Date.now()
): { habit: HabitData; earnedTreat: boolean } {
  const today = todayKey(new Date(now));
  const usedToday = habit.hangoutTreatsDate === today ? habit.hangoutTreatsToday : 0;
  const earnedTreat = usedToday < HANGOUT_DAILY_TREAT_CAP;
  return {
    earnedTreat,
    habit: {
      ...habit,
      treats: habit.treats + (earnedTreat ? 1 : 0),
      bondXp: habit.bondXp + 2,
      hangoutTreatsDate: today,
      hangoutTreatsToday: usedToday + (earnedTreat ? 1 : 0),
      lastCaredAt: now,
      ...withWeeklyCareBump(habit, now)
    }
  };
}

export function feedCatSnack(
  habit: HabitData,
  now = Date.now()
): { habit: HabitData; gourmet: boolean } {
  const gourmet = habit.treats > 0;
  return {
    gourmet,
    habit: {
      ...habit,
      treats: gourmet ? habit.treats - 1 : habit.treats,
      bondXp: habit.bondXp + (gourmet ? 6 : 2),
      lastCaredAt: now,
      ...withWeeklyCareBump(habit, now)
    }
  };
}

export function recordBoop(habit: HabitData, now = Date.now()): HabitData {
  return {
    ...habit,
    bondXp: habit.bondXp + 1,
    lastCaredAt: now,
    ...withWeeklyCareBump(habit, now)
  };
}

export function addSmallWin(habit: HabitData, rawText: string, now = Date.now()): HabitData {
  const clean = rawText.trim().slice(0, 120);
  if (!clean) return habit;
  if (habit.smallWins.some((w) => w.toLowerCase() === clean.toLowerCase())) {
    return habit;
  }
  return {
    ...habit,
    smallWins: [clean, ...habit.smallWins].slice(0, 30),
    bondXp: habit.bondXp + 2,
    lastCaredAt: now,
    ...withWeeklyCareBump(habit, now)
  };
}

export function updateSmallWin(habit: HabitData, index: number, rawText: string): HabitData {
  const clean = rawText.trim().slice(0, 120);
  if (!clean || !Number.isInteger(index) || index < 0 || index >= habit.smallWins.length) {
    return habit;
  }
  const next = [...habit.smallWins];
  next[index] = clean;
  return { ...habit, smallWins: next };
}

export function deleteSmallWin(habit: HabitData, index: number): HabitData {
  if (!Number.isInteger(index) || index < 0 || index >= habit.smallWins.length) {
    return habit;
  }
  return {
    ...habit,
    smallWins: habit.smallWins.filter((_, i) => i !== index)
  };
}

export function recordCalmBreath(habit: HabitData, now = Date.now()): HabitData {
  return {
    ...habit,
    breathsTaken: habit.breathsTaken + 1,
    bondXp: habit.bondXp + 3,
    lastCaredAt: now,
    ...withWeeklyCareBump(habit, now)
  };
}

export function recordGiftReceived(habit: HabitData): HabitData {
  return {
    ...habit,
    giftsReceived: habit.giftsReceived + 1,
    bondXp: habit.bondXp + 1
  };
}

export function setUserFeeling(habit: HabitData, feeling: UserFeeling, now = Date.now()): HabitData {
  return {
    ...habit,
    lastFeeling: feeling,
    lastCaredAt: now
  };
}

export function setActiveToy(habit: HabitData, toy: ToyType): HabitData {
  return {
    ...habit,
    activeToy: toy
  };
}
