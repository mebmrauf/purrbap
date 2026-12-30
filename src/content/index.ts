import type { OverlayPushMessage, RuntimeRequest } from '../shared/types';
import { extractPageMeta, getActiveYouTubeMiniplayerKey } from './metadata';
import { PurrBapOverlay } from './overlay';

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
    onSavePosition: (position) => void sendRuntime({ type: 'SAVE_CAT_POSITION', position }),
    onSetMinimized: (minimized) => void sendRuntime({ type: 'SET_CAT_MINIMIZED', minimized })
  });

  let lastUrl = '';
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

  function scheduleReport(delayMs = 450): void {
    if (reportDebounce !== null) clearTimeout(reportDebounce);
    reportDebounce = window.setTimeout(() => {
      if (window.location.href !== lastUrl || !lastUrl) {
        lastUrl = window.location.href;
        reportCurrentPage();
      }
    }, delayMs);
  }

  // Receive state pushes from the background service worker
  chrome.runtime.onMessage.addListener((msg: OverlayPushMessage) => {
    if (msg && msg.type === 'OVERLAY_UPDATE') {
      overlay.applyUpdate(msg);
    }
  });

  // Pause animations & listeners when tab is not visible (saves CPU & battery)
  document.addEventListener('visibilitychange', () => {
    overlay.setPausedForHidden(document.hidden);
    if (!document.hidden && window.location.href !== lastUrl) {
      scheduleReport(300);
    }
  });

  // Privacy-safe typing pulse: NEVER reads or stores event.key characters
  let lastPulseAt = 0;
  document.addEventListener(
    'keydown',
    () => {
      if (document.hidden) return;
      const now = Date.now();
      if (now - lastPulseAt < 75) return;
      lastPulseAt = now;
      overlay.pulseTyping();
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

  // Initial check on visible load
  scheduleReport();
}
