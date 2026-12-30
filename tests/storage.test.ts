import { describe, expect, it, vi, beforeEach } from 'vitest';
import { STORAGE_KEYS, createDefaultHabit, createDefaultSettings, weekStartKey } from '../src/shared/constants';
import { loadHabit, loadSettings, updateHabit } from '../src/shared/storage';

function makeMockChromeStorage(initial: Record<string, unknown> = {}) {
  const store = new Map<string, unknown>(Object.entries(initial));
  return {
    store,
    storage: {
      local: {
        get: vi.fn(async (key: string | string[]) => {
          if (typeof key === 'string') {
            return store.has(key) ? { [key]: structuredClone(store.get(key)) } : {};
          }
          const out: Record<string, unknown> = {};
          for (const k of key) {
            if (store.has(k)) out[k] = structuredClone(store.get(k));
          }
          return out;
        }),
        set: vi.fn(async (items: Record<string, unknown>) => {
          for (const [k, v] of Object.entries(items)) {
            store.set(k, structuredClone(v));
          }
        })
      }
    }
  };
}

describe('storage sanitization and serialization', () => {
  beforeEach(() => {
    const mock = makeMockChromeStorage();
    vi.stubGlobal('chrome', { storage: mock.storage });
  });

  it('preserves explicit showWhenIdle=false during v1 to v2 migration', async () => {
    const mock = makeMockChromeStorage({
      [STORAGE_KEYS.SETTINGS]: {
        settingsVersion: 1,
        showWhenIdle: false,
        defaultDurationMinutes: 999,
        excusePassMinutes: -4,
        soundscape: 'invalid-sound',
        searchEngine: 'unknown'
      }
    });
    vi.stubGlobal('chrome', { storage: mock.storage });

    const settings = await loadSettings();
    expect(settings.showWhenIdle).toBe(false);
    expect(settings.settingsVersion).toBe(2);
    expect(settings.defaultDurationMinutes).toBe(180);
    expect(settings.excusePassMinutes).toBe(1);
    expect(settings.soundscape).toBe('off');
    expect(settings.searchEngine).toBe('duckduckgo');
  });

  it('defaults showWhenIdle=true for v1 settings when unset and preserves newer versions', async () => {
    const mock = makeMockChromeStorage({
      [STORAGE_KEYS.SETTINGS]: { settingsVersion: 1 }
    });
    vi.stubGlobal('chrome', { storage: mock.storage });
    expect((await loadSettings()).showWhenIdle).toBe(true);

    const newerMock = makeMockChromeStorage({
      [STORAGE_KEYS.SETTINGS]: { settingsVersion: 9 }
    });
    vi.stubGlobal('chrome', { storage: newerMock.storage });
    expect((await loadSettings()).settingsVersion).toBe(9);
  });

  it('sanitizes poisoned habit fields, invalid URLs, invalid accessories, and resets weekly care', async () => {
    const badRow = Array.from({ length: 24 }, (_, i) => (i === 0 ? -5 : i === 1 ? NaN : 2));
    const mock = makeMockChromeStorage({
      [STORAGE_KEYS.HABIT]: {
        ...createDefaultHabit(),
        treats: -10,
        bondXp: Infinity,
        careActionsWeek: 14,
        careWeekStart: '2020-01-06',
        unlockedAccessories: ['none', 'scarf', 'hacked_hat'],
        hourlyDrifts: Array.from({ length: 7 }, () => badRow),
        parkedTabs: [
          { id: '1', url: 'javascript:alert(1)', title: 'bad', hostname: '', reason: '', parkedAt: 1 },
          { id: '2', url: 'https://example.com/study', title: 'Good', hostname: 'example.com', reason: 'r', parkedAt: 2 }
        ]
      }
    });
    vi.stubGlobal('chrome', { storage: mock.storage });

    const habit = await loadHabit();
    expect(habit.treats).toBe(0);
    expect(habit.bondXp).toBe(0);
    expect(habit.careActionsWeek).toBe(0);
    expect(habit.careWeekStart).toBe(weekStartKey());
    expect(habit.unlockedAccessories).toEqual(['none', 'scarf']);
    expect(habit.hourlyDrifts[0][0]).toBe(0);
    expect(habit.hourlyDrifts[0][1]).toBe(0);
    expect(habit.hourlyDrifts[0][2]).toBe(2);
    expect(habit.parkedTabs).toHaveLength(1);
    expect(habit.parkedTabs[0].url).toBe('https://example.com/study');
  });

  it('serializes concurrent updateHabit calls without losing increments', async () => {
    const mock = makeMockChromeStorage({
      [STORAGE_KEYS.HABIT]: createDefaultHabit(),
      [STORAGE_KEYS.SETTINGS]: createDefaultSettings()
    });
    vi.stubGlobal('chrome', { storage: mock.storage });

    await Promise.all(
      Array.from({ length: 10 }, () =>
        updateHabit(async (cur) => {
          await new Promise((r) => setTimeout(r, 2));
          return { ...cur, bondXp: cur.bondXp + 3 };
        })
      )
    );

    const finalHabit = await loadHabit();
    expect(finalHabit.bondXp).toBe(30);
  });
});
