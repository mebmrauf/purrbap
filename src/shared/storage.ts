import {
  ACCESSORY_COSTS,
  SETTINGS_VERSION,
  STORAGE_KEYS,
  createDefaultHabit,
  createDefaultSession,
  createDefaultSettings,
  createDefaultStats,
  createEmptyHeatmap,
  todayKey,
  weekStartKey
} from './constants';
import { clampInt, isSafeHttpUrl, sanitizeNonNegInt } from './format';
import { STICKERS, mergeEarnedStickers } from './stickers';
import type { CatAccessory, DailyStats, HabitData, InterventionStyle, ParkedTab, RoomProp, RoomTheme, SearchEngine, SessionState, Settings } from './types';

// Per-key promise queue to prevent concurrent read-modify-write clobbering
const keyLocks = new Map<string, Promise<unknown>>();

function withKeyLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const prev = keyLocks.get(key) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(task);
  keyLocks.set(key, next.finally(() => {
    if (keyLocks.get(key) === next) {
      keyLocks.delete(key);
    }
  }));
  return next;
}

const VALID_ACCESSORIES = new Set(Object.keys(ACCESSORY_COSTS) as CatAccessory[]);
const VALID_SEARCH_ENGINES = new Set<SearchEngine>(['duckduckgo', 'brave', 'bing', 'google']);
const VALID_ROOM_THEMES = new Set<RoomTheme>(['study', 'sunny', 'rainy', 'moonlit', 'garden', 'booknook']);
const VALID_ROOM_PROPS = new Set<RoomProp>(['window', 'plant', 'lamp', 'books', 'rug', 'garland']);
const VALID_STICKERS = new Set<string>(STICKERS.map((s) => s.id));

function sanitizeParkedTabs(raw: unknown): ParkedTab[] {
  if (!Array.isArray(raw)) return [];
  const out: ParkedTab[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<ParkedTab>;
    if (!isSafeHttpUrl(rec.url)) continue;
    out.push({
      id: typeof rec.id === 'string' && rec.id.length <= 40 ? rec.id : `${Date.now().toString(36)}-${out.length}`,
      url: rec.url,
      title: (typeof rec.title === 'string' ? rec.title : rec.hostname || rec.url).slice(0, 120),
      hostname: (typeof rec.hostname === 'string' ? rec.hostname : '').slice(0, 120),
      reason: (typeof rec.reason === 'string' ? rec.reason : '').slice(0, 120),
      parkedAt: sanitizeNonNegInt(rec.parkedAt, Date.now(), 9_999_999_999_999)
    });
    if (out.length >= 25) break;
  }
  return out;
}

export async function loadSession(): Promise<SessionState> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.SESSION);
  const stored = data[STORAGE_KEYS.SESSION] as Partial<SessionState> | undefined;
  const defaults = createDefaultSession();
  if (!stored || typeof stored !== 'object') return defaults;
  return {
    ...defaults,
    ...stored,
    durationMinutes: clampInt(stored.durationMinutes, 1, 180, defaults.durationMinutes),
    breakMinutes: clampInt(stored.breakMinutes, 1, 60, defaults.breakMinutes),
    endsAt: typeof stored.endsAt === 'number' && Number.isFinite(stored.endsAt) ? stored.endsAt : null,
    pausedRemainingMs:
      typeof stored.pausedRemainingMs === 'number' && Number.isFinite(stored.pausedRemainingMs) && stored.pausedRemainingMs >= 0
        ? stored.pausedRemainingMs
        : null,
    recentChain: Array.isArray(stored.recentChain) ? stored.recentChain.slice(-8) : []
  };
}

export async function saveSession(session: SessionState): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.SESSION]: session });
}

export function updateSession(updater: (current: SessionState) => SessionState | Promise<SessionState>): Promise<SessionState> {
  return withKeyLock(STORAGE_KEYS.SESSION, async () => {
    const current = await loadSession();
    const next = await updater(current);
    await saveSession(next);
    return next;
  });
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

  const rawSearch = stored?.searchEngine as SearchEngine | undefined;
  const searchEngine: SearchEngine = rawSearch && VALID_SEARCH_ENGINES.has(rawSearch) ? rawSearch : defaults.searchEngine;

  const rawRoomTheme = stored?.roomTheme as RoomTheme | undefined;
  const roomTheme: RoomTheme = rawRoomTheme && VALID_ROOM_THEMES.has(rawRoomTheme) ? rawRoomTheme : defaults.roomTheme;

  const roomProps: RoomProp[] = Array.isArray(stored?.roomProps)
    ? Array.from(new Set(stored.roomProps.filter((p): p is RoomProp => typeof p === 'string' && VALID_ROOM_PROPS.has(p as RoomProp))))
    : defaults.roomProps;

  const rawIntervention = stored?.interventionStyle as InterventionStyle | undefined;
  const interventionStyle: InterventionStyle = rawIntervention === 'gentle' || rawIntervention === 'swat' ? rawIntervention : defaults.interventionStyle;

  const rawVersion = typeof stored?.settingsVersion === 'number' && Number.isFinite(stored.settingsVersion)
    ? stored.settingsVersion
    : 1;
  const needsCompanionMigration = rawVersion < SETTINGS_VERSION;
  const preservedVersion = Math.max(SETTINGS_VERSION, rawVersion);

  const merged: Settings = {
    ...defaults,
    ...(stored ?? {}),
    settingsVersion: preservedVersion,
    // Respect explicit false from v1 users; only default undefined to true
    showWhenIdle: needsCompanionMigration
      ? (stored?.showWhenIdle === undefined ? true : Boolean(stored.showWhenIdle))
      : (stored?.showWhenIdle ?? defaults.showWhenIdle),
    companionPaused: Boolean(stored?.companionPaused),
    wellnessNudgesEnabled: stored?.wellnessNudgesEnabled ?? defaults.wellnessNudgesEnabled,
    partnerCatEnabled: stored?.partnerCatEnabled ?? defaults.partnerCatEnabled,
    roamingEnabled: stored?.roamingEnabled ?? defaults.roamingEnabled,
    defaultDurationMinutes: clampInt(stored?.defaultDurationMinutes, 1, 180, defaults.defaultDurationMinutes),
    defaultBreakMinutes: clampInt(stored?.defaultBreakMinutes, 1, 60, defaults.defaultBreakMinutes),
    excusePassMinutes: clampInt(stored?.excusePassMinutes, 1, 15, defaults.excusePassMinutes),
    soundEnabled: stored?.soundEnabled ?? defaults.soundEnabled,
    quietMode: Boolean(stored?.quietMode),
    sfxVolume:
      typeof stored?.sfxVolume === 'number' && Number.isFinite(stored.sfxVolume)
        ? Math.max(0, Math.min(1, stored.sfxVolume))
        : defaults.sfxVolume,
    soundscape,
    soundscapeVolume:
      typeof stored?.soundscapeVolume === 'number' && Number.isFinite(stored.soundscapeVolume)
        ? Math.max(0, Math.min(1, stored.soundscapeVolume))
        : defaults.soundscapeVolume,
    typingSound,
    searchEngine,
    roomTheme,
    roomProps,
    showRoomOnPages: stored?.showRoomOnPages ?? defaults.showRoomOnPages,
    interventionStyle,
    catName: typeof stored?.catName === 'string' ? stored.catName.trim().slice(0, 24) : '',
    customAllowHosts: Array.isArray(stored?.customAllowHosts)
      ? stored.customAllowHosts.filter((h): h is string => typeof h === 'string').slice(0, 200)
      : [],
    customBlockHosts: Array.isArray(stored?.customBlockHosts)
      ? stored.customBlockHosts.filter((h): h is string => typeof h === 'string').slice(0, 200)
      : [],
    catPosition: {
      right: clampInt(stored?.catPosition?.right, 8, 4000, defaults.catPosition.right),
      bottom: clampInt(stored?.catPosition?.bottom, 8, 4000, defaults.catPosition.bottom)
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

export function updateSettings(updater: (current: Settings) => Settings | Promise<Settings>): Promise<Settings> {
  return withKeyLock(STORAGE_KEYS.SETTINGS, async () => {
    const current = await loadSettings();
    const next = await updater(current);
    await saveSettings(next);
    return next;
  });
}

export async function loadStats(): Promise<DailyStats> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.STATS);
  const stored = data[STORAGE_KEYS.STATS] as DailyStats | undefined;
  const today = todayKey();
  if (!stored || stored.date !== today) {
    return createDefaultStats();
  }
  const cleanBaps: Record<string, number> = {};
  if (stored.bapsByHost && typeof stored.bapsByHost === 'object') {
    for (const [host, count] of Object.entries(stored.bapsByHost)) {
      cleanBaps[host.slice(0, 120)] = sanitizeNonNegInt(count, 0, 100_000);
    }
  }
  return {
    date: today,
    tabsBapped: sanitizeNonNegInt(stored.tabsBapped, 0, 100_000),
    warningsShown: sanitizeNonNegInt(stored.warningsShown, 0, 100_000),
    excusesGranted: sanitizeNonNegInt(stored.excusesGranted, 0, 100_000),
    focusMinutes: sanitizeNonNegInt(stored.focusMinutes, 0, 10_000),
    bestStreakMinutes: sanitizeNonNegInt(stored.bestStreakMinutes, 0, 1_000),
    bapsByHost: cleanBaps
  };
}

export async function saveStats(stats: DailyStats): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.STATS]: stats });
}

export function updateStats(updater: (current: DailyStats) => DailyStats | Promise<DailyStats>): Promise<DailyStats> {
  return withKeyLock(STORAGE_KEYS.STATS, async () => {
    const current = await loadStats();
    const next = await updater(current);
    await saveStats(next);
    return next;
  });
}

export async function loadHabit(): Promise<HabitData> {
  const data = await chrome.storage.local.get(STORAGE_KEYS.HABIT);
  const stored = data[STORAGE_KEYS.HABIT] as Partial<HabitData> | undefined;
  const defaults = createDefaultHabit();
  const matrix =
    Array.isArray(stored?.hourlyDrifts) && stored.hourlyDrifts.length === 7
      ? stored.hourlyDrifts.map((row) =>
          Array.isArray(row) && row.length === 24
            ? row.map((cell) => sanitizeNonNegInt(cell, 0, 100_000))
            : Array.from({ length: 24 }, () => 0)
        )
      : createEmptyHeatmap();

  const currentWeek = weekStartKey();
  const storedWeek = typeof stored?.careWeekStart === 'string' ? stored.careWeekStart : currentWeek;
  const careActionsWeek = storedWeek === currentWeek
    ? sanitizeNonNegInt(stored?.careActionsWeek, 0, 100_000)
    : 0;

  const unlockedSet = new Set<CatAccessory>(['none']);
  if (Array.isArray(stored?.unlockedAccessories)) {
    for (const acc of stored.unlockedAccessories) {
      if (typeof acc === 'string' && VALID_ACCESSORIES.has(acc as CatAccessory)) {
        unlockedSet.add(acc as CatAccessory);
      }
    }
  }

  return {
    hourlyDrifts: matrix,
    treats: sanitizeNonNegInt(stored?.treats, defaults.treats, 1_000_000),
    bondXp: sanitizeNonNegInt(stored?.bondXp, defaults.bondXp, 10_000_000),
    unlockedAccessories: Array.from(unlockedSet),
    parkedTabs: sanitizeParkedTabs(stored?.parkedTabs),
    streakDays: sanitizeNonNegInt(stored?.streakDays, defaults.streakDays, 100_000),
    lastCheckInDate: typeof stored?.lastCheckInDate === 'string' ? stored.lastCheckInDate : defaults.lastCheckInDate,
    hangoutTreatsDate: typeof stored?.hangoutTreatsDate === 'string' ? stored.hangoutTreatsDate : defaults.hangoutTreatsDate,
    hangoutTreatsToday: sanitizeNonNegInt(stored?.hangoutTreatsToday, defaults.hangoutTreatsToday, 1_000),
    lastCaredAt:
      typeof stored?.lastCaredAt === 'number' && Number.isFinite(stored.lastCaredAt) && stored.lastCaredAt >= 0
        ? stored.lastCaredAt
        : undefined,
    smallWins: Array.isArray(stored?.smallWins)
      ? stored.smallWins.filter((s): s is string => typeof s === 'string').map((s) => s.slice(0, 120)).slice(0, 30)
      : [],
    breathsTaken: sanitizeNonNegInt(stored?.breathsTaken, 0, 1_000_000),
    giftsReceived: sanitizeNonNegInt(stored?.giftsReceived, 0, 1_000_000),
    careActionsWeek,
    careWeekStart: currentWeek,
    lastFeeling:
      stored?.lastFeeling === 'good' ||
      stored?.lastFeeling === 'tired' ||
      stored?.lastFeeling === 'stressed' ||
      stored?.lastFeeling === 'low'
        ? stored.lastFeeling
        : undefined,
    activeToy:
      stored?.activeToy === 'butterfly' || stored?.activeToy === 'feather' || stored?.activeToy === 'yarn'
        ? stored.activeToy
        : 'yarn',
    earnedStickers: Array.from(
      new Set([
        'first-hello',
        ...(Array.isArray(stored?.earnedStickers)
          ? stored.earnedStickers.filter((id): id is string => typeof id === 'string' && VALID_STICKERS.has(id))
          : [])
      ])
    ),
    totalFocusMinutes: sanitizeNonNegInt(stored?.totalFocusMinutes, 0, 1_000_000)
  };
}

export async function saveHabit(habit: HabitData): Promise<void> {
  const nextHabit: HabitData = {
    ...habit,
    earnedStickers: mergeEarnedStickers(habit)
  };
  await chrome.storage.local.set({ [STORAGE_KEYS.HABIT]: nextHabit });
}

export function updateHabit(updater: (current: HabitData) => HabitData | Promise<HabitData>): Promise<HabitData> {
  return withKeyLock(STORAGE_KEYS.HABIT, async () => {
    const current = await loadHabit();
    const next = await updater(current);
    await saveHabit(next);
    return next;
  });
}
