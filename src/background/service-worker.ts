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
import { pickCompanionLine } from '../shared/companion';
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
  saveStats
} from '../shared/storage';
import type {
  CatMood,
  OverlayActionMessage,
  OverlayPushMessage,
  PageMeta,
  PurrBapSnapshot,
  RuntimeRequest,
  SessionState,
  Settings
} from '../shared/types';
import { evaluateRabbitHoleDrift } from './classifier/drift-detector';
import { evaluateExcuseLocally } from './classifier/excuse-scorer';
import { isGeminiNanoAvailable, judgeExcuseWithGeminiNano } from './classifier/gemini-nano';
import { classifyPage, clearSemanticCache } from './classifier/pipeline';
import { offscreenManager } from './offscreen-manager';
import {
  addParkedTab,
  advanceSessionPhase,
  applyDailyCheckIn,
  awardHangoutInteraction,
  awardTreats,
  feedCatSnack,
  grantExcusePass,
  pauseFocusSession,
  recordBapStats,
  recordHabitDrift,
  recordStrikeAndCheckLock,
  resumeFocusSession,
  startFocusSession,
  stopFocusSession
} from './state-machine';
import { executeSafeTabSwat } from './tab-actions';

async function safeSendToTab(tabId: number, message: OverlayPushMessage | OverlayActionMessage): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, message);
  } catch {
    // Content script may not be injected on internal or discarded tabs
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

function defaultMoodForSession(session: SessionState): CatMood {
  if (session.phase === 'break') return 'break';
  return 'studying';
}

function buildBaseOverlay(
  session: SessionState,
  settings: Settings,
  mood: CatMood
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
    focusLensEnabled: settings.focusLensEnabled,
    goal: session.goal,
    endsAt: session.endsAt,
    pausedRemainingMs: session.pausedRemainingMs,
    minimized: settings.catMinimized,
    position: settings.catPosition,
    soundEnabled: settings.soundEnabled,
    typingSound: settings.typingSound
  };
}

async function broadcastOverlay(session: SessionState, settings: Settings): Promise<void> {
  const tabs = await chrome.tabs.query({});
  const mood = defaultMoodForSession(session);
  const payload = buildBaseOverlay(session, settings, mood);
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

async function handlePageMeta(meta: PageMeta, tabId: number): Promise<void> {
  let session = await loadSession();
  const settings = await loadSettings();

  if (session.phase !== 'studying' || session.pausedRemainingMs !== null) {
    if (session.phase === 'studying' || session.phase === 'break' || settings.showWhenIdle) {
      await safeSendToTab(
        tabId,
        buildBaseOverlay(session, settings, defaultMoodForSession(session))
      );
    } else {
      await safeSendToTab(
        tabId,
        buildBaseOverlay(session, settings, 'studying')
      );
    }
    return;
  }

  if (session.pendingStareTabId === tabId) {
    const stareReason = session.pendingStareReason ?? 'Back to studying';
    session = {
      ...session,
      pendingStareTabId: null,
      pendingStareReason: null
    };
    await saveSession(session);
    await safeSendToTab(tabId, {
      ...buildBaseOverlay(session, settings, 'staring'),
      stareReason
    });
    return;
  }

  const host = normalizeHost(meta.hostname);
  const now = Date.now();
  const activePass = session.excusePasses[host];
  if (activePass && activePass.expiresAt > now) {
    await safeSendToTab(tabId, {
      ...buildBaseOverlay(session, settings, 'excuse'),
      excuse: { hostname: host, expiresAt: activePass.expiresAt }
    });
    return;
  }

  const verdict = await classifyPage(meta, session, settings);

  // Track rolling navigation chain to detect multi-hop rabbit-hole drift
  const drift = evaluateRabbitHoleDrift(
    session.recentChain,
    meta,
    verdict.studyScore,
    verdict.distractionRisk,
    now
  );
  session = { ...session, recentChain: drift.updatedChain };

  if (verdict.action === 'allow' && !drift.isRabbitHole) {
    recentFlagByTab.delete(tabId);
    session = {
      ...session,
      lastStudyTabId: tabId,
      lastStudyUrl: meta.url
    };
    await saveSession(session);
    await safeSendToTab(tabId, buildBaseOverlay(session, settings, 'studying'));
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

  const [stats, habit] = await Promise.all([loadStats(), loadHabit()]);
  const striked = recordStrikeAndCheckLock(session, host, settings, now);
  session = striked.session;
  await Promise.all([
    saveSession(session),
    saveHabit(recordHabitDrift(habit, now))
  ]);

  if (effectiveAction === 'swat') {
    await safeSendToTab(tabId, {
      ...buildBaseOverlay(session, settings, 'swatting'),
      warning: {
        reason: effectiveReason,
        countdownSeconds: 0,
        strike: striked.strike,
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

  await saveStats({ ...stats, warningsShown: stats.warningsShown + 1 });
  const cfg = STRICTNESS_CONFIG[settings.strictness];
  await safeSendToTab(tabId, {
    ...buildBaseOverlay(session, settings, 'warning'),
    warning: {
      reason: effectiveReason,
      countdownSeconds: cfg.warningSeconds,
      strike: striked.strike,
      allowExcuse: !striked.locked,
      requireGoalTyping: striked.strike >= 2,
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
  const [session, settings, stats, habitInitial] = await Promise.all([
    loadSession(),
    loadSettings(),
    loadStats(),
    loadHabit()
  ]);

  let habit = habitInitial;
  if (url && (parkFirst || (session.strikesByHost[normalizeHost(hostname)] ?? 0) >= 3)) {
    habit = addParkedTab(habit, { url, title: title || hostname, hostname, reason });
  }
  habit = awardTreats(habit, 1);
  habit = { ...habit, bondXp: habit.bondXp + 2 };

  const result = await executeSafeTabSwat(tabId, reason, session, settings);
  const updatedStats = recordBapStats(stats, hostname);
  await Promise.all([saveStats(updatedStats), saveHabit(habit)]);

  const stareText = parkFirst
    ? `Parked ${normalizeHost(hostname) || 'tab'} for your break`
    : `Closed ${normalizeHost(hostname) || 'distraction'}`;

  const nextSession: SessionState = {
    ...session,
    pendingStareTabId: result.redirectedInstead ? null : result.switchedToTabId,
    pendingStareReason: result.redirectedInstead ? null : stareText
  };
  await saveSession(nextSession);

  if (!result.redirectedInstead && result.switchedToTabId !== null) {
    await safeSendToTab(result.switchedToTabId, {
      ...buildBaseOverlay(nextSession, settings, 'staring'),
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
});

chrome.runtime.onStartup.addListener(async () => {
  const [session, settings, stats, habit] = await Promise.all([
    loadSession(),
    loadSettings(),
    loadStats(),
    loadHabit()
  ]);
  const check = applyDailyCheckIn(habit);
  if (check.checkedIn) {
    await saveHabit(check.habit);
  }
  // Clear expired session cleanly after browser was closed past endsAt
  if (session.phase !== 'idle' && session.endsAt !== null && session.endsAt <= Date.now()) {
    const next = advanceSessionPhase(session, stats);
    await Promise.all([saveSession(stopFocusSession(next.session)), saveStats(next.stats)]);
    scheduleSessionAlarm(stopFocusSession(next.session));
  }
  scheduleWellnessAlarm(settings);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === ALARM_SESSION_END) {
    const [session, stats, settings, habit] = await Promise.all([
      loadSession(),
      loadStats(),
      loadSettings(),
      loadHabit()
    ]);
    const wasStudying = session.phase === 'studying';
    const next = advanceSessionPhase(session, stats);
    await saveSession(next.session);
    await saveStats(next.stats);
    if (wasStudying) {
      await saveHabit({ ...awardTreats(habit, 10), bondXp: habit.bondXp + 15 });
    }
    scheduleSessionAlarm(next.session);
    clearSemanticCache();
    if (wasStudying) {
      const tabs = await chrome.tabs.query({});
      const payload = buildBaseOverlay(next.session, settings, 'celebrate');
      await Promise.all(tabs.filter((t) => t.id !== undefined).map((t) => safeSendToTab(t.id!, payload)));
    } else {
      await broadcastOverlay(next.session, settings);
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
    if (!settings.wellnessNudgesEnabled || !activeTab?.id) return;
    if (!settings.showWhenIdle && session.phase === 'idle') return;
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

    const [tabs, settings] = await Promise.all([chrome.tabs.query({}), loadSettings()]);
    for (const tab of tabs) {
      if (!tab.id || !tab.url) continue;
      try {
        const tabHost = normalizeHost(new URL(tab.url).hostname);
        if (hostMatches(tabHost, host)) {
          await safeSendToTab(tab.id, {
            ...buildBaseOverlay(session, settings, 'swatting'),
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

    const updatedPasses = { ...session.excusePasses };
    delete updatedPasses[host];
    await saveSession({ ...session, excusePasses: updatedPasses });
  }
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  let session = await loadSession();
  const settings = await loadSettings();

  if (session.pendingStareTabId === tabId && session.phase === 'studying') {
    const stareReason = session.pendingStareReason ?? 'Back to studying';
    session = { ...session, pendingStareTabId: null, pendingStareReason: null };
    await saveSession(session);
    await safeSendToTab(tabId, {
      ...buildBaseOverlay(session, settings, 'staring'),
      stareReason
    });
    return;
  }

  await safeSendToTab(tabId, buildBaseOverlay(session, settings, defaultMoodForSession(session)));
});

// Auto-pause focus timer when user leaves Chrome for another app window, and resume when back
chrome.windows.onFocusChanged.addListener(async (windowId) => {
  const [session, settings] = await Promise.all([loadSession(), loadSettings()]);
  if (!settings.autoPauseOnBlur || session.phase !== 'studying') return;

  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    if (session.endsAt !== null && session.pausedRemainingMs === null) {
      const paused = pauseFocusSession(session, Date.now(), true);
      await saveSession(paused);
      scheduleSessionAlarm(paused);
      await broadcastOverlay(paused, settings);
    }
    return;
  }

  if (session.autoPausedByBlur && session.pausedRemainingMs !== null) {
    const resumed = resumeFocusSession(session, Date.now());
    await saveSession(resumed);
    scheduleSessionAlarm(resumed);
    await broadcastOverlay(resumed, settings);
  }
});

chrome.runtime.onMessage.addListener((rawMessage: RuntimeRequest, sender, sendResponse) => {
  const handle = async (): Promise<unknown> => {
    switch (rawMessage.type) {
      case 'GET_SNAPSHOT': {
        const [session, settings, stats, rawHabit, activeTab, nanoAvail] = await Promise.all([
          loadSession(),
          loadSettings(),
          loadStats(),
          loadHabit(),
          getActiveTab(),
          isGeminiNanoAvailable()
        ]);
        const check = applyDailyCheckIn(rawHabit);
        if (check.checkedIn) {
          await saveHabit(check.habit);
        }
        const snapshot: PurrBapSnapshot = {
          session,
          settings,
          stats,
          habit: check.habit,
          activeTabId: activeTab?.id ?? null,
          suggestedGoal: suggestGoalFromTab(activeTab?.title, activeTab?.url),
          geminiNanoAvailable: nanoAvail
        };
        return snapshot;
      }

      case 'START_SESSION': {
        const [settings, prev, activeTab] = await Promise.all([
          loadSettings(),
          loadSession(),
          getActiveTab()
        ]);
        const next = startFocusSession(
          prev,
          rawMessage.goal,
          rawMessage.durationMinutes,
          rawMessage.breakMinutes
        );
        if (activeTab?.id !== undefined && !isLikelyDistractionTab(activeTab.url, activeTab.title)) {
          next.lastStudyTabId = activeTab.id;
          next.lastStudyUrl = activeTab.url ?? null;
        } else {
          next.lastStudyTabId = null;
          next.lastStudyUrl = null;
        }
        await saveSession(next);
        clearSemanticCache();
        scheduleSessionAlarm(next);
        await broadcastOverlay(next, settings);
        return { ok: true, session: next };
      }

      case 'PAUSE_SESSION': {
        const [session, settings] = await Promise.all([loadSession(), loadSettings()]);
        const next = pauseFocusSession(session);
        await saveSession(next);
        scheduleSessionAlarm(next);
        await broadcastOverlay(next, settings);
        return { ok: true, session: next };
      }

      case 'RESUME_SESSION': {
        const [session, settings] = await Promise.all([loadSession(), loadSettings()]);
        const next = resumeFocusSession(session);
        await saveSession(next);
        scheduleSessionAlarm(next);
        await broadcastOverlay(next, settings);
        return { ok: true, session: next };
      }

      case 'STOP_SESSION': {
        const [session, settings] = await Promise.all([loadSession(), loadSettings()]);
        const next = stopFocusSession(session);
        await saveSession(next);
        scheduleSessionAlarm(next);
        clearSemanticCache();
        await broadcastOverlay(next, settings);
        await offscreenManager.closeDocument();
        return { ok: true, session: next };
      }

      case 'UPDATE_SETTINGS': {
        const current = await loadSettings();
        const next: Settings = {
          ...current,
          ...rawMessage.patch,
          catPosition: {
            ...current.catPosition,
            ...(rawMessage.patch.catPosition ?? {})
          },
          semanticAi: {
            ...current.semanticAi,
            ...(rawMessage.patch.semanticAi ?? {})
          }
        };
        await saveSettings(next);
        if (rawMessage.patch.wellnessNudgesEnabled !== undefined) {
          scheduleWellnessAlarm(next);
        }
        const session = await loadSession();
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
        const [session, settings, stats] = await Promise.all([
          loadSession(),
          loadSettings(),
          loadStats()
        ]);
        const host = normalizeHost(rawMessage.hostname);
        const strike = session.strikesByHost[host] ?? 1;
        const requireGoalTyping = strike >= 2;

        // First enforce anti-habituation goal confirmation and basic reason check
        const localCheck = evaluateExcuseLocally(
          rawMessage.reason,
          settings.excusePassMinutes,
          requireGoalTyping,
          session.goal,
          rawMessage.typedGoal
        );

        let decision = localCheck;
        // Optionally let local Gemini Nano act as a playful AI bouncer on the reason
        if (localCheck.approved && settings.geminiNanoEnabled) {
          const nanoJudge = await judgeExcuseWithGeminiNano(
            session.goal,
            host,
            rawMessage.reason,
            settings.excusePassMinutes
          );
          if (nanoJudge) {
            decision = nanoJudge;
          }
        }

        if (!decision.approved) {
          return { ok: true, approved: false, reply: decision.reply };
        }

        const granted = grantExcusePass(
          session,
          stats,
          host,
          rawMessage.reason,
          decision.grantedMinutes
        );
        await saveSession(granted.session);
        await saveStats(granted.stats);

        chrome.alarms.create(`${ALARM_EXCUSE_PREFIX}${host}`, { when: granted.expiresAt });

        if (sender.tab?.id !== undefined) {
          await safeSendToTab(sender.tab.id, {
            ...buildBaseOverlay(granted.session, settings, 'excuse'),
            excuse: { hostname: host, expiresAt: granted.expiresAt }
          });
        }
        return { ok: true, approved: true, reply: decision.reply, expiresAt: granted.expiresAt };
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
        const habit = await loadHabit();
        const item = habit.parkedTabs.find((t) => t.id === rawMessage.id);
        if (item) {
          await chrome.tabs.create({ url: item.url, active: true });
          await saveHabit({ ...habit, parkedTabs: habit.parkedTabs.filter((t) => t.id !== rawMessage.id) });
        }
        return { ok: true };
      }

      case 'OPEN_ALL_PARKED_TABS': {
        const habit = await loadHabit();
        for (const item of habit.parkedTabs) {
          await chrome.tabs.create({ url: item.url, active: false });
        }
        await saveHabit({ ...habit, parkedTabs: [] });
        return { ok: true };
      }

      case 'REMOVE_PARKED_TAB': {
        const habit = await loadHabit();
        await saveHabit({ ...habit, parkedTabs: habit.parkedTabs.filter((t) => t.id !== rawMessage.id) });
        return { ok: true };
      }

      case 'CLEAR_PARKED_TABS': {
        const habit = await loadHabit();
        await saveHabit({ ...habit, parkedTabs: [] });
        return { ok: true };
      }

      case 'UNLOCK_ACCESSORY': {
        const [habit, settings] = await Promise.all([loadHabit(), loadSettings()]);
        const spec = ACCESSORY_COSTS[rawMessage.accessory];
        if (!spec) return { ok: false, error: 'Unknown accessory' };

        if (habit.unlockedAccessories.includes(rawMessage.accessory)) {
          const nextSettings = { ...settings, catAccessory: rawMessage.accessory };
          await saveSettings(nextSettings);
          await broadcastOverlay(await loadSession(), nextSettings);
          return { ok: true, habit, settings: nextSettings };
        }

        if (habit.treats < spec.cost) {
          return { ok: false, error: `Need ${spec.cost} treats to unlock ${spec.label}.` };
        }

        const nextHabit = {
          ...habit,
          treats: habit.treats - spec.cost,
          unlockedAccessories: [...habit.unlockedAccessories, rawMessage.accessory]
        };
        const nextSettings = { ...settings, catAccessory: rawMessage.accessory };
        await Promise.all([saveHabit(nextHabit), saveSettings(nextSettings)]);
        await broadcastOverlay(await loadSession(), nextSettings);
        return { ok: true, habit: nextHabit, settings: nextSettings };
      }

      case 'PET_CAT': {
        const habit = await loadHabit();
        const res = awardHangoutInteraction(habit);
        await saveHabit(res.habit);
        return { ok: true, bondXp: res.habit.bondXp, treats: res.habit.treats, earnedTreat: res.earnedTreat };
      }

      case 'PLAY_YARN': {
        const habit = await loadHabit();
        const res = awardHangoutInteraction(habit);
        await saveHabit(res.habit);
        return { ok: true, bondXp: res.habit.bondXp, treats: res.habit.treats, earnedTreat: res.earnedTreat };
      }

      case 'FEED_CAT': {
        const habit = await loadHabit();
        const res = feedCatSnack(habit);
        await saveHabit(res.habit);
        return { ok: true, bondXp: res.habit.bondXp, treats: res.habit.treats, gourmet: res.gourmet };
      }

      case 'BOOP_CAT': {
        const habit = await loadHabit();
        const nextHabit = { ...habit, bondXp: habit.bondXp + 1, lastCaredAt: Date.now() };
        await saveHabit(nextHabit);
        return { ok: true, bondXp: nextHabit.bondXp, treats: nextHabit.treats };
      }

      case 'TRIGGER_OVERLAY_ACTION': {
        const [activeTab, habit] = await Promise.all([getActiveTab(), loadHabit()]);
        let nextHabit = habit;
        let earnedTreat = false;
        let gourmet = false;
        if (rawMessage.action === 'pet' || rawMessage.action === 'yarn') {
          const res = awardHangoutInteraction(habit);
          nextHabit = res.habit;
          earnedTreat = res.earnedTreat;
          await saveHabit(nextHabit);
        } else if (rawMessage.action === 'feed') {
          const res = feedCatSnack(habit);
          nextHabit = res.habit;
          gourmet = res.gourmet;
          await saveHabit(nextHabit);
        } else if (rawMessage.action === 'boop') {
          nextHabit = { ...habit, bondXp: habit.bondXp + 1, lastCaredAt: Date.now() };
          await saveHabit(nextHabit);
        }
        if (activeTab?.id !== undefined) {
          await safeSendToTab(activeTab.id, {
            type: 'OVERLAY_ACTION',
            action: rawMessage.action
          });
        }
        return { ok: true, bondXp: nextHabit.bondXp, treats: nextHabit.treats, earnedTreat, gourmet };
      }

      case 'SET_SOUNDSCAPE': {
        const settings = await loadSettings();
        settings.soundscape = rawMessage.soundscape;
        settings.soundscapeVolume = Math.max(0, Math.min(1, rawMessage.volume));
        await saveSettings(settings);
        await offscreenManager.setSoundscape(settings.soundscape, settings.soundscapeVolume);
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
        const [session, settings] = await Promise.all([loadSession(), loadSettings()]);
        if (sender.tab?.id !== undefined) {
          await safeSendToTab(
            sender.tab.id,
            buildBaseOverlay(session, settings, defaultMoodForSession(session))
          );
        }
        return { ok: true };
      }

      case 'SAVE_CAT_POSITION': {
        const settings = await loadSettings();
        settings.catPosition = rawMessage.position;
        await saveSettings(settings);
        return { ok: true };
      }

      case 'SET_CAT_MINIMIZED': {
        const [settings, session] = await Promise.all([loadSettings(), loadSession()]);
        settings.catMinimized = rawMessage.minimized;
        await saveSettings(settings);
        await broadcastOverlay(session, settings);
        return { ok: true };
      }

      case 'RESET_STATS': {
        const fresh = createDefaultStats();
        await saveStats(fresh);
        return { ok: true, stats: fresh };
      }

      case 'SEMANTIC_DOWNLOAD': {
        const settings = await loadSettings();
        settings.semanticAi.status = 'downloading';
        settings.semanticAi.progress = 0;
        settings.semanticAi.lastError = null;
        await saveSettings(settings);

        const result = await offscreenManager.downloadModel();
        const latest = await loadSettings();
        if (result.ok) {
          latest.semanticAi.downloaded = true;
          latest.semanticAi.enabled = true;
          latest.semanticAi.status = 'ready';
          latest.semanticAi.progress = 100;
          latest.semanticAi.lastError = null;
          latest.semanticAi.lastUsedAt = Date.now();
        } else {
          latest.semanticAi.status = 'error';
          latest.semanticAi.lastError = result.error ?? 'Download failed';
        }
        await saveSettings(latest);
        return { ok: result.ok, error: result.error, settings: latest };
      }

      case 'SEMANTIC_DELETE': {
        await offscreenManager.deleteModel();
        clearSemanticCache();
        const latest = await loadSettings();
        latest.semanticAi = {
          enabled: false,
          downloaded: false,
          status: 'disabled',
          progress: 0,
          lastError: null,
          lastUsedAt: null
        };
        await saveSettings(latest);
        return { ok: true, settings: latest };
      }

      case 'SEMANTIC_TEST': {
        const res = await offscreenManager.scorePage(rawMessage.goal, rawMessage.sampleTitle);
        if (!res) {
          return { ok: false, error: 'Model is not loaded or timed out.' };
        }
        return { ok: true, result: res };
      }

      case 'OFFSCREEN_EMBED_STATUS': {
        const latest = await loadSettings();
        latest.semanticAi.status = rawMessage.status;
        if (rawMessage.progress !== undefined) {
          latest.semanticAi.progress = rawMessage.progress;
        }
        if (rawMessage.error !== undefined) {
          latest.semanticAi.lastError = rawMessage.error;
        }
        await saveSettings(latest);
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
