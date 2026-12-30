export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function isSafeHttpUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string' || !rawUrl || rawUrl.length > 2048) return false;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function stripUrlForPrivacy(rawUrl: string | undefined): string | null {
  if (!rawUrl || !isSafeHttpUrl(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl);
    let safe = `${parsed.protocol}//${parsed.hostname}${parsed.pathname}`;
    if (parsed.hostname.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) safe += `?v=${encodeURIComponent(v.slice(0, 32))}`;
    }
    return safe.slice(0, 2048);
  } catch {
    return null;
  }
}

export function sanitizeNonNegInt(value: unknown, fallback = 0, max = 1_000_000): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(max, Math.floor(n));
}

export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function keywordMatches(haystackLower: string, keyword: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return false;
  if (kw.includes(' ')) return haystackLower.includes(kw);
  // Word-boundary match avoids false positives like "ost" in "post" or "call" in "callback"
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegex(kw)}(?![\\p{L}\\p{N}])`, 'u');
  return re.test(haystackLower);
}

export function phraseWordsMatch(typed: string | undefined, expected: string, allowEmptyFallback = false): boolean {
  const cleanTyped = (typed ?? '').trim().toLowerCase();
  const cleanExpected = expected.trim().toLowerCase();
  if (!cleanExpected) {
    return allowEmptyFallback ? cleanTyped === 'focus' || cleanTyped.length >= 4 : true;
  }
  if (cleanTyped === cleanExpected) return true;
  const words = cleanExpected.split(/\s+/).filter((w) => w.length >= 3);
  if (words.length === 0) return cleanTyped === cleanExpected || (allowEmptyFallback && cleanTyped.length >= 3);
  return words.filter((w) => cleanTyped.includes(w)).length / words.length >= 0.7;
}
