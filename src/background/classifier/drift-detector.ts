import type { DriftHop, PageMeta } from '../../shared/types';

const MAX_CHAIN_LENGTH = 8;
const DRIFT_WINDOW_MS = 12 * 60 * 1000;

export interface DriftAnalysis {
  updatedChain: DriftHop[];
  isRabbitHole: boolean;
  anchorTitle: string | null;
}

/**
 * Tracks a short rolling chain of visited pages during a study session.
 * Flags a rabbit hole when relevance falls twice in a row from a strong study anchor.
 */
export function evaluateRabbitHoleDrift(
  chain: DriftHop[],
  meta: PageMeta,
  studyScore: number,
  distractionRisk: number,
  now = Date.now()
): DriftAnalysis {
  const recent = chain.filter((hop) => now - hop.at < DRIFT_WINDOW_MS);
  const effectiveScore = Math.max(0, Math.min(1, studyScore * 0.7 + (1 - distractionRisk) * 0.3));

  const last = recent[recent.length - 1];
  const nextHop: DriftHop = {
    url: meta.url,
    hostname: meta.hostname,
    title: meta.title || meta.hostname,
    score: effectiveScore,
    at: now
  };

  const updated =
    last && last.url === meta.url
      ? [...recent.slice(0, -1), nextHop]
      : [...recent, nextHop].slice(-MAX_CHAIN_LENGTH);

  if (updated.length < 3) {
    return { updatedChain: updated, isRabbitHole: false, anchorTitle: null };
  }

  const h0 = updated[updated.length - 3];
  const h1 = updated[updated.length - 2];
  const h2 = updated[updated.length - 1];

  const startedStrong = h0.score >= 0.58;
  const fellTwice = h1.score < h0.score - 0.1 && h2.score < h1.score - 0.08;
  const landedOffTopic = h2.score <= 0.36 && distractionRisk >= 0.55;

  if (startedStrong && fellTwice && landedOffTopic) {
    return {
      updatedChain: updated,
      isRabbitHole: true,
      anchorTitle: h0.title
    };
  }

  return { updatedChain: updated, isRabbitHole: false, anchorTitle: null };
}
