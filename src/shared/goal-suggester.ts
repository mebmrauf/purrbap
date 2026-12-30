import { DISTRACTION_KEYWORDS, DISTRACTION_SUBREDDITS, HIGH_RISK_HOSTS } from './constants';
import { keywordMatches } from './format';
import { hostMatches, normalizeHost } from './hash';

const SKIP_TITLES = new Set([
  'new tab',
  'extensions',
  'settings',
  'history',
  'downloads',
  'bookmarks',
  'youtube',
  'instagram',
  'facebook',
  'reddit',
  'x',
  'twitter',
  'tiktok',
  'google',
  'purrbap'
]);

function hasDistractionKeyword(rawTitle: string): boolean {
  const lower = rawTitle.toLowerCase();
  return DISTRACTION_KEYWORDS.some((kw) => keywordMatches(lower, kw));
}

/**
 * Returns true when a tab URL or title looks like a social feed, Shorts/Reels,
 * or entertainment page that should not be suggested or saved as a study anchor.
 */
export function isLikelyDistractionTab(rawUrl: string | undefined, rawTitle = ''): boolean {
  if (!rawUrl) return false;

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== 'http:' && protocol !== 'https:') {
    return false;
  }

  const host = normalizeHost(parsed.hostname);
  const path = parsed.pathname.toLowerCase();

  if (HIGH_RISK_HOSTS.some((p) => hostMatches(host, p))) {
    return true;
  }

  if (hostMatches(host, 'youtube.com') || hostMatches(host, 'youtu.be')) {
    const isWatchPage =
      (hostMatches(host, 'youtube.com') && path.startsWith('/watch')) ||
      (hostMatches(host, 'youtu.be') && path.length > 1);
    if (!isWatchPage) return true;
    return hasDistractionKeyword(rawTitle);
  }

  if (hostMatches(host, 'reddit.com')) {
    if (path === '/' || path.startsWith('/r/popular') || path.startsWith('/r/all')) {
      return true;
    }
    const subMatch = path.match(/^\/r\/([a-z0-9_]+)/i);
    const sub = subMatch?.[1]?.toLowerCase();
    if (sub && DISTRACTION_SUBREDDITS.has(sub)) return true;
    return hasDistractionKeyword(rawTitle);
  }

  return false;
}

/**
 * Derives a clean, short suggested study goal from the active tab title or PDF filename.
 */
export function suggestGoalFromTab(rawTitle: string | undefined, rawUrl: string | undefined): string {
  if (isLikelyDistractionTab(rawUrl, rawTitle)) {
    return '';
  }

  let candidate = (rawTitle ?? '').trim();

  if ((!candidate || SKIP_TITLES.has(candidate.toLowerCase())) && rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      const lastSegment = parsed.pathname.split('/').filter(Boolean).pop() ?? '';
      if (lastSegment.toLowerCase().endsWith('.pdf')) {
        candidate = decodeURIComponent(lastSegment.replace(/\.pdf$/i, ''));
      }
    } catch {
      return '';
    }
  }

  // Strip common app suffixes
  candidate = candidate
    .replace(/\s*[|\-:]\s*(YouTube|Instagram|Facebook|Reddit|Google Docs|Google Drive|Notion|Wikipedia|GitHub|Stack Overflow|Canvas|Coursera|Khan Academy).*$/i, '')
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!candidate || SKIP_TITLES.has(candidate.toLowerCase())) {
    return '';
  }

  return candidate.slice(0, 64);
}
