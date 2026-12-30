import type { OverlayActionMessage, OverlayPushMessage, PurrBapSnapshot, RuntimeRequest } from '../shared/types';
import { extractPageMeta, getActiveYouTubeMiniplayerKey } from './metadata';
import { PurrBapOverlay } from './overlay';
import { unlockAudio } from './sound';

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

// Guard against duplicate injection
const win = window as unknown as { __purrbapLoaded?: boolean };
if (!win.__purrbapLoaded) {
  win.__purrbapLoaded = true;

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
    onQuickFocus: () => void sendRuntime({ type: 'START_SESSION', goal: '', durationMinutes: 25, breakMinutes: 5 }),
    onSavePosition: (position) => void sendRuntime({ type: 'SAVE_CAT_POSITION', position }),
    onSetMinimized: (minimized) => void sendRuntime({ type: 'SET_CAT_MINIMIZED', minimized })
  });

  let lastUrl = '';
  let lastActiveStudying = false;
  let reportDebounce: number | null = null;

  function reportCurrentPage(): void {
    if (document.hidden) return;
    const meta = extractPageMeta();
    // Skip transient YouTube watch state before title finishes updating
    if (
      meta.siteContext.platform === 'youtube' &&
      meta.pathname.startsWith('/watch') &&
      meta.title.toLowerCase() === 'youtube' &&
      !meta.heading
    ) {
      window.setTimeout(() => {
        if (!document.hidden) sendRuntime({ type: 'PAGE_META', meta: extractPageMeta() });
      }, 650);
      return;
    }
    sendRuntime({ type: 'PAGE_META', meta });
  }

  function scheduleReport(delayMs = 450, force = false): void {
    if (reportDebounce !== null) clearTimeout(reportDebounce);
    reportDebounce = window.setTimeout(() => {
      if (force || window.location.href !== lastUrl || !lastUrl) {
        lastUrl = window.location.href;
        reportCurrentPage();
      }
    }, delayMs);
  }

  // Receive state pushes and companion actions from the background service worker
  chrome.runtime.onMessage.addListener((msg: OverlayPushMessage | OverlayActionMessage) => {
    if (!msg) return;
    if (msg.type === 'OVERLAY_ACTION') {
      overlay.triggerExternalAction(msg.action, msg.text);
      return;
    }
    if (msg.type === 'OVERLAY_UPDATE') {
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
    if (!document.hidden && window.location.href !== lastUrl) {
      scheduleReport(300);
    }
  });

  // Live cursor-tracking eyes, head tilt & mini mouse (both mousemove & pointermove for reliability)
  const onMove = (e: MouseEvent) => {
    if (document.hidden) return;
    overlay.trackPointer(e.clientX, e.clientY);
  };
  window.addEventListener('mousemove', onMove, { passive: true, capture: true });
  document.addEventListener('pointermove', onMove, { passive: true, capture: true });

  // Privacy-safe typing pulse: NEVER stores, logs, or sends typed characters
  let lastPulseAt = 0;
  function isSensitiveField(el: Element | null): boolean {
    if (!el) return false;
    const tag = el.tagName.toLowerCase();
    if (tag !== 'input' && tag !== 'textarea') return false;
    const input = el as HTMLInputElement;
    const type = (input.type || '').toLowerCase();
    const ac = (input.autocomplete || '').toLowerCase();
    return (
      type === 'password' ||
      ac.includes('password') ||
      ac.includes('cc-') ||
      ac === 'one-time-code'
    );
  }

  function safeKeyLabel(e: KeyboardEvent): string {
    if (isSensitiveField(document.activeElement)) return 'key';
    if (e.key === ' ') return 'space';
    if (e.key === 'Enter') return 'return';
    if (e.key === 'Backspace') return 'back';
    if (e.key === 'Tab') return 'tab';
    if (e.key === 'Shift') return 'shift';
    return 'tap';
  }

  // Proactively unlock Web Audio on first user interaction on any site
  window.addEventListener('pointerdown', unlockAudio, { passive: true, capture: true, once: true });
  window.addEventListener('keydown', unlockAudio, { passive: true, capture: true, once: true });

  window.addEventListener(
    'keydown',
    (e) => {
      if (document.hidden) return;
      const now = Date.now();
      if (now - lastPulseAt < 70) return;
      lastPulseAt = now;
      overlay.pulseTyping(safeKeyLabel(e));
    },
    { passive: true, capture: true }
  );

  // Lightweight SPA navigation watcher (YouTube, Instagram, Reddit, X)
  const originalPushState = history.pushState;
  history.pushState = function (...args) {
    originalPushState.apply(this, args);
    scheduleReport();
  };
  const originalReplaceState = history.replaceState;
  history.replaceState = function (...args) {
    originalReplaceState.apply(this, args);
    scheduleReport();
  };
  window.addEventListener('popstate', () => scheduleReport(), { passive: true });
  window.addEventListener('yt-navigate-finish', () => scheduleReport(850), { passive: true });

  // Lightweight YouTube miniplayer watcher (only runs on YouTube when visible)
  if (window.location.hostname.includes('youtube.com')) {
    let lastMiniKey = '';
    window.setInterval(() => {
      if (document.hidden) return;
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

  // Hydrate immediately on load so the cat appears right away on study tabs
  void sendRuntime<PurrBapSnapshot>({ type: 'GET_SNAPSHOT' }).then((snap) => {
    if (!snap || !snap.session || !snap.settings) return;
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
      focusLensEnabled: snap.settings.focusLensEnabled,
      goal: snap.session.goal,
      endsAt: snap.session.endsAt,
      pausedRemainingMs: snap.session.pausedRemainingMs,
      minimized: snap.settings.catMinimized,
      position: snap.settings.catPosition,
      soundEnabled: snap.settings.soundEnabled,
      typingSound: snap.settings.typingSound
    });
  });

  // Initial check on visible load
  scheduleReport();
}
