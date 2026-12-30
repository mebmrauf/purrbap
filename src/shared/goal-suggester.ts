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

/**
 * Derives a clean, short suggested study goal from the active tab title or PDF filename.
 */
export function suggestGoalFromTab(rawTitle: string | undefined, rawUrl: string | undefined): string {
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
    .replace(/\s*[|\-:]\s*(YouTube|Google Docs|Google Drive|Notion|Wikipedia|GitHub|Stack Overflow|Canvas|Coursera|Khan Academy).*$/i, '')
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!candidate || SKIP_TITLES.has(candidate.toLowerCase())) {
    return '';
  }

  return candidate.slice(0, 64);
}
