import {
  SETTINGS_VERSION,
  STORAGE_KEYS,
  createDefaultHabit,
  createDefaultSession,
  createDefaultSettings,
  createDefaultStats,
  createEmptyHeatmap,
  todayKey
} from './constants';
import type { DailyStats, HabitData, SessionState, Settings } from './types';

export async function loadSession(): Promise<SessionState> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.SESSION);
  const stored = data[STORAGE_KEYS.SESSION] as Partial<SessionState> | undefined;
  return { ...createDefaultSession(), ...(stored ?? {}) };
}

export async function saveSession(session: SessionState): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.SESSION]: session });
}

export async function loadSettings(): Promise<Settings> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
  const stored = data[STORAGE_KEYS.SETTINGS] as Partial<Settings> | undefined;
  const defaults = createDefaultSettings();
  const rawSound = stored?.soundscape as string | undefined;
  const soundscape =
    rawSound === 'rain' ||
    rawSound === 'brown' ||
    rawSound === 'breeze' ||
    rawSound === 'fireplace' ||
    rawSound === 'night' ||
    rawSound === 'off'
      ? rawSound
      : 'off';

  const rawTyping = stored?.typingSound as string | undefined;
  const typingSound =
    rawTyping === 'thock' || rawTyping === 'typewriter' || rawTyping === 'marimba' || rawTyping === 'off'
      ? rawTyping
      : 'thock';

  const rawVersion = typeof stored?.settingsVersion === 'number' ? stored.settingsVersion : 1;
  const needsCompanionMigration = rawVersion < SETTINGS_VERSION;

  const merged: Settings = {
    ...defaults,
    ...(stored ?? {}),
    settingsVersion: SETTINGS_VERSION,
    showWhenIdle: needsCompanionMigration ? true : (stored?.showWhenIdle ?? defaults.showWhenIdle),
    wellnessNudgesEnabled: stored?.wellnessNudgesEnabled ?? defaults.wellnessNudgesEnabled,
    soundscape,
    typingSound,
    catPosition: {
      ...defaults.catPosition,
      ...(stored?.catPosition ?? {})
    },
    semanticAi: {
      ...defaults.semanticAi,
      ...(stored?.semanticAi ?? {})
    }
  };

  if (needsCompanionMigration && stored) {
    await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: merged });
  }

  return merged;
}

export async function saveSettings(settings: Settings): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: settings });
}

export async function loadStats(): Promise<DailyStats> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.STATS);
  const stored = data[STORAGE_KEYS.STATS] as DailyStats | undefined;
  const today = todayKey();
  if (!stored || stored.date !== today) {
    return createDefaultStats();
  }
  return {
    ...createDefaultStats(),
    ...stored,
    bapsByHost: { ...(stored.bapsByHost ?? {}) }
  };
}

export async function saveStats(stats: DailyStats): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.STATS]: stats });
}

export async function loadHabit(): Promise<HabitData> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.HABIT);
  const stored = data[STORAGE_KEYS.HABIT] as Partial<HabitData> | undefined;
  const defaults = createDefaultHabit();
  const matrix =
    Array.isArray(stored?.hourlyDrifts) && stored.hourlyDrifts.length === 7
      ? stored.hourlyDrifts.map((row) =>
          Array.isArray(row) && row.length === 24 ? row : Array.from({ length: 24 }, () => 0)
        )
      : createEmptyHeatmap();

  return {
    hourlyDrifts: matrix,
    treats: typeof stored?.treats === 'number' ? stored.treats : defaults.treats,
    bondXp: typeof stored?.bondXp === 'number' ? stored.bondXp : defaults.bondXp,
    unlockedAccessories: Array.isArray(stored?.unlockedAccessories)
      ? Array.from(new Set(['none', ...stored.unlockedAccessories]))
      : defaults.unlockedAccessories,
    parkedTabs: Array.isArray(stored?.parkedTabs) ? stored.parkedTabs : defaults.parkedTabs,
    streakDays: typeof stored?.streakDays === 'number' ? stored.streakDays : defaults.streakDays,
    lastCheckInDate: typeof stored?.lastCheckInDate === 'string' ? stored.lastCheckInDate : defaults.lastCheckInDate,
    hangoutTreatsDate: typeof stored?.hangoutTreatsDate === 'string' ? stored.hangoutTreatsDate : defaults.hangoutTreatsDate,
    hangoutTreatsToday: typeof stored?.hangoutTreatsToday === 'number' ? stored.hangoutTreatsToday : defaults.hangoutTreatsToday,
    lastCaredAt: typeof stored?.lastCaredAt === 'number' ? stored.lastCaredAt : undefined
  };
}

export async function saveHabit(habit: HabitData): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.HABIT]: habit });
}
