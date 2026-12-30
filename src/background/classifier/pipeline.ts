import {
  SEMANTIC_CACHE_MAX_ENTRIES,
  STRICTNESS_CONFIG
} from '../../shared/constants';
import { fastHash, normalizeHost } from '../../shared/hash';
import type { PageMeta, SessionState, Settings, Verdict } from '../../shared/types';
import { offscreenManager, type SemanticScoreResult } from '../offscreen-manager';
import { classifyWithGeminiNano } from './gemini-nano';
import { buildSemanticSummary } from './site-adapters';
import { evaluateTier0 } from './tier0-rules';
import { evaluateTier1 } from './tier1-heuristics';

export type SemanticScorer = (goal: string, summary: string) => Promise<SemanticScoreResult | null>;

class LruCache<T> {
  private map = new Map<string, T>();
  constructor(private readonly maxEntries: number) {}

  get(key: string): T | undefined {
    const val = this.map.get(key);
    if (val === undefined) return undefined;
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(key: string, value: T): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
    }
  }

  clear(): void {
    this.map.clear();
  }
}

const semanticCache = new LruCache<Verdict>(SEMANTIC_CACHE_MAX_ENTRIES);

export function clearSemanticCache(): void {
  semanticCache.clear();
}

export async function classifyPage(
  meta: PageMeta,
  session: SessionState,
  settings: Settings,
  semanticScorer: SemanticScorer = (g, s) => offscreenManager.scorePage(g, s),
  now = Date.now()
): Promise<Verdict> {
  // Tier 0: explicit rules, study hosts, excuse passes, session locks (< 0.1 ms)
  const tier0 = evaluateTier0(meta, session, settings, now);
  if (tier0) return tier0;

  // Tier 1: instant heuristics & topic overlap (< 1 ms)
  const tier1 = evaluateTier1(meta, session, settings, now);
  if (tier1.action !== 'ambiguous') {
    return tier1;
  }

  const host = normalizeHost(meta.hostname);
  const config = STRICTNESS_CONFIG[settings.strictness];
  const summary = buildSemanticSummary(meta);
  const cacheKey = `${fastHash(session.goal)}:${fastHash(host + meta.pathname)}:${fastHash(meta.title)}`;

  // Tier 2A: zero-download Chrome built-in AI (Gemini Nano) when available and enabled
  if (settings.geminiNanoEnabled && session.goal.trim().length >= 2) {
    const cached = semanticCache.get(cacheKey);
    if (cached) return cached;

    const nano = await classifyWithGeminiNano(session.goal, summary);
    if (nano) {
      const strikes = (session.strikesByHost[host] ?? 0) + 1;
      const verdict: Verdict = nano.allow
        ? {
            action: 'allow',
            tier: 2,
            confidence: 0.86,
            studyScore: 0.8,
            distractionRisk: 0.2,
            reason: nano.reason
          }
        : {
            action: strikes >= config.swatStrikeThreshold ? 'swat' : 'warn',
            tier: 2,
            confidence: 0.86,
            studyScore: 0.15,
            distractionRisk: Math.max(tier1.distractionRisk, 0.82),
            reason: nano.reason
          };
      semanticCache.set(cacheKey, verdict);
      return verdict;
    }
  }

  // Tier 2B: strictly opt-in downloaded on-device semantic embeddings (only for ambiguous pages)
  const aiReady = settings.semanticAi.enabled && settings.semanticAi.downloaded;
  if (aiReady && session.goal.trim().length >= 2) {
    const cached = semanticCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const semantic = await semanticScorer(session.goal, summary);
    if (semantic) {
      // Positive margin means closer to study goal / academic anchors than distraction anchors
      const isStudy = semantic.margin >= 0.04 || semantic.studySimilarity >= 0.42;
      const strikes = (session.strikesByHost[host] ?? 0) + 1;
      const verdict: Verdict = isStudy
        ? {
            action: 'allow',
            tier: 2,
            confidence: Math.min(0.92, 0.55 + Math.abs(semantic.margin)),
            studyScore: Math.max(0, Math.min(1, semantic.studySimilarity)),
            distractionRisk: Math.max(0, Math.min(1, semantic.distractionSimilarity)),
            reason: `Semantic match for "${session.goal}"`
          }
        : {
            action: strikes >= config.swatStrikeThreshold ? 'swat' : 'warn',
            tier: 2,
            confidence: Math.min(0.9, 0.55 + Math.abs(semantic.margin)),
            studyScore: Math.max(0, Math.min(1, semantic.studySimilarity)),
            distractionRisk: Math.max(0, Math.min(1, Math.max(tier1.distractionRisk, semantic.distractionSimilarity))),
            reason: `Off-topic from "${session.goal}"`
          };
      semanticCache.set(cacheKey, verdict);
      return verdict;
    }
  }

  // Fallback when Tier 2 is disabled, timed out, or errored
  if (tier1.distractionRisk >= config.warnRiskThreshold) {
    const strikes = (session.strikesByHost[host] ?? 0) + 1;
    return {
      ...tier1,
      action: strikes >= config.swatStrikeThreshold ? 'swat' : 'warn'
    };
  }

  return {
    ...tier1,
    action: 'allow',
    reason: 'Allowed under current strictness'
  };
}
