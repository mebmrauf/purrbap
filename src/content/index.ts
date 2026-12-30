import type { OverlayActionMessage, OverlayPushMessage, PurrBapSnapshot, RuntimeRequest, SessionPhase } from '../shared/types';
import { extractPageMeta, getActiveYouTubeMiniplayerKey } from './metadata';
import { PurrBapOverlay } from './overlay';
import { isAudioRunning, unlockAudio } from './sound';

function tryCloseYouTubeMiniplayer(): boolean {
  if (!window.location.hostname.includes('youtube.com')) return false;
  const mini =
    document.querySelector('ytd-miniplayer[active]') ||
    document.querySelector('ytd-miniplayer');
  if (!mini) return false;
  const rect = mini.getBoundingClientRect();
  if (rect.width < 80 || rect.height < 60) return false;

  // Pause playing video immediately
  document.querySelectorAll('video').forEach((v) => {
    try {
      v.pause();
    } catch {
      // Ignore media errors
    }
  });

  // Click YouTube's miniplayer close button if present
  const closeBtn = mini.querySelector(
    'button[aria-label*="Close" i], .ytp-miniplayer-close-button, button.close-button'
  ) as HTMLButtonElement | null;
  if (closeBtn) {
    closeBtn.click();
    return true;
  }
  return false;
}

function sendRuntime<T = { ok: boolean }>(message: RuntimeRequest): Promise<T> {
  try {
    return (chrome.runtime.sendMessage(message) as Promise<T>).catch(() => ({ ok: false } as T));
  } catch {
    return Promise.resolve({ ok: false } as T);
  }
}

function getDeepActiveElement(eventTarget?: EventTarget | null): Element | null {
  if (eventTarget instanceof Element) return eventTarget;
  let el: Element | null = document.activeElement;
  while (el && el.shadowRoot && el.shadowRoot.activeElement) {
    el = el.shadowRoot.activeElement;
  }
  return el;
}

const SENSITIVE_ATTR_RE = /\b(pin|otp|cvv|cvc|passcode|2fa|totp|mfa|secret|security[-_\s]?code)\b/i;

function isSensitiveField(el: Element | null): boolean {
  if (!el) return false;
  const htmlEl = el as HTMLElement;
  if (htmlEl.isContentEditable) {
    const editableHost = htmlEl.closest('[contenteditable="true"], [contenteditable=""]') as HTMLElement | null;
    const hints = [
      htmlEl.getAttribute('name') || '',
      htmlEl.id || '',
      htmlEl.getAttribute('aria-label') || '',
      htmlEl.getAttribute('placeholder') || '',
      editableHost?.getAttribute('aria-label') || '',
      editableHost?.id || ''
    ].join(' ');
    return SENSITIVE_ATTR_RE.test(hints);
  }
  const tag = el.tagName.toLowerCase();
  if (tag !== 'input' && tag !== 'textarea') return false;
  const input = el as HTMLInputElement;
  const type = (input.type || '').toLowerCase();
  const mode = (input.inputMode || '').toLowerCase();
  const acTokens = (input.autocomplete || '').toLowerCase().split(/\s+/).filter(Boolean);
  const hints = `${input.name || ''} ${input.id || ''} ${input.getAttribute('aria-label') || ''} ${input.placeholder || ''}`;

  if (type === 'password' || type === 'tel' || type === 'number') return true;
  if (mode === 'numeric' || mode === 'decimal') return true;
  if (acTokens.some((tok) => tok.includes('password') || tok.startsWith('cc-') || tok === 'one-time-code')) {
    return true;
  }
  return SENSITIVE_ATTR_RE.test(hints);
}

function safeKeyLabel(e: KeyboardEvent): string {
  if (e.key === ' ') return 'space';
  if (e.key === 'Enter') return 'return';
  if (e.key === 'Backspace') return 'back';
  if (e.key === 'Tab') return 'tab';
  if (e.key === 'Shift') return 'shift';
  return 'tap';
}

function urlWithoutHash(href: string): string {
  const hashIdx = href.indexOf('#');
  return hashIdx === -1 ? href : href.slice(0, hashIdx);
}

// Guard against duplicate injection
const win = window as unknown as { __purrbapLoaded?: boolean };
if (!win.__purrbapLoaded) {
  win.__purrbapLoaded = true;

  let currentPhase: SessionPhase = 'idle';
  let currentSoundEnabled = false;
  let lastUrl = '';
  let lastActiveStudying = false;
  let reportDebounce: number | null = null;
  let retryReportTimer: number | null = null;
  let audioUnlocked = false;

  const overlay = new PurrBapOverlay({
    onCloseTab: (hostname, reason, url, title) => {
      if (url.includes('watch?mini=') && tryCloseYouTubeMiniplayer()) {
        void sendRuntime({ type: 'STARE_DONE' });
        return;
      }
      void sendRuntime({ type: 'USER_CLOSE_CURRENT_TAB', hostname, reason, url, title });
    },
    onParkTab: (url, title, hostname, reason) =>
      void sendRuntime({ type: 'USER_PARK_TAB', url, title, hostname, reason }),
    onRequestExcuse: (hostname, reason, typedGoal) =>
      sendRuntime<{ ok: boolean; approved?: boolean; reply?: string }>({
        type: 'USER_REQUEST_EXCUSE',
        hostname,
        reason,
        typedGoal
      }),
    onWarningTimeout: (hostname, reason, url, title) => {
      if (url.includes('watch?mini=') && tryCloseYouTubeMiniplayer()) {
        void sendRuntime({ type: 'STARE_DONE' });
        return;
      }
      void sendRuntime({ type: 'WARNING_TIMEOUT', hostname, reason, url, title });
    },
    onSwatDone: (hostname, reason, url, title) => {
      if (url.includes('watch?mini=') && tryCloseYouTubeMiniplayer()) {
        void sendRuntime({ type: 'STARE_DONE' });
        return;
      }
      void sendRuntime({ type: 'SWAT_ANIMATION_DONE', hostname, reason, url, title });
    },
    onStareDone: () => void sendRuntime({ type: 'STARE_DONE' }),
    onPetCat: () => void sendRuntime({ type: 'PET_CAT' }),
    onPlayYarn: () => void sendRuntime({ type: 'PLAY_YARN' }),
    onFeedCat: () => void sendRuntime({ type: 'FEED_CAT' }),
    onBoopCat: () => void sendRuntime({ type: 'BOOP_CAT' }),
    onBreathComplete: () => void sendRuntime({ type: 'LOG_BREATH' }),
    onSavePosition: (position) => void sendRuntime({ type: 'SAVE_CAT_POSITION', position }),
    onSetMinimized: (minimized) => void sendRuntime({ type: 'SET_CAT_MINIMIZED', minimized })
  });

  function reportCurrentPage(): void {
    // Only inspect & send page metadata during an active focus session (matches PRIVACY.md)
    if (document.hidden || currentPhase !== 'studying') return;
    if (retryReportTimer !== null) {
      clearTimeout(retryReportTimer);
      retryReportTimer = null;
    }
    const meta = extractPageMeta();
    // Skip transient YouTube watch state before title finishes updating
    if (
      meta.siteContext.platform === 'youtube' &&
      meta.pathname.startsWith('/watch') &&
      meta.title.toLowerCase() === 'youtube' &&
      !meta.heading
    ) {
      retryReportTimer = window.setTimeout(() => {
        retryReportTimer = null;
        if (!document.hidden && currentPhase === 'studying') {
          sendRuntime({ type: 'PAGE_META', meta: extractPageMeta() });
        }
      }, 650);
      return;
    }
    sendRuntime({ type: 'PAGE_META', meta });
  }

  function scheduleReport(delayMs = 450, force = false): void {
    if (currentPhase !== 'studying' && !force) return;
    if (reportDebounce !== null) clearTimeout(reportDebounce);
    reportDebounce = window.setTimeout(() => {
      reportDebounce = null;
      const base = urlWithoutHash(window.location.href);
      if (force || base !== lastUrl || !lastUrl) {
        lastUrl = base;
        reportCurrentPage();
      }
    }, delayMs);
  }

  // Receive state pushes and companion actions from the background service worker
  chrome.runtime.onMessage.addListener((msg: OverlayPushMessage | OverlayActionMessage, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id || !msg) return;
    if (msg.type === 'OVERLAY_ACTION') {
      overlay.triggerExternalAction(msg.action, msg.text, msg.giftKind);
      sendResponse({ ok: true, soundRunning: isAudioRunning() });
      return;
    }
    if (msg.type === 'OVERLAY_UPDATE') {
      currentPhase = msg.phase;
      currentSoundEnabled = msg.soundEnabled && !msg.quietMode;
      overlay.applyUpdate(msg);
      const nowActiveStudying = msg.phase === 'studying' && msg.pausedRemainingMs === null;
      const isIdleTransition =
        msg.mood !== 'warning' &&
        msg.mood !== 'swatting' &&
        msg.mood !== 'staring' &&
        msg.mood !== 'excuse';
      // Re-classify immediately when a focus session starts or resumes on a visible tab
      if (nowActiveStudying && !lastActiveStudying && !document.hidden && isIdleTransition) {
        scheduleReport(150, true);
      }
      lastActiveStudying = nowActiveStudying;
    }
  });

  // Pause animations & listeners when tab is not visible (saves CPU & battery)
  document.addEventListener('visibilitychange', () => {
    overlay.setPausedForHidden(document.hidden);
    if (!document.hidden && currentPhase === 'studying' && urlWithoutHash(window.location.href) !== lastUrl) {
      scheduleReport(300);
    }
  });

  // Single passive pointermove listener (no duplicate mousemove thrash)
  document.addEventListener(
    'pointermove',
    (e) => {
      if (document.hidden) return;
      overlay.trackPointer(e.clientX, e.clientY);
    },
    { passive: true, capture: true }
  );

  window.addEventListener(
    'scroll',
    () => {
      if (!document.hidden) overlay.handleScroll();
    },
    { passive: true }
  );

  const maybeUnlockAudio = () => {
    if (audioUnlocked || !currentSoundEnabled) return;
    audioUnlocked = true;
    unlockAudio(true);
  };
  window.addEventListener('pointerdown', maybeUnlockAudio, { passive: true, capture: true });

  // Privacy-safe typing pulse: NEVER stores, logs, or sends typed characters
  let lastPulseAt = 0;
  window.addEventListener(
    'keydown',
    (e) => {
      if (document.hidden || !overlay.isVisible()) return;
      const pathTarget = typeof e.composedPath === 'function' ? e.composedPath()[0] : e.target;
      // Suppress both animation and sound completely inside password/PIN/OTP/numeric fields
      if (isSensitiveField(getDeepActiveElement(pathTarget))) return;
      maybeUnlockAudio();
      const now = Date.now();
      if (now - lastPulseAt < 70) return;
      lastPulseAt = now;
      overlay.pulseTyping(safeKeyLabel(e));
    },
    { passive: true, capture: true }
  );

  // Lightweight SPA navigation watcher (YouTube, Instagram, Reddit, X)
  const onHistoryChange = () => {
    if (currentPhase !== 'studying') return;
    const base = urlWithoutHash(window.location.href);
    if (base === lastUrl) return;
    scheduleReport();
  };
  const originalPushState = history.pushState;
  history.pushState = function (...args) {
    originalPushState.apply(this, args);
    onHistoryChange();
  };
  const originalReplaceState = history.replaceState;
  history.replaceState = function (...args) {
    originalReplaceState.apply(this, args);
    onHistoryChange();
  };
  window.addEventListener('popstate', onHistoryChange, { passive: true });
  window.addEventListener('yt-navigate-finish', () => scheduleReport(850), { passive: true });

  // Lightweight YouTube miniplayer watcher (only checks during active focus sessions)
  if (window.location.hostname.includes('youtube.com')) {
    let lastMiniKey = '';
    window.setInterval(() => {
      if (document.hidden || currentPhase !== 'studying') return;
      const key = getActiveYouTubeMiniplayerKey();
      if (key && key !== lastMiniKey) {
        lastMiniKey = key;
        reportCurrentPage();
      } else if (!key && lastMiniKey) {
        lastMiniKey = '';
        reportCurrentPage();
      }
    }, 2000);
  }

  // Keep overlay in sync if storage updates while a broadcast message is missed
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local' || !changes.purrbap_settings) return;
    void sendRuntime<PurrBapSnapshot>({ type: 'GET_SNAPSHOT' }).then((snap) => {
      if (!snap || !snap.session || !snap.settings) return;
      currentPhase = snap.session.phase;
      currentSoundEnabled = snap.settings.soundEnabled && !snap.settings.quietMode;
      overlay.applyUpdate({
        type: 'OVERLAY_UPDATE',
        phase: snap.session.phase,
        mood: snap.session.phase === 'break' ? 'break' : 'studying',
        breed: snap.settings.catBreed,
        persona: snap.settings.catPersona,
        accessory: snap.settings.catAccessory,
        catName: snap.settings.catName,
        companionLang: snap.settings.companionLang,
        showWhenIdle: snap.settings.showWhenIdle,
        companionPaused: snap.settings.companionPaused,
        partnerCatEnabled: snap.settings.partnerCatEnabled,
        roamingEnabled: snap.settings.roamingEnabled,
        focusLensEnabled: snap.settings.focusLensEnabled,
        goal: snap.session.goal,
        endsAt: snap.session.endsAt,
        pausedRemainingMs: snap.session.pausedRemainingMs,
        minimized: snap.settings.catMinimized,
        position: snap.settings.catPosition,
        soundEnabled: snap.settings.soundEnabled,
        quietMode: snap.settings.quietMode,
        sfxVolume: snap.settings.sfxVolume,
        typingSound: snap.settings.typingSound,
        soundscape: snap.settings.soundscape,
        roomTheme: snap.settings.roomTheme,
        roomProps: snap.settings.roomProps,
        showRoomOnPages: snap.settings.showRoomOnPages,
        interventionStyle: snap.settings.interventionStyle,
        activeToy: snap.habit.activeToy
      });
    });
  });

  // Hydrate immediately on load so the cat appears right away
  void sendRuntime<PurrBapSnapshot>({ type: 'GET_SNAPSHOT' }).then((snap) => {
    if (!snap || !snap.session || !snap.settings) return;
    currentPhase = snap.session.phase;
    currentSoundEnabled = snap.settings.soundEnabled && !snap.settings.quietMode;
    lastActiveStudying =
      snap.session.phase === 'studying' && snap.session.pausedRemainingMs === null;
    overlay.applyUpdate({
      type: 'OVERLAY_UPDATE',
      phase: snap.session.phase,
      mood: snap.session.phase === 'break' ? 'break' : 'studying',
      breed: snap.settings.catBreed,
      persona: snap.settings.catPersona,
      accessory: snap.settings.catAccessory,
      catName: snap.settings.catName,
      companionLang: snap.settings.companionLang,
      showWhenIdle: snap.settings.showWhenIdle,
      companionPaused: snap.settings.companionPaused,
      partnerCatEnabled: snap.settings.partnerCatEnabled,
      roamingEnabled: snap.settings.roamingEnabled,
      focusLensEnabled: snap.settings.focusLensEnabled,
      goal: snap.session.goal,
      endsAt: snap.session.endsAt,
      pausedRemainingMs: snap.session.pausedRemainingMs,
      minimized: snap.settings.catMinimized,
      position: snap.settings.catPosition,
      soundEnabled: snap.settings.soundEnabled,
      quietMode: snap.settings.quietMode,
      sfxVolume: snap.settings.sfxVolume,
      typingSound: snap.settings.typingSound,
      soundscape: snap.settings.soundscape,
      roomTheme: snap.settings.roomTheme,
      roomProps: snap.settings.roomProps,
      showRoomOnPages: snap.settings.showRoomOnPages,
      interventionStyle: snap.settings.interventionStyle,
      activeToy: snap.habit.activeToy
    });
    if (lastActiveStudying) {
      scheduleReport(200, true);
    }
  });
}
