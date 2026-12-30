import {
  BOUNCE_WINDOW_MS,
  DISTRACTION_KEYWORDS,
  STOPWORDS,
  STRICTNESS_CONFIG,
  STUDY_KEYWORDS
} from '../../shared/constants';
import { keywordMatches } from '../../shared/format';
import { normalizeHost } from '../../shared/hash';
import type { PageMeta, SessionState, Settings, Verdict } from '../../shared/types';
import { analyzeSiteSignal } from './site-adapters';

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

function roughStem(word: string): string {
  // Only apply English suffix stripping to ASCII tokens so Bangla/non-Latin words stay intact
  if (word.length <= 4 || /[^\x00-\x7f]/.test(word)) return word;
  return word.replace(/(ing|tion|sions|ment|ness|ies|es|s|ed)$/, '');
}

function phraseHits(haystack: string, phrases: string[]): number {
  let count = 0;
  for (const phrase of phrases) {
    if (keywordMatches(haystack, phrase)) count++;
  }
  return count;
}

function goalOverlapScore(goal: string, weightedText: { text: string; weight: number }[]): number {
  const goalTokens = tokenize(goal).map(roughStem);
  if (goalTokens.length === 0) return 0;

  const uniqueGoal = Array.from(new Set(goalTokens));
  const preparedChunks = weightedText.map((chunk) => ({
    weight: chunk.weight,
    tokens: tokenize(chunk.text).map(roughStem)
  }));
  let matchedWeight = 0;

  for (const token of uniqueGoal) {
    let best = 0;
    for (const chunk of preparedChunks) {
      if (chunk.tokens.some((t) => t === token || (t.length >= 4 && token.length >= 4 && (t.startsWith(token) || token.startsWith(t))))) {
        best = Math.max(best, chunk.weight);
      }
    }
    matchedWeight += best;
  }

  return Math.min(1, matchedWeight / uniqueGoal.length);
}

export function evaluateTier1(
  meta: PageMeta,
  session: SessionState,
  settings: Settings,
  now = Date.now()
): Verdict {
  const host = normalizeHost(meta.hostname);
  const site = analyzeSiteSignal(meta);
  const config = STRICTNESS_CONFIG[settings.strictness];

  const combinedLower = [
    meta.title,
    meta.heading,
    meta.description,
    meta.siteContext.channel ?? '',
    meta.siteContext.subreddit ?? '',
    meta.pathname
  ]
    .join(' ')
    .toLowerCase();

  // Compute topic relevance against the user's stated focus goal
  const goalScore = goalOverlapScore(session.goal, [
    { text: meta.title, weight: 1.0 },
    { text: meta.heading, weight: 0.9 },
    { text: meta.siteContext.channel ?? '', weight: 0.8 },
    { text: meta.siteContext.subreddit ?? '', weight: 0.9 },
    { text: meta.description, weight: 0.65 },
    { text: meta.pathname.replace(/[-_/]/g, ' '), weight: 0.5 }
  ]);

  const studyHits = phraseHits(combinedLower, STUDY_KEYWORDS);
  const distractionHits = phraseHits(combinedLower, DISTRACTION_KEYWORDS);

  let studyScore = Math.min(1, goalScore * 0.78 + Math.min(0.45, studyHits * 0.16));
  let distractionRisk = site.baseRisk;

  // Adjust risk with keyword signals (but never let keywords rescue hard feeds like Reels/Shorts)
  if (!site.hardDistraction) {
    distractionRisk -= goalScore * 0.52;
    distractionRisk -= Math.min(0.32, studyHits * 0.12);
    distractionRisk += Math.min(0.35, distractionHits * 0.16);
  }

  // Bounce-back penalty: reopening a flagged host within 60s raises risk
  const lastBounce = session.lastBounceByHost[host];
  if (lastBounce && now - lastBounce < BOUNCE_WINDOW_MS) {
    distractionRisk += 0.12;
  }

  distractionRisk = Math.max(0, Math.min(1, distractionRisk));
  studyScore = Math.max(0, Math.min(1, studyScore));

  // Hard distraction feeds (Reels, Shorts, TikTok, meme subreddits)
  if (site.hardDistraction) {
    const strikes = (session.strikesByHost[host] ?? 0) + 1;
    const action = strikes >= config.swatStrikeThreshold || distractionRisk >= config.instantSwatRiskThreshold
      ? 'swat'
      : 'warn';
    return {
      action,
      tier: 1,
      confidence: 0.94,
      studyScore,
      distractionRisk,
      reason: `${site.label} does not match your study session`
    };
  }

  // Clear study match
  if (studyScore >= 0.52 && distractionRisk < config.warnRiskThreshold) {
    return {
      action: 'allow',
      tier: 1,
      confidence: 0.85,
      studyScore,
      distractionRisk,
      reason: goalScore >= 0.35
        ? `Matches your goal: ${session.goal || 'studying'}`
        : `Looks educational (${site.label})`
    };
  }

  // Clear safe general page
  if (distractionRisk < 0.36) {
    return {
      action: 'allow',
      tier: 1,
      confidence: 0.78,
      studyScore,
      distractionRisk,
      reason: `Low distraction risk on ${site.label}`
    };
  }

  // Clear high distraction risk
  if (distractionRisk >= config.warnRiskThreshold + 0.18) {
    const strikes = (session.strikesByHost[host] ?? 0) + 1;
    return {
      action: strikes >= config.swatStrikeThreshold ? 'swat' : 'warn',
      tier: 1,
      confidence: 0.86,
      studyScore,
      distractionRisk,
      reason: `${site.label} looks off-task`
    };
  }

  // Ambiguous band: eligible for optional Tier 2 on-device semantic model
  return {
    action: 'ambiguous',
    tier: 1,
    confidence: 0.45,
    studyScore,
    distractionRisk,
    reason: `Unclear whether ${site.label} fits your study goal`
  };
}
