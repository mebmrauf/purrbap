/**
 * Fast non-cryptographic FNV-1a 32-bit string hash used for LRU cache keys.
 */
export function fastHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function normalizeHost(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
}

export function hostMatches(hostname: string, pattern: string): boolean {
  const h = normalizeHost(hostname);
  const p = normalizeHost(pattern);
  if (!h || !p) return false;
  return h === p || h.endsWith(`.${p}`);
}
