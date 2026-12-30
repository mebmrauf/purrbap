import {
  ACCESSORY_COSTS,
  ALARM_EXCUSE_PREFIX,
  ALARM_OFFSCREEN_IDLE,
  ALARM_SESSION_END,
  ALARM_WELLNESS,
  STRICTNESS_CONFIG,
  WELLNESS_INTERVAL_MINUTES,
  createDefaultStats
} from '../shared/constants';
import { getGiftLine, pickCompanionLine, pickRandomGift } from '../shared/companion';
import { clampInt, isSafeHttpUrl, stripUrlForPrivacy } from '../shared/format';
import { isLikelyDistractionTab, suggestGoalFromTab } from '../shared/goal-suggester';
import { hostMatches, normalizeHost } from '../shared/hash';
import {
  loadHabit,
  loadSession,
  loadSettings,
  loadStats,
  saveHabit,
  saveSession,
  saveSettings,
  saveStats,
  updateHabit,
  updateSession,
  updateSettings,
  updateStats
} from '../shared/storage';
import type {
  CatMood,
  OverlayActionMessage,
  OverlayPushMessage,
  PageMeta,
  PurrBapSnapshot,
  RoomProp,
  RoomTheme,
  RuntimeRequest,
  SearchEngine,
  SessionState,
  Settings,
  ToyType
} from '../shared/types';
import { evaluateRabbitHoleDrift } from './classifier/drift-detector';
import { evaluateExcuseLocally } from './classifier/excuse-scorer';
import { isGeminiNanoAvailable, judgeExcuseWithGeminiNano } from './classifier/gemini-nano';
import { classifyPage, clearSemanticCache } from './classifier/pipeline';
import { offscreenManager } from './offscreen-manager';
import {
  addParkedTab,
  addSmallWin,
  advanceSessionPhase,
  applyDailyCheckIn,
  awardHangoutInteraction,
  awardTreats,
  deleteSmallWin,
  feedCatSnack,
  grantExcusePass,
  pauseFocusSession,
  recordBapStats,
  recordBoop,
  recordCalmBreath,
  recordGiftReceived,
  recordHabitDrift,
  recordStrikeAndCheckLock,
  resumeFocusSession,
  setActiveToy,
  setUserFeeling,
  startFocusSession,
  stopFocusSession,
  updateSmallWin
} from './state-machine';
import { executeSafeTabSwat } from './tab-actions';

// Explicit allowlist of messages permitted from content scripts (sender.tab !== undefined)
const CONTENT_SCRIPT_ALLOWED = new Set<RuntimeRequest['type']>([
  'GET_SNAPSHOT',
  'PAGE_META',
  'USER_REQUEST_EXCUSE',
  'USER_PARK_TAB',
  'USER_CLOSE_CURRENT_TAB',
  'WARNING_TIMEOUT',
  'SWAT_ANIMATION_DONE',
  'STARE_DONE',
  'PET_CAT',
  'PLAY_YARN',
  'FEED_CAT',
  'BOOP_CAT',
  'LOG_BREATH',
  'SAVE_CAT_POSITION',
  'SET_CAT_MINIMIZED'
]);

const VALID_BREEDS = new Set(['calico', 'persian', 'deshi', 'tuxedo', 'orange']);
const VALID_PERSONAS = new Set(['female', 'male', 'classic']);
const VALID_ACCESSORIES = new Set(Object.keys(ACCESSORY_COSTS));
const VALID_LANGS = new Set(['en', 'banglish', 'bn']);
const VALID_STRICTNESS = new Set(['chill', 'balanced', 'strict']);
const VALID_INTERVENTIONS = new Set(['gentle', 'swat']);
const VALID_SOUNDSCAPES = new Set(['off', 'rain', 'brown', 'breeze', 'fireplace', 'night']);
const VALID_TYPING_SOUNDS = new Set(['thock', 'typewriter', 'marimba', 'off']);
const VALID_SEARCH_ENGINES = new Set<SearchEngine>(['duckduckgo', 'brave', 'bing', 'google']);
const VALID_ROOM_THEMES = new Set<RoomTheme>(['study', 'sunny', 'rainy', 'moonlit', 'garden', 'booknook']);
const VALID_ROOM_PROPS = new Set<RoomProp>(['window', 'plant', 'lamp', 'books', 'rug', 'garland']);
const VALID_TOYS = new Set<ToyType>(['yarn', 'butterfly', 'feather']);
const VALID_FEELINGS = new Set(['good', 'tired', 'stressed', 'low']);

async function safeSendToTab(
  tabId: number,
  message: OverlayPushMessage | OverlayActionMessage
): Promise<{ ok?: boolean; soundRunning?: boolean } | null> {
  try {
    return (await chrome.tabs.sendMessage(tabId, message)) as { ok?: boolean; soundRunning?: boolean } | null;
  } catch {
    // Content script may not be injected on internal or discarded tabs
    return null;
  }
}

function scheduleWellnessAlarm(settings: Settings): void {
  chrome.alarms.clear(ALARM_WELLNESS);
  if (settings.wellnessNudgesEnabled) {
    chrome.alarms.create(ALARM_WELLNESS, {
      delayInMinutes: WELLNESS_INTERVAL_MINUTES,
      periodInMinutes: WELLNESS_INTERVAL_MINUTES
    });
  }
}

async function clearExcuseAlarms(): Promise<void> {
  const alarms = await chrome.alarms.getAll();
  await Promise.all(
    alarms
      .filter((a) => a.name.startsWith(ALARM_EXCUSE_PREFIX))
      .map((a) => chrome.alarms.clear(a.name))
  );
}

function defaultMoodForSession(session: SessionState): CatMood {
  if (session.phase === 'break') return 'break';
  return 'studying';
}

function buildBaseOverlay(
  session: SessionState,
  settings: Settings,
  mood: CatMood,
  activeToy?: ToyType
): OverlayPushMessage {
  return {
    type: 'OVERLAY_UPDATE',
    phase: session.phase,
    mood: settings.catMinimized && mood === 'studying' ? 'minimized' : mood,
    breed: settings.catBreed,
    persona: settings.catPersona,
    accessory: settings.catAccessory,
    catName: settings.catName,
    companionLang: settings.companionLang,
    showWhenIdle: settings.showWhenIdle,
    companionPaused: settings.companionPaused,
    partnerCatEnabled: settings.partnerCatEnabled,
    roamingEnabled: settings.roamingEnabled,
    focusLensEnabled: settings.focusLensEnabled,
    goal: session.goal,
    endsAt: session.endsAt,
    pausedRemainingMs: session.pausedRemainingMs,
    minimized: settings.catMinimized,
    position: settings.catPosition,
    soundEnabled: settings.soundEnabled,
    quietMode: settings.quietMode,
    sfxVolume: settings.sfxVolume,
    typingSound: settings.typingSound,
    soundscape: settings.soundscape,
    roomTheme: settings.roomTheme,
    roomProps: settings.roomProps,
    showRoomOnPages: settings.showRoomOnPages,
    interventionStyle: settings.interventionStyle,
    activeToy
  };
}

async function broadcastOverlay(session: SessionState, settings: Settings, activeToy?: ToyType): Promise<void> {
  const toy = activeToy ?? (await loadHabit()).activeToy;
  const tabs = await chrome.tabs.query({});
  const mood = defaultMoodForSession(session);
  const payload = buildBaseOverlay(session, settings, mood, toy);
  await Promise.all(
    tabs
      .filter((t) => t.id !== undefined)
      .map((t) => safeSendToTab(t.id!, payload))
  );
}

async function getActiveTab(): Promise<chrome.tabs.Tab | null> {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0] ?? null;
}

const recentFlagByTab = new Map<number, { url: string; at: number }>();

function sanitizePageMeta(raw: PageMeta): PageMeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const hostname = typeof raw.hostname === 'string' ? raw.hostname.slice(0, 200) : '';
  const pathname = typeof raw.pathname === 'string' ? raw.pathname.slice(0, 500) : '/';
  const rawUrl = typeof raw.url === 'string' ? raw.url.slice(0, 2048) : '';
  return {
    url: rawUrl,
    hostname,
    pathname,
    title: typeof raw.title === 'string' ? raw.title.slice(0, 160) : '',
    heading: typeof raw.heading === 'string' ? raw.heading.slice(0, 160) : '',
    description: typeof raw.description === 'string' ? raw.description.slice(0, 220) : '',
    siteContext: {
      platform: raw.siteContext?.platform ?? 'general',
      section: typeof raw.siteContext?.section === 'string' ? raw.siteContext.section.slice(0, 40) : undefined,
      channel: typeof raw.siteContext?.channel === 'string' ? raw.siteContext.channel.slice(0, 100) : undefined,
      subreddit: typeof raw.siteContext?.subreddit === 'string' ? raw.siteContext.subreddit.slice(0, 60) : undefined
    }
  };
}

function sanitizeSettingsPatch(rawPatch: unknown): Partial<Settings> {
  if (!rawPatch || typeof rawPatch !== 'object') return {};
  const p = rawPatch as Record<string, unknown>;
  const out: Partial<Settings> = {};

  if (typeof p.strictness === 'string' && VALID_STRICTNESS.has(p.strictness)) {
    out.strictness = p.strictness as Settings['strictness'];
  }
  if (typeof p.interventionStyle === 'string' && VALID_INTERVENTIONS.has(p.interventionStyle)) {
    out.interventionStyle = p.interventionStyle as Settings['interventionStyle'];
  }
  if (typeof p.soundEnabled === 'boolean') out.soundEnabled = p.soundEnabled;
  if (typeof p.quietMode === 'boolean') out.quietMode = p.quietMode;
  if (typeof p.sfxVolume === 'number' && Number.isFinite(p.sfxVolume)) {
    out.sfxVolume = Math.max(0, Math.min(1, p.sfxVolume));
  }
  if (typeof p.typingSound === 'string' && VALID_TYPING_SOUNDS.has(p.typingSound)) {
    out.typingSound = p.typingSound as Settings['typingSound'];
  }
  if (typeof p.showRoomOnPages === 'boolean') out.showRoomOnPages = p.showRoomOnPages;
  if (typeof p.showWhenIdle === 'boolean') out.showWhenIdle = p.showWhenIdle;
  if (typeof p.companionPaused === 'boolean') out.companionPaused = p.companionPaused;
  if (typeof p.wellnessNudgesEnabled === 'boolean') out.wellnessNudgesEnabled = p.wellnessNudgesEnabled;
  if (typeof p.partnerCatEnabled === 'boolean') out.partnerCatEnabled = p.partnerCatEnabled;
  if (typeof p.roamingEnabled === 'boolean') out.roamingEnabled = p.roamingEnabled;
  if (typeof p.catMinimized === 'boolean') out.catMinimized = p.catMinimized;
  if (typeof p.catBreed === 'string' && VALID_BREEDS.has(p.catBreed)) {
    out.catBreed = p.catBreed as Settings['catBreed'];
  }
  if (typeof p.catPersona === 'string' && VALID_PERSONAS.has(p.catPersona)) {
    out.catPersona = p.catPersona as Settings['catPersona'];
  }
  if (typeof p.catAccessory === 'string' && VALID_ACCESSORIES.has(p.catAccessory)) {
    out.catAccessory = p.catAccessory as Settings['catAccessory'];
  }
  if (typeof p.catName === 'string') out.catName = p.catName.trim().slice(0, 24);
  if (typeof p.companionLang === 'string' && VALID_LANGS.has(p.companionLang)) {
    out.companionLang = p.companionLang as Settings['companionLang'];
  }
  if (typeof p.focusLensEnabled === 'boolean') out.focusLensEnabled = p.focusLensEnabled;
  if (typeof p.geminiNanoEnabled === 'boolean') out.geminiNanoEnabled = p.geminiNanoEnabled;
  if (typeof p.autoPauseOnBlur === 'boolean') out.autoPauseOnBlur = p.autoPauseOnBlur;
  if (typeof p.respectPinnedTabs === 'boolean') out.respectPinnedTabs = p.respectPinnedTabs;
  if (typeof p.soundscape === 'string' && VALID_SOUNDSCAPES.has(p.soundscape)) {
    out.soundscape = p.soundscape as Settings['soundscape'];
  }
  if (typeof p.soundscapeVolume === 'number' && Number.isFinite(p.soundscapeVolume)) {
    out.soundscapeVolume = Math.max(0, Math.min(1, p.soundscapeVolume));
  }
  if (typeof p.searchEngine === 'string' && VALID_SEARCH_ENGINES.has(p.searchEngine as SearchEngine)) {
    out.searchEngine = p.searchEngine as SearchEngine;
  }
  if (typeof p.roomTheme === 'string' && VALID_ROOM_THEMES.has(p.roomTheme as RoomTheme)) {
    out.roomTheme = p.roomTheme as RoomTheme;
  }
  if (Array.isArray(p.roomProps)) {
    out.roomProps = Array.from(
      new Set(p.roomProps.filter((x): x is RoomProp => typeof x === 'string' && VALID_ROOM_PROPS.has(x as RoomProp)))
    );
  }
  if (Array.isArray(p.customAllowHosts)) {
    out.customAllowHosts = Array.from(
      new Set(p.customAllowHosts.filter((s): s is string => typeof s === 'string').map((s) => normalizeHost(s)).filter(Boolean))
    ).slice(0, 200);
  }
  if (Array.isArray(p.customBlockHosts)) {
    out.customBlockHosts = Array.from(
      new Set(p.customBlockHosts.filter((s): s is string => typeof s === 'string').map((s) => normalizeHost(s)).filter(Boolean))
    ).slice(0, 200);
  }
  if (p.defaultDurationMinutes !== undefined) {
    out.defaultDurationMinutes = clampInt(p.defaultDurationMinutes, 1, 180, 50);
  }
  if (p.defaultBreakMinutes !== undefined) {
    out.defaultBreakMinutes = clampInt(p.defaultBreakMinutes, 1, 60, 10);
  }
  if (p.excusePassMinutes !== undefined) {
    out.excusePassMinutes = clampInt(p.excusePassMinutes, 1, 15, 2);
  }
  if (p.catPosition && typeof p.catPosition === 'object') {
    const pos = p.catPosition as Record<string, unknown>;
    out.catPosition = {
      right: clampInt(pos.right, 8, 4000, 24),
      bottom: clampInt(pos.bottom, 8, 4000, 24)
    };
  }
  if (p.semanticAi && typeof p.semanticAi === 'object') {
    const ai = p.semanticAi as Record<string, unknown>;
    if (typeof ai.enabled === 'boolean') {
      out.semanticAi = { enabled: ai.enabled } as Settings['semanticAi'];
    }
  }
  return out;
}

async function handlePageMeta(rawMeta: PageMeta, tabId: number): Promise<void> {
  const meta = sanitizePageMeta(rawMeta);
  if (!meta) return;

  const [initialSession, settings, habit] = await Promise.all([
    loadSession(),
    loadSettings(),
    loadHabit()
  ]);

  if (settings.companionPaused || initialSession.phase !== 'studying' || initialSession.pausedRemainingMs !== null) {
    await safeSendToTab(
      tabId,
      buildBaseOverlay(initialSession, settings, defaultMoodForSession(initialSession), habit.activeToy)
    );
    return;
  }

  if (initialSession.pendingStareTabId === tabId) {
    const stareReason = initialSession.pendingStareReason ?? 'Back to studying';
    const nextSession = await updateSession((cur) =>
      cur.pendingStareTabId === tabId
        ? { ...cur, pendingStareTabId: null, pendingStareReason: null }
        : cur
    );
    await safeSendToTab(tabId, {
      ...buildBaseOverlay(nextSession, settings, 'staring', habit.activeToy),
      stareReason
    });
    return;
  }

  const host = normalizeHost(meta.hostname);
  const now = Date.now();
  const activePass = initialSession.excusePasses[host];
  if (activePass && activePass.expiresAt > now) {
    await safeSendToTab(tabId, {
      ...buildBaseOverlay(initialSession, settings, 'excuse', habit.activeToy),
      excuse: { hostname: host, expiresAt: activePass.expiresAt }
    });
    return;
  }

  const verdict = await classifyPage(meta, initialSession, settings);

  // Track rolling navigation chain to detect multi-hop rabbit-hole drift
  const drift = evaluateRabbitHoleDrift(
    initialSession.recentChain,
    meta,
    verdict.studyScore,
    verdict.distractionRisk,
    now
  );

  if (verdict.action === 'allow' && !drift.isRabbitHole) {
    recentFlagByTab.delete(tabId);
    const safeUrl = stripUrlForPrivacy(meta.url);
    const updatedSession = await updateSession((cur) => {
      if (cur.phase !== 'studying') return cur;
      return {
        ...cur,
        recentChain: evaluateRabbitHoleDrift(cur.recentChain, meta, verdict.studyScore, verdict.distractionRisk, now).updatedChain,
        lastStudyTabId: tabId,
        lastStudyUrl: safeUrl
      };
    });
    await safeSendToTab(tabId, buildBaseOverlay(updatedSession, settings, 'studying', habit.activeToy));
    return;
  }

  const effectiveAction = drift.isRabbitHole && verdict.action === 'allow' ? 'warn' : verdict.action;
  const effectiveReason = drift.isRabbitHole
    ? `Drifted away from ${drift.anchorTitle || 'your study tab'}`
    : verdict.reason;

  const prevFlag = recentFlagByTab.get(tabId);
  if (effectiveAction === 'warn' && prevFlag && prevFlag.url === meta.url && now - prevFlag.at < 15000) {
    return;
  }
  recentFlagByTab.set(tabId, { url: meta.url, at: now });

  let strike = 1;
  let locked = false;
  const updatedSession = await updateSession((cur) => {
    if (cur.phase !== 'studying') return cur;
    const withChain = {
      ...cur,
      recentChain: evaluateRabbitHoleDrift(cur.recentChain, meta, verdict.studyScore, verdict.distractionRisk, now).updatedChain
    };
    const striked = recordStrikeAndCheckLock(withChain, host, settings, now);
    strike = striked.strike;
    locked = striked.locked;
    return striked.session;
  });

  await updateHabit((cur) => recordHabitDrift(cur, now));

  if (effectiveAction === 'swat' && settings.interventionStyle !== 'gentle') {
    await safeSendToTab(tabId, {
      ...buildBaseOverlay(updatedSession, settings, 'swatting', habit.activeToy),
      warning: {
        reason: effectiveReason,
        countdownSeconds: 0,
        strike,
        allowExcuse: false,
        requireGoalTyping: false,
        excuseMinutes: settings.excusePassMinutes,
        hostname: host,
        url: meta.url,
        title: meta.title,
        isRabbitHole: drift.isRabbitHole
      }
    });
    return;
  }

  await updateStats((cur) => ({ ...cur, warningsShown: cur.warningsShown + 1 }));
  const cfg = STRICTNESS_CONFIG[settings.strictness];
  await safeSendToTab(tabId, {
    ...buildBaseOverlay(updatedSession, settings, 'warning', habit.activeToy),
    warning: {
      reason: effectiveReason,
      countdownSeconds: cfg.warningSeconds,
      strike,
      allowExcuse: !locked,
      requireGoalTyping: strike >= 2,
      excuseMinutes: settings.excusePassMinutes,
      hostname: host,
      url: meta.url,
      title: meta.title,
      isRabbitHole: drift.isRabbitHole
    }
  });
}

async function performSwat(
  tabId: number,
  hostname: string,
  reason: string,
  url?: string,
  title?: string,
  parkFirst = false
): Promise<void> {
  const [sessionBefore, settings] = await Promise.all([loadSession(), loadSettings()]);
  const cleanHost = normalizeHost(hostname);
  const shouldPark = Boolean(url) && (parkFirst || (sessionBefore.strikesByHost[cleanHost] ?? 0) >= 3);

  const habitAfter = await updateHabit((cur) => {
    let next = cur;
    if (shouldPark && url) {
      next = addParkedTab(next, { url, title: title || cleanHost, hostname: cleanHost, reason });
    }
    next = awardTreats(next, 1);
    return { ...next, bondXp: next.bondXp + 2 };
  });

  const result = await executeSafeTabSwat(tabId, reason, sessionBefore, settings);
  await updateStats((cur) => recordBapStats(cur, cleanHost));

  const stareText = parkFirst
    ? `Parked ${cleanHost || 'tab'} for your break`
    : `Closed ${cleanHost || 'distraction'}`;

  const nextSession = await updateSession((cur) => ({
    ...cur,
    pendingStareTabId: result.redirectedInstead ? null : result.switchedToTabId,
    pendingStareReason: result.redirectedInstead ? null : stareText
  }));

  if (!result.redirectedInstead && result.switchedToTabId !== null) {
    await safeSendToTab(result.switchedToTabId, {
      ...buildBaseOverlay(nextSession, settings, 'staring', habitAfter.activeToy),
      stareReason: stareText
    });
  }
}

function scheduleSessionAlarm(session: SessionState): void {
  chrome.alarms.clear(ALARM_SESSION_END);
  if (session.endsAt !== null && session.phase !== 'idle') {
    chrome.alarms.create(ALARM_SESSION_END, { when: session.endsAt });
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const [session, settings, stats, habit] = await Promise.all([
    loadSession(),
    loadSettings(),
    loadStats(),
    loadHabit()
  ]);
  const check = applyDailyCheckIn(habit);
  await Promise.all([
    saveSession(session),
    saveSettings(settings),
    saveStats(stats),
    saveHabit(check.habit)
  ]);
  scheduleWellnessAlarm(settings);

  if (!settings.quietMode && settings.soundscape !== 'off' && settings.soundscapeVolume > 0.005) {
    await offscreenManager.setSoundscape(settings.soundscape, settings.soundscapeVolume);
  }
});

chrome.runtime.onStartup.addListener(async () => {
  const [session, settings] = await Promise.all([loadSession(), loadSettings()]);
  await updateHabit((cur) => applyDailyCheckIn(cur).habit);
  await clearExcuseAlarms();

  const now = Date.now();
  // Clean up expired sessions without crediting full duration for abandoned runs
  if (session.phase !== 'idle' && session.endsAt !== null && session.endsAt <= now) {
    const stopped = await updateSession((cur) => stopFocusSession(cur));
    scheduleSessionAlarm(stopped);
  } else if (session.phase !== 'idle') {
    await updateSession((cur) => {
      const prunedPasses: SessionState['excusePasses'] = {};
      for (const [host, pass] of Object.entries(cur.excusePasses)) {
        if (pass && pass.expiresAt > now) prunedPasses[host] = pass;
      }
      return { ...cur, excusePasses: prunedPasses };
    });
  }

  scheduleWellnessAlarm(settings);

  // Restore ambient soundscape audio if user left it active before restarting browser
  if (!settings.quietMode && settings.soundscape !== 'off' && settings.soundscapeVolume > 0.005) {
    await offscreenManager.setSoundscape(settings.soundscape, settings.soundscapeVolume);
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  recentFlagByTab.delete(tabId);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_SESSION_END) {
    const settings = await loadSettings();
    let wasStudying = false;
    const prevStats = await loadStats();
    const nextSession = await updateSession((cur) => {
      wasStudying = cur.phase === 'studying';
      return advanceSessionPhase(cur, prevStats).session;
    });

    if (wasStudying) {
      await Promise.all([
        updateStats((cur) => ({
          ...cur,
          focusMinutes: cur.focusMinutes + nextSession.durationMinutes,
          bestStreakMinutes: Math.max(cur.bestStreakMinutes, nextSession.durationMinutes)
        })),
        updateHabit((cur) => ({
          ...awardTreats(cur, 10),
          bondXp: cur.bondXp + 15,
          totalFocusMinutes: (cur.totalFocusMinutes ?? 0) + nextSession.durationMinutes
        }))
      ]);
      await clearExcuseAlarms();
    }

    scheduleSessionAlarm(nextSession);
    clearSemanticCache();
    const activeToy = (await loadHabit()).activeToy;
    if (wasStudying) {
      const tabs = await chrome.tabs.query({});
      const payload = buildBaseOverlay(nextSession, settings, 'celebrate', activeToy);
      await Promise.all(tabs.filter((t) => t.id !== undefined).map((t) => safeSendToTab(t.id!, payload)));
    } else {
      await broadcastOverlay(nextSession, settings, activeToy);
    }
    return;
  }

  if (alarm.name === ALARM_OFFSCREEN_IDLE) {
    await offscreenManager.closeDocument();
    return;
  }

  if (alarm.name === ALARM_WELLNESS) {
    const [settings, session, activeTab] = await Promise.all([
      loadSettings(),
      loadSession(),
      getActiveTab()
    ]);
    if (settings.companionPaused || !settings.wellnessNudgesEnabled || !activeTab?.id) return;
    if (!settings.showWhenIdle && session.phase === 'idle') return;
    // 25% chance to surprise the user with a gentle little gift alongside calm hangout
    if (Math.random() < 0.25) {
      const giftKind = pickRandomGift();
      await updateHabit((cur) => recordGiftReceived(cur));
      await safeSendToTab(activeTab.id, {
        type: 'OVERLAY_ACTION',
        action: 'gift',
        giftKind,
        text: getGiftLine(giftKind, settings.companionLang)
      });
      return;
    }
    await safeSendToTab(activeTab.id, {
      type: 'OVERLAY_ACTION',
      action: 'wellness',
      text: pickCompanionLine('wellness', settings.companionLang, settings.catName)
    });
    return;
  }

  if (alarm.name.startsWith(ALARM_EXCUSE_PREFIX)) {
    const host = alarm.name.slice(ALARM_EXCUSE_PREFIX.length);
    const session = await loadSession();
    if (session.phase !== 'studying') return;

    const [tabs, settings, habit] = await Promise.all([chrome.tabs.query({}), loadSettings(), loadHabit()]);
    for (const tab of tabs) {
      if (!tab.id || !tab.url) continue;
      try {
        const tabHost = normalizeHost(new URL(tab.url).hostname);
        if (hostMatches(tabHost, host)) {
          await safeSendToTab(tab.id, {
            ...buildBaseOverlay(session, settings, 'swatting', habit.activeToy),
            warning: {
              reason: `Your timed pass on ${host} ended`,
              countdownSeconds: 0,
              strike: (session.strikesByHost[host] ?? 0) + 1,
              allowExcuse: false,
              requireGoalTyping: false,
              excuseMinutes: settings.excusePassMinutes,
              hostname: host,
              url: tab.url,
              title: tab.title ?? host
            }
          });
        }
      } catch {
        // Ignore malformed URLs
      }
    }

    await updateSession((cur) => {
      const updatedPasses = { ...cur.excusePasses };
      delete updatedPasses[host];
      return { ...cur, excusePasses: updatedPasses };
    });
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const [session, settings, habit] = await Promise.all([loadSession(), loadSettings(), loadHabit()]);

  if (session.pendingStareTabId === tabId && session.phase === 'studying') {
    const stareReason = session.pendingStareReason ?? 'Back to studying';
    const nextSession = await updateSession((cur) =>
      cur.pendingStareTabId === tabId
        ? { ...cur, pendingStareTabId: null, pendingStareReason: null }
        : cur
    );
    await safeSendToTab(tabId, {
      ...buildBaseOverlay(nextSession, settings, 'staring', habit.activeToy),
      stareReason
    });
    return;
  }

  if (session.phase === 'idle' && !settings.showWhenIdle) return;
  await safeSendToTab(tabId, buildBaseOverlay(session, settings, defaultMoodForSession(session), habit.activeToy));
});

// Auto-pause focus timer when user leaves the browser for another app window, and resume when back
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  const session = await loadSession();
  if (session.phase !== 'studying') return;
  const settings = await loadSettings();
  if (!settings.autoPauseOnBlur) return;

  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    if (session.endsAt !== null && session.pausedRemainingMs === null) {
      const paused = await updateSession((cur) =>
        cur.phase === 'studying' && cur.endsAt !== null && cur.pausedRemainingMs === null
          ? pauseFocusSession(cur, Date.now(), true)
          : cur
      );
      scheduleSessionAlarm(paused);
      await broadcastOverlay(paused, settings);
    }
    return;
  }

  if (session.autoPausedByBlur && session.pausedRemainingMs !== null) {
    const resumed = await updateSession((cur) =>
      cur.autoPausedByBlur && cur.pausedRemainingMs !== null ? resumeFocusSession(cur, Date.now()) : cur
    );
    scheduleSessionAlarm(resumed);
    await broadcastOverlay(resumed, settings);
  }
});

chrome.runtime.onMessage.addListener((rawMessage: RuntimeRequest, sender, sendResponse) => {
  // Verify same-extension origin
  if (sender.id !== chrome.runtime.id) {
    sendResponse({ ok: false, error: 'Unauthorized sender' });
    return false;
  }

  if (!rawMessage || typeof rawMessage !== 'object' || typeof rawMessage.type !== 'string') {
    sendResponse({ ok: false, error: 'Invalid message' });
    return false;
  }

  // Extension pages opened in tabs (Settings, Focus Tab) have sender.tab defined,
  // so verify trust via extension origin rather than sender.tab alone.
  const extensionOrigin = chrome.runtime.getURL('');
  const isExtensionOrigin =
    typeof sender.url === 'string'
      ? sender.url.startsWith(extensionOrigin)
      : sender.tab === undefined;

  if (!isExtensionOrigin && !CONTENT_SCRIPT_ALLOWED.has(rawMessage.type)) {
    sendResponse({ ok: false, error: 'Forbidden from content script' });
    return false;
  }

  if (rawMessage.type === 'OFFSCREEN_EMBED_STATUS') {
    const offscreenUrl = chrome.runtime.getURL('offscreen/offscreen.html');
    if (sender.url !== offscreenUrl) {
      sendResponse({ ok: false, error: 'Forbidden status origin' });
      return false;
    }
  }

  const handle = async (): Promise<unknown> => {
    switch (rawMessage.type) {
      case 'GET_SNAPSHOT': {
        const [session, settings, stats, activeTab, nanoAvail] = await Promise.all([
          loadSession(),
          loadSettings(),
          loadStats(),
          getActiveTab(),
          isGeminiNanoAvailable()
        ]);
        const habit = await updateHabit((cur) => applyDailyCheckIn(cur).habit);
        const snapshot: PurrBapSnapshot = {
          session,
          settings,
          stats,
          habit,
          activeTabId: activeTab?.id ?? null,
          suggestedGoal: suggestGoalFromTab(activeTab?.title, activeTab?.url),
          geminiNanoAvailable: nanoAvail
        };
        return snapshot;
      }

      case 'START_SESSION': {
        const [settings, activeTab] = await Promise.all([loadSettings(), getActiveTab()]);
        await clearExcuseAlarms();
        recentFlagByTab.clear();
        const safeStudyUrl =
          activeTab?.id !== undefined && !isLikelyDistractionTab(activeTab.url, activeTab.title)
            ? stripUrlForPrivacy(activeTab.url)
            : null;
        const next = await updateSession((prev) => {
          const started = startFocusSession(
            prev,
            typeof rawMessage.goal === 'string' ? rawMessage.goal : '',
            rawMessage.durationMinutes,
            rawMessage.breakMinutes
          );
          started.lastStudyTabId = safeStudyUrl && activeTab?.id !== undefined ? activeTab.id : null;
          started.lastStudyUrl = safeStudyUrl;
          return started;
        });
        clearSemanticCache();
        scheduleSessionAlarm(next);
        await broadcastOverlay(next, settings);
        return { ok: true, session: next };
      }

      case 'PAUSE_SESSION': {
        const settings = await loadSettings();
        const next = await updateSession((cur) => pauseFocusSession(cur));
        scheduleSessionAlarm(next);
        await broadcastOverlay(next, settings);
        return { ok: true, session: next };
      }

      case 'RESUME_SESSION': {
        const settings = await loadSettings();
        const next = await updateSession((cur) => resumeFocusSession(cur));
        scheduleSessionAlarm(next);
        await broadcastOverlay(next, settings);
        return { ok: true, session: next };
      }

      case 'STOP_SESSION': {
        const settings = await loadSettings();
        await clearExcuseAlarms();
        recentFlagByTab.clear();
        const next = await updateSession((cur) => stopFocusSession(cur));
        scheduleSessionAlarm(next);
        clearSemanticCache();
        await broadcastOverlay(next, settings);
        await offscreenManager.closeDocument();
        return { ok: true, session: next };
      }

      case 'UPDATE_SETTINGS': {
        const cleanPatch = sanitizeSettingsPatch(rawMessage.patch);
        const next = await updateSettings((current) => ({
          ...current,
          ...cleanPatch,
          catPosition: {
            ...current.catPosition,
            ...(cleanPatch.catPosition ?? {})
          },
          semanticAi: {
            ...current.semanticAi,
            ...(cleanPatch.semanticAi ?? {})
          }
        }));
        if (cleanPatch.wellnessNudgesEnabled !== undefined) {
          scheduleWellnessAlarm(next);
        }
        if (cleanPatch.quietMode !== undefined || cleanPatch.companionPaused !== undefined) {
          if (next.quietMode || next.companionPaused) {
            await offscreenManager.setSoundscape('off', 0);
          } else if (next.soundscape !== 'off' && next.soundscapeVolume > 0.005) {
            await offscreenManager.setSoundscape(next.soundscape, next.soundscapeVolume);
          }
        }
        let session = await loadSession();
        if (cleanPatch.companionPaused === true && session.phase === 'studying' && session.pausedRemainingMs === null) {
          session = await updateSession((cur) => pauseFocusSession(cur));
          scheduleSessionAlarm(session);
        }
        await broadcastOverlay(session, next);
        return { ok: true, settings: next };
      }

      case 'PAGE_META': {
        if (sender.tab?.id !== undefined) {
          await handlePageMeta(rawMessage.meta, sender.tab.id);
        }
        return { ok: true };
      }

      case 'USER_REQUEST_EXCUSE': {
        const [session, settings, habit] = await Promise.all([loadSession(), loadSettings(), loadHabit()]);
        const host = normalizeHost(typeof rawMessage.hostname === 'string' ? rawMessage.hostname : '');
        const reason = typeof rawMessage.reason === 'string' ? rawMessage.reason.slice(0, 140) : '';
        const typedGoal = typeof rawMessage.typedGoal === 'string' ? rawMessage.typedGoal.slice(0, 120) : undefined;
        const strike = session.strikesByHost[host] ?? 1;
        const requireGoalTyping = strike >= 2;

        const localCheck = evaluateExcuseLocally(
          reason,
          settings.excusePassMinutes,
          requireGoalTyping,
          session.goal,
          typedGoal
        );

        let decision = localCheck;
        if (localCheck.approved && settings.geminiNanoEnabled) {
          const nanoJudge = await judgeExcuseWithGeminiNano(
            session.goal,
            host,
            reason,
            settings.excusePassMinutes
          );
          if (nanoJudge) {
            decision = nanoJudge;
          }
        }

        if (!decision.approved) {
          return { ok: true, approved: false, reply: decision.reply };
        }

        let expiresAt = Date.now() + decision.grantedMinutes * 60 * 1000;
        const nextSession = await updateSession((cur) => {
          const dummyStats = createDefaultStats();
          const granted = grantExcusePass(cur, dummyStats, host, reason, decision.grantedMinutes);
          expiresAt = granted.expiresAt;
          return granted.session;
        });
        await updateStats((cur) => ({ ...cur, excusesGranted: cur.excusesGranted + 1 }));

        chrome.alarms.create(`${ALARM_EXCUSE_PREFIX}${host}`, { when: expiresAt });

        if (sender.tab?.id !== undefined) {
          await safeSendToTab(sender.tab.id, {
            ...buildBaseOverlay(nextSession, settings, 'excuse', habit.activeToy),
            excuse: { hostname: host, expiresAt }
          });
        }
        return { ok: true, approved: true, reply: decision.reply, expiresAt };
      }

      case 'USER_PARK_TAB': {
        if (sender.tab?.id !== undefined) {
          await performSwat(
            sender.tab.id,
            rawMessage.hostname,
            rawMessage.reason,
            rawMessage.url,
            rawMessage.title,
            true
          );
        }
        return { ok: true };
      }

      case 'OPEN_PARKED_TAB': {
        let targetUrl: string | null = null;
        await updateHabit((habit) => {
          const item = habit.parkedTabs.find((t) => t.id === rawMessage.id);
          if (item && isSafeHttpUrl(item.url)) {
            targetUrl = item.url;
          }
          return { ...habit, parkedTabs: habit.parkedTabs.filter((t) => t.id !== rawMessage.id) };
        });
        if (targetUrl) {
          await chrome.tabs.create({ url: targetUrl, active: true });
        }
        return { ok: true };
      }

      case 'OPEN_ALL_PARKED_TABS': {
        let urls: string[] = [];
        await updateHabit((habit) => {
          urls = habit.parkedTabs.map((t) => t.url).filter(isSafeHttpUrl);
          return { ...habit, parkedTabs: [] };
        });
        for (const url of urls.slice(0, 15)) {
          await chrome.tabs.create({ url, active: false });
        }
        return { ok: true };
      }

      case 'REMOVE_PARKED_TAB': {
        await updateHabit((habit) => ({
          ...habit,
          parkedTabs: habit.parkedTabs.filter((t) => t.id !== rawMessage.id)
        }));
        return { ok: true };
      }

      case 'CLEAR_PARKED_TABS': {
        await updateHabit((habit) => ({ ...habit, parkedTabs: [] }));
        return { ok: true };
      }

      case 'UNLOCK_ACCESSORY': {
        const spec = ACCESSORY_COSTS[rawMessage.accessory];
        if (!spec) return { ok: false, error: 'Unknown accessory' };

        let ok = true;
        let error = '';
        const nextHabit = await updateHabit((habit) => {
          if (habit.unlockedAccessories.includes(rawMessage.accessory)) {
            return habit;
          }
          if (habit.treats < spec.cost) {
            ok = false;
            error = `Need ${spec.cost} treats to unlock ${spec.label}.`;
            return habit;
          }
          return {
            ...habit,
            treats: habit.treats - spec.cost,
            unlockedAccessories: [...habit.unlockedAccessories, rawMessage.accessory]
          };
        });
        if (!ok) return { ok: false, error };

        const nextSettings = await updateSettings((cur) => ({ ...cur, catAccessory: rawMessage.accessory }));
        await broadcastOverlay(await loadSession(), nextSettings, nextHabit.activeToy);
        return { ok: true, habit: nextHabit, settings: nextSettings };
      }

      case 'PET_CAT': {
        let earnedTreat = false;
        const nextHabit = await updateHabit((habit) => {
          const res = awardHangoutInteraction(habit);
          earnedTreat = res.earnedTreat;
          return res.habit;
        });
        return { ok: true, bondXp: nextHabit.bondXp, treats: nextHabit.treats, earnedTreat };
      }

      case 'PLAY_YARN': {
        let earnedTreat = false;
        const nextHabit = await updateHabit((habit) => {
          const res = awardHangoutInteraction(habit);
          earnedTreat = res.earnedTreat;
          return res.habit;
        });
        return { ok: true, bondXp: nextHabit.bondXp, treats: nextHabit.treats, earnedTreat };
      }

      case 'FEED_CAT': {
        let gourmet = false;
        const nextHabit = await updateHabit((habit) => {
          const res = feedCatSnack(habit);
          gourmet = res.gourmet;
          return res.habit;
        });
        return { ok: true, bondXp: nextHabit.bondXp, treats: nextHabit.treats, gourmet };
      }

      case 'BOOP_CAT': {
        const nextHabit = await updateHabit((habit) => recordBoop(habit));
        return { ok: true, bondXp: nextHabit.bondXp, treats: nextHabit.treats };
      }

      case 'ADD_SMALL_WIN': {
        const text = typeof rawMessage.text === 'string' ? rawMessage.text : '';
        const nextHabit = await updateHabit((habit) => addSmallWin(habit, text));
        return { ok: true, habit: nextHabit };
      }

      case 'UPDATE_SMALL_WIN': {
        const text = typeof rawMessage.text === 'string' ? rawMessage.text : '';
        const nextHabit = await updateHabit((habit) => updateSmallWin(habit, rawMessage.index, text));
        return { ok: true, habit: nextHabit };
      }

      case 'DELETE_SMALL_WIN': {
        const nextHabit = await updateHabit((habit) => deleteSmallWin(habit, rawMessage.index));
        return { ok: true, habit: nextHabit };
      }

      case 'EXPORT_BACKUP': {
        const [settings, habit, stats] = await Promise.all([loadSettings(), loadHabit(), loadStats()]);
        return {
          ok: true,
          backup: {
            app: 'PurrBap',
            version: 1,
            exportedAt: new Date().toISOString(),
            settings,
            habit,
            stats
          }
        };
      }

      case 'IMPORT_BACKUP': {
        const payload = rawMessage.payload as { app?: unknown; settings?: unknown; habit?: unknown } | null;
        if (!payload || typeof payload !== 'object' || payload.app !== 'PurrBap') {
          return { ok: false, error: 'Invalid PurrBap backup file.' };
        }
        if (payload.settings && typeof payload.settings === 'object') {
          const cleanPatch = sanitizeSettingsPatch(payload.settings);
          await updateSettings((cur) => ({
            ...cur,
            ...cleanPatch,
            catPosition: { ...cur.catPosition, ...(cleanPatch.catPosition ?? {}) },
            semanticAi: { ...cur.semanticAi, ...(cleanPatch.semanticAi ?? {}) }
          }));
        }
        if (payload.habit && typeof payload.habit === 'object') {
          const h = payload.habit as Partial<{ smallWins: unknown; activeToy: unknown }>;
          await saveHabit({ ...(await loadHabit()), ...(h as Record<string, unknown>) } as never);
          // Re-run loadHabit sanitizer through updateHabit so every imported field is validated
          const sanitized = await loadHabit();
          await saveHabit(sanitized);
        }
        const [nextSettings, nextHabit, session] = await Promise.all([loadSettings(), loadHabit(), loadSession()]);
        scheduleWellnessAlarm(nextSettings);
        await broadcastOverlay(session, nextSettings, nextHabit.activeToy);
        return { ok: true, settings: nextSettings, habit: nextHabit };
      }

      case 'DRAW_SMALL_WIN': {
        const habit = await loadHabit();
        if (habit.smallWins.length === 0) {
          return { ok: true, win: null };
        }
        const win = habit.smallWins[Math.floor(Math.random() * habit.smallWins.length)];
        return { ok: true, win };
      }

      case 'LOG_BREATH': {
        const nextHabit = await updateHabit((habit) => recordCalmBreath(habit));
        return { ok: true, habit: nextHabit };
      }

      case 'LOG_GIFT': {
        const settings = await loadSettings();
        const giftKind = pickRandomGift();
        const nextHabit = await updateHabit((habit) => recordGiftReceived(habit));
        return { ok: true, habit: nextHabit, giftKind, text: getGiftLine(giftKind, settings.companionLang) };
      }

      case 'SET_FEELING': {
        if (!VALID_FEELINGS.has(rawMessage.feeling)) return { ok: false, error: 'Invalid feeling' };
        const [settings, activeTab] = await Promise.all([loadSettings(), getActiveTab()]);
        const nextHabit = await updateHabit((habit) => setUserFeeling(habit, rawMessage.feeling));
        if (activeTab?.id !== undefined) {
          await safeSendToTab(activeTab.id, {
            type: 'OVERLAY_ACTION',
            action: `mood-${rawMessage.feeling}` as OverlayActionMessage['action']
          });
        }
        return { ok: true, habit: nextHabit, reply: getGiftLine('flower', settings.companionLang) };
      }

      case 'SET_TOY': {
        if (!VALID_TOYS.has(rawMessage.toy)) return { ok: false, error: 'Invalid toy' };
        const [session, settings, activeTab] = await Promise.all([loadSession(), loadSettings(), getActiveTab()]);
        const nextHabit = await updateHabit((habit) => setActiveToy(habit, rawMessage.toy));
        await broadcastOverlay(session, settings, nextHabit.activeToy);
        if (activeTab?.id !== undefined) {
          await safeSendToTab(activeTab.id, {
            type: 'OVERLAY_ACTION',
            action: rawMessage.toy
          });
        }
        return { ok: true, habit: nextHabit };
      }

      case 'TRIGGER_OVERLAY_ACTION': {
        const [activeTab, settings] = await Promise.all([getActiveTab(), loadSettings()]);
        let earnedTreat = false;
        let gourmet = false;
        let giftKind = rawMessage.giftKind;
        let giftText: string | undefined;

        const nextHabit = await updateHabit((habit) => {
          if (rawMessage.action === 'pet' || rawMessage.action === 'yarn' || rawMessage.action === 'butterfly' || rawMessage.action === 'feather' || rawMessage.action === 'highfive' || rawMessage.action === 'peekaboo' || rawMessage.action === 'bubbles') {
            const res = awardHangoutInteraction(habit);
            earnedTreat = res.earnedTreat;
            return res.habit;
          }
          if (rawMessage.action === 'feed') {
            const res = feedCatSnack(habit);
            gourmet = res.gourmet;
            return res.habit;
          }
          if (rawMessage.action === 'boop') {
            return recordBoop(habit);
          }
          if (rawMessage.action === 'gift') {
            giftKind = giftKind ?? pickRandomGift();
            giftText = getGiftLine(giftKind, settings.companionLang);
            return recordGiftReceived(habit);
          }
          return habit;
        });

        let tabSoundRunning = false;
        if (activeTab?.id !== undefined) {
          const tabRes = await safeSendToTab(activeTab.id, {
            type: 'OVERLAY_ACTION',
            action: rawMessage.action,
            giftKind,
            text: giftText
          });
          tabSoundRunning = Boolean(tabRes?.soundRunning);
        }
        return {
          ok: true,
          bondXp: nextHabit.bondXp,
          treats: nextHabit.treats,
          earnedTreat,
          gourmet,
          giftKind,
          text: giftText,
          tabSoundRunning
        };
      }

      case 'SET_SOUNDSCAPE': {
        if (!VALID_SOUNDSCAPES.has(rawMessage.soundscape)) return { ok: false, error: 'Invalid soundscape' };
        const safeVol = Math.max(0, Math.min(1, Number.isFinite(rawMessage.volume) ? rawMessage.volume : 0));
        const settings = await updateSettings((cur) => ({
          ...cur,
          soundscape: rawMessage.soundscape,
          soundscapeVolume: safeVol
        }));
        const session = await loadSession();
        await offscreenManager.setSoundscape(
          settings.quietMode ? 'off' : settings.soundscape,
          settings.quietMode ? 0 : settings.soundscapeVolume
        );
        await broadcastOverlay(session, settings);
        return { ok: true, settings };
      }

      case 'USER_CLOSE_CURRENT_TAB':
      case 'WARNING_TIMEOUT':
      case 'SWAT_ANIMATION_DONE': {
        if (sender.tab?.id !== undefined) {
          await performSwat(
            sender.tab.id,
            rawMessage.hostname,
            rawMessage.reason,
            rawMessage.url,
            rawMessage.title,
            false
          );
        }
        return { ok: true };
      }

      case 'STARE_DONE': {
        const [session, settings, habit] = await Promise.all([loadSession(), loadSettings(), loadHabit()]);
        if (sender.tab?.id !== undefined) {
          await safeSendToTab(
            sender.tab.id,
            buildBaseOverlay(session, settings, defaultMoodForSession(session), habit.activeToy)
          );
        }
        return { ok: true };
      }

      case 'SAVE_CAT_POSITION': {
        if (rawMessage.position && typeof rawMessage.position === 'object') {
          const right = clampInt(rawMessage.position.right, 8, 4000, 24);
          const bottom = clampInt(rawMessage.position.bottom, 8, 4000, 24);
          await updateSettings((cur) => ({ ...cur, catPosition: { right, bottom } }));
        }
        return { ok: true };
      }

      case 'SET_CAT_MINIMIZED': {
        const minimized = Boolean(rawMessage.minimized);
        const [settings, session] = await Promise.all([
          updateSettings((cur) => ({ ...cur, catMinimized: minimized })),
          loadSession()
        ]);
        await broadcastOverlay(session, settings);
        return { ok: true };
      }

      case 'RESET_STATS': {
        const fresh = createDefaultStats();
        await saveStats(fresh);
        return { ok: true, stats: fresh };
      }

      case 'SEMANTIC_DOWNLOAD': {
        await updateSettings((cur) => ({
          ...cur,
          semanticAi: {
            ...cur.semanticAi,
            status: 'downloading',
            progress: 0,
            lastError: null
          }
        }));

        const result = await offscreenManager.downloadModel();
        const latest = await updateSettings((cur) => ({
          ...cur,
          semanticAi: result.ok
            ? {
                ...cur.semanticAi,
                downloaded: true,
                enabled: true,
                status: 'ready',
                progress: 100,
                lastError: null,
                lastUsedAt: Date.now()
              }
            : {
                ...cur.semanticAi,
                status: 'error',
                lastError: result.error ?? 'Download failed'
              }
        }));
        return { ok: result.ok, error: result.error, settings: latest };
      }

      case 'SEMANTIC_DELETE': {
        await offscreenManager.deleteModel();
        clearSemanticCache();
        const latest = await updateSettings((cur) => ({
          ...cur,
          semanticAi: {
            enabled: false,
            downloaded: false,
            status: 'disabled',
            progress: 0,
            lastError: null,
            lastUsedAt: null
          }
        }));
        return { ok: true, settings: latest };
      }

      case 'SEMANTIC_TEST': {
        const goal = typeof rawMessage.goal === 'string' ? rawMessage.goal.slice(0, 200) : '';
        const sampleTitle = typeof rawMessage.sampleTitle === 'string' ? rawMessage.sampleTitle.slice(0, 200) : '';
        const res = await offscreenManager.scorePage(goal, sampleTitle);
        if (!res) {
          return { ok: false, error: 'Model is not loaded or timed out.' };
        }
        return { ok: true, result: res };
      }

      case 'OFFSCREEN_EMBED_STATUS': {
        await updateSettings((cur) => ({
          ...cur,
          semanticAi: {
            ...cur.semanticAi,
            status: rawMessage.status,
            progress: typeof rawMessage.progress === 'number' ? clampInt(rawMessage.progress, 0, 100, cur.semanticAi.progress) : cur.semanticAi.progress,
            lastError: rawMessage.error !== undefined ? String(rawMessage.error).slice(0, 200) : cur.semanticAi.lastError
          }
        }));
        return { ok: true };
      }

      default:
        return { ok: false };
    }
  };

  handle()
    .then((res) => sendResponse(res))
    .catch((err) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }));
  return true;
});
