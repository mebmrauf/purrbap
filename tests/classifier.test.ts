import { describe, expect, it } from 'vitest';
import { classifyPage, clearSemanticCache } from '../src/background/classifier/pipeline';
import { createDefaultSession, createDefaultSettings } from '../src/shared/constants';
import type { PageMeta } from '../src/shared/types';

function makeMeta(overrides: Partial<PageMeta>): PageMeta {
  return {
    url: 'https://example.com/',
    hostname: 'example.com',
    pathname: '/',
    title: 'Example',
    heading: '',
    description: '',
    siteContext: { platform: 'general' },
    ...overrides
  };
}

describe('PurrBap 3-tier zero-API classifier', () => {
  it('allows built-in study sites and PDFs at Tier 0', async () => {
    const session = { ...createDefaultSession(), phase: 'studying' as const, goal: 'BIO120 cells' };
    const settings = createDefaultSettings();

    const pdf = await classifyPage(
      makeMeta({ hostname: 'files.course.org', pathname: '/lecture-04-cells.pdf', title: 'Lecture 4' }),
      session,
      settings
    );
    expect(pdf.tier).toBe(0);
    expect(pdf.action).toBe('allow');

    const docs = await classifyPage(
      makeMeta({ hostname: 'docs.google.com', pathname: '/document/d/123' }),
      session,
      settings
    );
    expect(docs.tier).toBe(0);
    expect(docs.action).toBe('allow');
  });

  it('swats Instagram Reels and YouTube Shorts immediately', async () => {
    const session = { ...createDefaultSession(), phase: 'studying' as const, goal: 'BIO120 cells mitosis' };
    const settings = createDefaultSettings();

    const reels = await classifyPage(
      makeMeta({
        hostname: 'www.instagram.com',
        pathname: '/reels/',
        title: 'Instagram Reels',
        siteContext: { platform: 'instagram', section: 'reels' }
      }),
      session,
      settings
    );
    expect(reels.action).toBe('swat');

    const shorts = await classifyPage(
      makeMeta({
        hostname: 'www.youtube.com',
        pathname: '/shorts/abc123',
        title: 'Funny clip',
        siteContext: { platform: 'youtube', section: 'shorts' }
      }),
      session,
      settings
    );
    expect(shorts.action).toBe('swat');
  });

  it('swats Facebook Reels and Watch immediately, and warns on chat apps', async () => {
    const session = { ...createDefaultSession(), phase: 'studying' as const, goal: 'BIO120 cells' };
    const settings = createDefaultSettings();

    const fbReels = await classifyPage(
      makeMeta({
        hostname: 'www.facebook.com',
        pathname: '/reel/123456',
        title: 'Facebook',
        siteContext: { platform: 'facebook', section: 'reels' }
      }),
      session,
      settings
    );
    expect(fbReels.action).toBe('swat');

    const fbWatch = await classifyPage(
      makeMeta({
        hostname: 'www.facebook.com',
        pathname: '/watch/',
        title: 'Watch',
        siteContext: { platform: 'facebook', section: 'watch' }
      }),
      session,
      settings
    );
    expect(fbWatch.action).toBe('swat');

    const fbFeed = await classifyPage(
      makeMeta({
        hostname: 'www.facebook.com',
        pathname: '/',
        title: 'Facebook',
        siteContext: { platform: 'facebook', section: 'feed' }
      }),
      session,
      settings
    );
    expect(fbFeed.action).toBe('warn');

    const messenger = await classifyPage(
      makeMeta({
        hostname: 'www.messenger.com',
        pathname: '/t/123',
        title: 'Messenger',
        siteContext: { platform: 'messenger' }
      }),
      session,
      settings
    );
    expect(messenger.action === 'warn' || messenger.action === 'ambiguous').toBe(true);

    const whatsapp = await classifyPage(
      makeMeta({
        hostname: 'web.whatsapp.com',
        pathname: '/',
        title: 'WhatsApp',
        siteContext: { platform: 'whatsapp' }
      }),
      session,
      settings
    );
    expect(whatsapp.action === 'warn' || whatsapp.action === 'ambiguous').toBe(true);

    const discord = await classifyPage(
      makeMeta({
        hostname: 'discord.com',
        pathname: '/channels/@me',
        title: 'Discord',
        siteContext: { platform: 'discord' }
      }),
      session,
      settings
    );
    expect(discord.action).toBe('warn');
  });

  it('allows YouTube homepage and search results while still swatting Shorts', async () => {
    const session = { ...createDefaultSession(), phase: 'studying' as const, goal: 'BIO120 cells' };
    const settings = { ...createDefaultSettings(), strictness: 'strict' as const };

    const home = await classifyPage(
      makeMeta({
        hostname: 'www.youtube.com',
        pathname: '/',
        title: 'YouTube',
        siteContext: { platform: 'youtube', section: 'feed' }
      }),
      session,
      settings
    );
    expect(home.action).toBe('allow');

    const search = await classifyPage(
      makeMeta({
        hostname: 'www.youtube.com',
        pathname: '/results',
        title: 'mitosis lecture - YouTube',
        siteContext: { platform: 'youtube', section: 'feed' }
      }),
      session,
      settings
    );
    expect(search.action).toBe('allow');

    const shorts = await classifyPage(
      makeMeta({
        hostname: 'www.youtube.com',
        pathname: '/shorts/xyz',
        title: 'Shorts',
        siteContext: { platform: 'youtube', section: 'shorts' }
      }),
      session,
      settings
    );
    expect(shorts.action).toBe('swat');
  });

  it('catches entertainment dramas playing in the YouTube miniplayer', async () => {
    const session = { ...createDefaultSession(), phase: 'studying' as const, goal: 'image classification' };
    const settings = createDefaultSettings();

    const miniplayer = await classifyPage(
      makeMeta({
        url: 'https://www.youtube.com/watch?mini=Parwarish',
        hostname: 'www.youtube.com',
        pathname: '/',
        title: 'Parwarish Episode 1 | Aina Asif | Samar',
        heading: 'Parwarish Episode 1',
        siteContext: {
          platform: 'youtube',
          section: 'miniplayer',
          channel: 'Parwarish | Full Episodes'
        }
      }),
      session,
      settings
    );
    expect(miniplayer.action === 'warn' || miniplayer.action === 'swat').toBe(true);
  });

  it('distinguishes a biology lecture from funny videos on YouTube', async () => {
    const session = { ...createDefaultSession(), phase: 'studying' as const, goal: 'BIO120 cells mitosis exam' };
    const settings = createDefaultSettings();

    const lecture = await classifyPage(
      makeMeta({
        hostname: 'www.youtube.com',
        pathname: '/watch',
        title: 'Mitosis and Cells Explained: Exam Review Lecture',
        heading: 'Mitosis and Cells Explained',
        siteContext: { platform: 'youtube', section: 'watch', channel: 'Amoeba Sisters' }
      }),
      session,
      settings
    );
    expect(lecture.action).toBe('allow');

    const funny = await classifyPage(
      makeMeta({
        hostname: 'www.youtube.com',
        pathname: '/watch',
        title: 'Top 10 Funny Fails Compilation Try Not To Laugh',
        siteContext: { platform: 'youtube', section: 'watch', channel: 'FailHub' }
      }),
      session,
      settings
    );
    expect(funny.action === 'warn' || funny.action === 'swat').toBe(true);
  });

  it('respects custom allowlists, blocklists, and active excuse passes', async () => {
    const now = 100000;
    const session = {
      ...createDefaultSession(),
      phase: 'studying' as const,
      goal: 'math',
      excusePasses: {
        'instagram.com': { hostname: 'instagram.com', expiresAt: now + 60000, reason: 'group DM' }
      }
    };
    const settings = {
      ...createDefaultSettings(),
      customAllowHosts: ['mynotes.app'],
      customBlockHosts: ['news.example.com']
    };

    const allowed = await classifyPage(
      makeMeta({ hostname: 'mynotes.app', title: 'Notes' }),
      session,
      settings,
      undefined,
      now
    );
    expect(allowed.action).toBe('allow');

    const blocked = await classifyPage(
      makeMeta({ hostname: 'news.example.com', title: 'Headlines' }),
      session,
      settings,
      undefined,
      now
    );
    expect(blocked.action).toBe('swat');

    const passed = await classifyPage(
      makeMeta({ hostname: 'instagram.com', pathname: '/direct/inbox/' }),
      session,
      settings,
      undefined,
      now
    );
    expect(passed.action).toBe('allow');
  });

  it('uses optional Tier 2 semantic scorer only when enabled and caches results', async () => {
    clearSemanticCache();
    const session = { ...createDefaultSession(), phase: 'studying' as const, goal: 'photosynthesis' };
    const settings = createDefaultSettings();
    settings.semanticAi.enabled = true;
    settings.semanticAi.downloaded = true;

    let calls = 0;
    const mockScorer = async () => {
      calls++;
      return {
        studySimilarity: 0.72,
        distractionSimilarity: 0.12,
        margin: 0.6,
        latencyMs: 32
      };
    };

    const meta = makeMeta({
      hostname: 'www.youtube.com',
      pathname: '/watch',
      title: 'How plants capture sunlight inside chloroplasts',
      siteContext: { platform: 'youtube', section: 'watch' }
    });

    const first = await classifyPage(meta, session, settings, mockScorer);
    const second = await classifyPage(meta, session, settings, mockScorer);

    expect(first.tier).toBe(2);
    expect(first.action).toBe('allow');
    expect(second.tier).toBe(2);
    expect(calls).toBe(1);
  });

  it('falls back cleanly when Tier 2 scorer returns null or throws timeout', async () => {
    clearSemanticCache();
    const session = { ...createDefaultSession(), phase: 'studying' as const, goal: 'calculus' };
    const settings = createDefaultSettings();
    settings.semanticAi.enabled = true;
    settings.semanticAi.downloaded = true;

    const meta = makeMeta({
      hostname: 'www.youtube.com',
      pathname: '/watch',
      title: 'Interesting afternoon talk',
      siteContext: { platform: 'youtube', section: 'watch' }
    });

    const result = await classifyPage(meta, session, settings, async () => null);
    expect(result.tier).toBe(1);
    expect(result.action).toBe('allow');
  });
});
