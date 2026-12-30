import {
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
    rawSound === 'rain' || rawSound === 'brown' || rawSound === 'breeze' || rawSound === 'off'
      ? rawSound
      : 'off';

  return {
    ...defaults,
    ...(stored ?? {}),
    soundscape,
    catPosition: {
      ...defaults.catPosition,
      ...(stored?.catPosition ?? {})
    },
    semanticAi: {
      ...defaults.semanticAi,
      ...(stored?.semanticAi ?? {})
    }
  };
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
    parkedTabs: Array.isArray(stored?.parkedTabs) ? stored.parkedTabs : defaults.parkedTabs
  };
}

export async function saveHabit(habit: HabitData): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.HABIT]: habit });
}
