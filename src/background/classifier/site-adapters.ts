import { DISTRACTION_SUBREDDITS, HIGH_RISK_HOSTS } from '../../shared/constants';
import { hostMatches, normalizeHost } from '../../shared/hash';
import type { PageMeta } from '../../shared/types';

export interface SiteSignal {
  baseRisk: number;
  hardDistraction: boolean;
  label: string;
  allowExcuseByDefault: boolean;
}

export function analyzeSiteSignal(meta: PageMeta): SiteSignal {
  const host = normalizeHost(meta.hostname);
  const path = meta.pathname.toLowerCase();
  const section = meta.siteContext.section?.toLowerCase() ?? '';

  // Instagram: reels/explore/home are high risk; DMs are eligible for quick excuse pass
  if (hostMatches(host, 'instagram.com')) {
    if (path.startsWith('/direct')) {
      return {
        baseRisk: 0.65,
        hardDistraction: false,
        label: 'Instagram messages',
        allowExcuseByDefault: true
      };
    }
    if (path.startsWith('/reels') || path.startsWith('/explore') || section === 'reels') {
      return {
        baseRisk: 0.97,
        hardDistraction: true,
        label: 'Instagram Reels',
        allowExcuseByDefault: true
      };
    }
    return {
      baseRisk: 0.9,
      hardDistraction: true,
      label: 'Instagram feed',
      allowExcuseByDefault: true
    };
  }

  // Facebook: Reels, Watch, and Gaming are hard distractions; Messages and study Groups are softer
  if (hostMatches(host, 'facebook.com') || hostMatches(host, 'fb.com')) {
    if (
      path.startsWith('/reel') ||
      path.startsWith('/watch') ||
      path.startsWith('/gaming') ||
      section === 'reels' ||
      section === 'watch'
    ) {
      return {
        baseRisk: 0.97,
        hardDistraction: true,
        label: path.startsWith('/watch') || section === 'watch' ? 'Facebook Watch' : 'Facebook Reels',
        allowExcuseByDefault: true
      };
    }
    if (path.startsWith('/messages')) {
      return {
        baseRisk: 0.65,
        hardDistraction: false,
        label: 'Facebook messages',
        allowExcuseByDefault: true
      };
    }
    if (path.startsWith('/groups')) {
      return {
        baseRisk: 0.72,
        hardDistraction: false,
        label: 'Facebook group',
        allowExcuseByDefault: true
      };
    }
    return {
      baseRisk: 0.9,
      hardDistraction: false,
      label: 'Facebook feed',
      allowExcuseByDefault: true
    };
  }

  // Messenger & WhatsApp Web: eligible for short timed passes for study chats
  if (hostMatches(host, 'messenger.com')) {
    return {
      baseRisk: 0.65,
      hardDistraction: false,
      label: 'Messenger',
      allowExcuseByDefault: true
    };
  }

  if (hostMatches(host, 'web.whatsapp.com')) {
    return {
      baseRisk: 0.65,
      hardDistraction: false,
      label: 'WhatsApp Web',
      allowExcuseByDefault: true
    };
  }

  // Discord Web: warn first so study servers can use a timed pass
  if (hostMatches(host, 'discord.com')) {
    return {
      baseRisk: 0.8,
      hardDistraction: false,
      label: 'Discord',
      allowExcuseByDefault: true
    };
  }

  // YouTube: let users land on the homepage and search; swat Shorts and judge Watch/Miniplayer videos by topic
  if (hostMatches(host, 'youtube.com') || hostMatches(host, 'youtu.be')) {
    if (path.startsWith('/shorts')) {
      return {
        baseRisk: 0.97,
        hardDistraction: true,
        label: 'YouTube Shorts',
        allowExcuseByDefault: true
      };
    }
    if (section === 'miniplayer') {
      return {
        baseRisk: 0.56,
        hardDistraction: false,
        label: 'YouTube miniplayer',
        allowExcuseByDefault: true
      };
    }
    if (path === '/feed/explore' || path === '/feed/trending') {
      return {
        baseRisk: 0.82,
        hardDistraction: false,
        label: 'YouTube trending feed',
        allowExcuseByDefault: true
      };
    }
    if (path === '/' || path.startsWith('/results')) {
      return {
        baseRisk: path === '/' ? 0.25 : 0.18,
        hardDistraction: false,
        label: path === '/' ? 'YouTube search home' : 'YouTube search',
        allowExcuseByDefault: true
      };
    }
    return {
      baseRisk: 0.5,
      hardDistraction: false,
      label: 'YouTube video',
      allowExcuseByDefault: true
    };
  }

  // Reddit: distinguish meme/viral subreddits from study/technical subreddits
  if (hostMatches(host, 'reddit.com')) {
    const subMatch = path.match(/^\/r\/([a-z0-9_]+)/i);
    const sub = (meta.siteContext.subreddit || subMatch?.[1] || '').toLowerCase();
    if (sub && DISTRACTION_SUBREDDITS.has(sub)) {
      return {
        baseRisk: 0.92,
        hardDistraction: true,
        label: `r/${sub}`,
        allowExcuseByDefault: true
      };
    }
    if (path === '/' || path.startsWith('/r/popular') || path.startsWith('/r/all')) {
      return {
        baseRisk: 0.85,
        hardDistraction: false,
        label: 'Reddit front page',
        allowExcuseByDefault: true
      };
    }
    return {
      baseRisk: 0.48,
      hardDistraction: false,
      label: sub ? `r/${sub}` : 'Reddit thread',
      allowExcuseByDefault: true
    };
  }

  // TikTok
  if (hostMatches(host, 'tiktok.com')) {
    return {
      baseRisk: 0.97,
      hardDistraction: true,
      label: 'TikTok',
      allowExcuseByDefault: true
    };
  }

  // X / Twitter / Threads
  if (
    hostMatches(host, 'x.com') ||
    hostMatches(host, 'twitter.com') ||
    hostMatches(host, 'threads.net')
  ) {
    if (path.startsWith('/messages')) {
      return {
        baseRisk: 0.62,
        hardDistraction: false,
        label: 'Social messages',
        allowExcuseByDefault: true
      };
    }
    return {
      baseRisk: 0.88,
      hardDistraction: false,
      label: host,
      allowExcuseByDefault: true
    };
  }

  // Entertainment / streaming hosts
  if (HIGH_RISK_HOSTS.some((p) => hostMatches(host, p))) {
    return {
      baseRisk: 0.88,
      hardDistraction: false,
      label: host,
      allowExcuseByDefault: true
    };
  }

  return {
    baseRisk: 0.28,
    hardDistraction: false,
    label: host,
    allowExcuseByDefault: true
  };
}

export function buildSemanticSummary(meta: PageMeta): string {
  const parts = [
    meta.title,
    meta.heading,
    meta.siteContext.channel,
    meta.siteContext.subreddit ? `r/${meta.siteContext.subreddit}` : '',
    meta.description
  ]
    .map((s) => (s ?? '').trim())
    .filter(Boolean);

  return parts.join(' | ').slice(0, 256);
}
