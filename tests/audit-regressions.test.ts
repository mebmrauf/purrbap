import { describe, expect, it } from 'vitest';
import { evaluateExcuseLocally } from '../src/background/classifier/excuse-scorer';
import { evaluateTier1 } from '../src/background/classifier/tier1-heuristics';
import {
  addParkedTab,
  addSmallWin,
  advanceSessionPhase,
  recordBoop,
  recordStrikeAndCheckLock,
  startFocusSession,
  stopFocusSession
} from '../src/background/state-machine';
import { createDefaultHabit, createDefaultSession, createDefaultSettings, createDefaultStats } from '../src/shared/constants';
import { escapeHtml, isSafeHttpUrl, keywordMatches, stripUrlForPrivacy } from '../src/shared/format';
import { isLikelyDistractionTab } from '../src/shared/goal-suggester';
import type { PageMeta } from '../src/shared/types';

function makeMeta(overrides: Partial<PageMeta> = {}): PageMeta {
  return {
    url: 'https://www.youtube.com/watch?v=abc123',
    hostname: 'www.youtube.com',
    pathname: '/watch',
    title: 'HTTP POST Request Tutorial',
    heading: 'HTTP POST Request Tutorial',
    description: 'Learn backend REST APIs',
    siteContext: { platform: 'youtube', section: 'watch', channel: 'Dev Docs' },
    ...overrides
  };
}

describe('audit regression checks', () => {
  it('avoids substring false positives for ost, call, fun, and lab', () => {
    expect(keywordMatches('http post request localhost', 'ost')).toBe(false);
    expect(keywordMatches('callback function readme syllabus', 'call')).toBe(false);
    expect(keywordMatches('callback function readme syllabus', 'fun')).toBe(false);
    expect(keywordMatches('callback function readme syllabus', 'lab')).toBe(false);
    expect(isLikelyDistractionTab('https://www.youtube.com/watch?v=abc123', 'HTTP POST Request Tutorial')).toBe(false);
  });

  it('matches Bangla Unicode study goals in Tier 1 heuristics', () => {
    const settings = createDefaultSettings();
    const session = startFocusSession(createDefaultSession(), 'পদার্থবিজ্ঞান গতি অধ্যায়', 50, 10);
    const verdict = evaluateTier1(
      makeMeta({
        title: 'পদার্থবিজ্ঞান গতি অধ্যায় লেকচার',
        heading: 'গতি অধ্যায়',
        description: 'বিস্তারিত আলোচনা'
      }),
      session,
      settings
    );
    expect(verdict.studyScore).toBeGreaterThan(0.5);
    expect(verdict.action).toBe('allow');
  });

  it('reports clamped excuse duration in reply when defaultMinutes > 5', () => {
    const res = evaluateExcuseLocally('urgent project group deadline', 15, false, 'math');
    expect(res.approved).toBe(true);
    expect(res.grantedMinutes).toBe(5);
    expect(res.reply).toContain('5 min');
    expect(res.reply).not.toContain('15 min');
  });

  it('never full-domain locks mixed platform subdomains like old.reddit.com or m.youtube.com', () => {
    const settings = { ...createDefaultSettings(), strictness: 'strict' as const };
    let session = startFocusSession(createDefaultSession(), 'algorithms', 50, 10);
    for (let i = 0; i < 4; i++) {
      session = recordStrikeAndCheckLock(session, 'old.reddit.com', settings).session;
      session = recordStrikeAndCheckLock(session, 'm.youtube.com', settings).session;
    }
    expect(session.lockedHosts).not.toContain('old.reddit.com');
    expect(session.lockedHosts).not.toContain('m.youtube.com');
  });

  it('clears transient session fields on stop and break transition', () => {
    const started = {
      ...startFocusSession(createDefaultSession(), 'notes', 25, 5),
      lastStudyTabId: 7,
      lastStudyUrl: 'https://docs.example.com/page',
      lastBounceByHost: { 'x.com': Date.now() },
      pendingStareTabId: 7,
      pendingStareReason: 'Back',
      recentChain: [{ url: 'https://a.com', hostname: 'a.com', title: 'A', score: 0.2, at: Date.now() }],
      autoPausedByBlur: true
    };
    const stopped = stopFocusSession(started);
    expect(stopped.lastStudyTabId).toBeNull();
    expect(stopped.lastStudyUrl).toBeNull();
    expect(stopped.autoPausedByBlur).toBe(false);

    const broken = advanceSessionPhase(started, createDefaultStats()).session;
    expect(broken.phase).toBe('break');
    expect(broken.lastBounceByHost).toEqual({});
    expect(broken.pendingStareTabId).toBeNull();
    expect(broken.recentChain).toEqual([]);
    expect(broken.autoPausedByBlur).toBe(false);
  });

  it('validates safe HTTP(S) URLs, escapes single quotes, and updates lastCaredAt on boop/win', () => {
    expect(isSafeHttpUrl('https://example.com')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('file:///etc/passwd')).toBe(false);
    expect(stripUrlForPrivacy('https://example.com/path?token=secret#frag')).toBe('https://example.com/path');
    expect(stripUrlForPrivacy('https://www.youtube.com/watch?v=abc123&list=priv')).toBe('https://www.youtube.com/watch?v=abc123');
    expect(escapeHtml("a'b\"c<d>&")).toBe('a&#39;b&quot;c&lt;d&gt;&amp;');

    const badPark = addParkedTab(createDefaultHabit(), {
      url: 'data:text/html,hi',
      title: 'Bad',
      hostname: '',
      reason: 'test'
    });
    expect(badPark.parkedTabs).toHaveLength(0);

    const booped = recordBoop(createDefaultHabit(), 12345);
    expect(booped.lastCaredAt).toBe(12345);
    expect(booped.careActionsWeek).toBe(1);

    const won = addSmallWin(createDefaultHabit(), 'Solved two problems', 54321);
    expect(won.lastCaredAt).toBe(54321);
    expect(won.careActionsWeek).toBe(1);
  });
});
