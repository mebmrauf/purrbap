import { BUILT_IN_STUDY_HOSTS } from '../../shared/constants';
import { hostMatches, normalizeHost } from '../../shared/hash';
import type { PageMeta, SessionState, Settings, Verdict } from '../../shared/types';

export function evaluateTier0(
  meta: PageMeta,
  session: SessionState,
  settings: Settings,
  now = Date.now()
): Verdict | null {
  const host = normalizeHost(meta.hostname);
  if (!host) {
    return {
      action: 'allow',
      tier: 0,
      confidence: 1,
      studyScore: 1,
      distractionRisk: 0,
      reason: 'Internal browser page'
    };
  }

  // 1. User explicit allowlist always wins
  if (settings.customAllowHosts.some((p) => hostMatches(host, p))) {
    return {
      action: 'allow',
      tier: 0,
      confidence: 1,
      studyScore: 1,
      distractionRisk: 0,
      reason: 'On your allowlist'
    };
  }

  // 2. Active timed Excuse Pass
  const pass = session.excusePasses[host];
  if (pass && pass.expiresAt > now) {
    return {
      action: 'allow',
      tier: 0,
      confidence: 1,
      studyScore: 0.7,
      distractionRisk: 0.2,
      reason: `Active excuse pass (${pass.reason || 'timed pass'})`
    };
  }

  // 3. Session-locked domains (hit strike cap earlier this session)
  if (session.lockedHosts.some((p) => hostMatches(host, p))) {
    return {
      action: 'swat',
      tier: 0,
      confidence: 1,
      studyScore: 0,
      distractionRisk: 1,
      reason: `${host} is locked until this focus session ends`
    };
  }

  // 4. User explicit blocklist
  if (settings.customBlockHosts.some((p) => hostMatches(host, p))) {
    return {
      action: 'swat',
      tier: 0,
      confidence: 1,
      studyScore: 0,
      distractionRisk: 0.99,
      reason: 'On your blocklist'
    };
  }

  // 5. PDF files and academic .edu / .ac.* hosts
  const lowerPath = meta.pathname.toLowerCase();
  if (
    lowerPath.endsWith('.pdf') ||
    host.endsWith('.edu') ||
    /\.ac\.[a-z]{2,}$/.test(host) ||
    BUILT_IN_STUDY_HOSTS.some((p) => hostMatches(host, p))
  ) {
    return {
      action: 'allow',
      tier: 0,
      confidence: 0.95,
      studyScore: 0.95,
      distractionRisk: 0.05,
      reason: 'Study or documentation site'
    };
  }

  return null;
}
