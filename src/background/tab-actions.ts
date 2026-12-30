import type { SessionState, Settings } from '../shared/types';

const BLOCKED_PAGE = 'pages/blocked.html';

export interface SwatResult {
  closedTabId: number;
  switchedToTabId: number | null;
  redirectedInstead: boolean;
}

export async function executeSafeTabSwat(
  tabId: number,
  reason: string,
  session: SessionState,
  settings: Settings
): Promise<SwatResult> {
  const blockedUrl = `${chrome.runtime.getURL(BLOCKED_PAGE)}?reason=${encodeURIComponent(reason)}&goal=${encodeURIComponent(session.goal)}`;

  let tab: chrome.tabs.Tab | undefined;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch {
    return { closedTabId: tabId, switchedToTabId: null, redirectedInstead: false };
  }

  // Respect pinned tabs by redirecting instead of removing them
  if (settings.respectPinnedTabs && tab.pinned) {
    await chrome.tabs.update(tabId, { url: blockedUrl });
    return { closedTabId: tabId, switchedToTabId: tabId, redirectedInstead: true };
  }

  const windowTabs = await chrome.tabs.query({ windowId: tab.windowId });
  const otherTabs = windowTabs.filter((t) => t.id !== tabId && t.id !== undefined);

  // Never close the only remaining tab in a browser window
  if (otherTabs.length === 0) {
    await chrome.tabs.update(tabId, { url: blockedUrl });
    return { closedTabId: tabId, switchedToTabId: tabId, redirectedInstead: true };
  }

  // Prefer returning straight to the remembered study tab if it still exists
  let targetStudyTabId: number | null = null;
  if (
    session.lastStudyTabId !== null &&
    session.lastStudyTabId !== tabId &&
    otherTabs.some((t) => t.id === session.lastStudyTabId)
  ) {
    targetStudyTabId = session.lastStudyTabId;
  } else {
    targetStudyTabId = otherTabs[otherTabs.length - 1].id ?? null;
  }

  if (targetStudyTabId !== null) {
    try {
      await chrome.tabs.update(targetStudyTabId, { active: true });
    } catch {
      targetStudyTabId = null;
    }
  }

  try {
    await chrome.tabs.remove(tabId);
  } catch {
    // Tab may already have been closed by the user
  }

  return {
    closedTabId: tabId,
    switchedToTabId: targetStudyTabId,
    redirectedInstead: false
  };
}
