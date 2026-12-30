import type { PageMeta, SiteContext } from '../shared/types';

function cleanText(raw: string | null | undefined, maxLen: number): string {
  return (raw ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function readActiveYouTubeMiniplayer(): { title: string; channel: string } | null {
  const mini =
    document.querySelector('ytd-miniplayer[active]') ||
    document.querySelector('ytd-miniplayer.ytd-app[active]') ||
    document.querySelector('ytd-miniplayer');
  if (!mini) return null;

  // Verify the miniplayer is actually visible/expanded (not hidden in DOM)
  const rect = mini.getBoundingClientRect();
  if (rect.width < 80 || rect.height < 60) return null;

  const titleEl =
    mini.querySelector('.ytdMiniplayerComponentTitle') ||
    mini.querySelector('ytd-miniplayer-info-bar .title') ||
    mini.querySelector('#info-bar .title') ||
    mini.querySelector('h1, h2, .title');
  const subtitleEl =
    mini.querySelector('.ytdMiniplayerComponentSubtitle') ||
    mini.querySelector('ytd-miniplayer-info-bar #owner-name') ||
    mini.querySelector('#info-bar #channel-name') ||
    mini.querySelector('.subtitle');

  const title = cleanText(titleEl?.textContent, 160);
  const channel = cleanText(subtitleEl?.textContent, 100);
  if (!title && !channel) return null;
  return { title, channel };
}

export function getActiveYouTubeMiniplayerKey(): string {
  const info = readActiveYouTubeMiniplayer();
  return info ? `${info.title}|${info.channel}` : '';
}

function detectSiteContext(hostname: string, pathname: string): SiteContext {
  const host = hostname.toLowerCase();
  const path = pathname.toLowerCase();

  if (host.includes('youtube.com') || host.includes('youtu.be')) {
    const mini = readActiveYouTubeMiniplayer();
    if (mini && !path.startsWith('/watch') && !path.startsWith('/shorts')) {
      return {
        platform: 'youtube',
        section: 'miniplayer',
        channel: mini.channel
      };
    }

    const channelEl =
      document.querySelector('#channel-name a') ||
      document.querySelector('ytd-channel-name a') ||
      document.querySelector('meta[itemprop="author"]');
    const channel =
      channelEl?.getAttribute('content') ||
      channelEl?.textContent ||
      '';
    return {
      platform: 'youtube',
      section: path.startsWith('/shorts') ? 'shorts' : path.startsWith('/watch') ? 'watch' : 'feed',
      channel: cleanText(channel, 80)
    };
  }

  if (host.includes('instagram.com')) {
    return {
      platform: 'instagram',
      section: path.startsWith('/reels')
        ? 'reels'
        : path.startsWith('/direct')
          ? 'direct'
          : path.startsWith('/explore')
            ? 'explore'
            : 'feed'
    };
  }

  if (host.includes('facebook.com') || host.includes('fb.com')) {
    return {
      platform: 'facebook',
      section: path.startsWith('/reel')
        ? 'reels'
        : path.startsWith('/watch')
          ? 'watch'
          : path.startsWith('/messages')
            ? 'messages'
            : path.startsWith('/groups')
              ? 'groups'
              : 'feed'
    };
  }

  if (host.includes('messenger.com')) return { platform: 'messenger' };
  if (host.includes('web.whatsapp.com')) return { platform: 'whatsapp' };
  if (host.includes('discord.com')) return { platform: 'discord' };

  if (host.includes('reddit.com')) {
    const subMatch = path.match(/^\/r\/([a-z0-9_]+)/i);
    return {
      platform: 'reddit',
      subreddit: subMatch?.[1] ?? undefined
    };
  }

  if (host.includes('tiktok.com')) return { platform: 'tiktok' };
  if (host.includes('x.com') || host.includes('twitter.com')) return { platform: 'x' };
  if (host.includes('twitch.tv')) return { platform: 'twitch' };
  if (host.includes('netflix.com')) return { platform: 'netflix' };
  return { platform: 'general' };
}

export function extractPageMeta(): PageMeta {
  const { protocol, hostname, pathname, search } = window.location;
  const headingEl = hostname.includes('youtube.com')
    ? document.querySelector('ytd-watch-metadata h1 yt-formatted-string') ||
      document.querySelector('h1.ytd-watch-metadata') ||
      document.querySelector('h1')
    : document.querySelector('h1');
  const heading = headingEl?.textContent ?? '';
  const desc =
    document.querySelector('meta[name="description"]')?.getAttribute('content') ??
    document.querySelector('meta[property="og:description"]')?.getAttribute('content') ??
    '';

  // Preserve only minimal non-sensitive query param (YouTube video ID)
  let safeUrl = `${protocol}//${hostname}${pathname}`;
  if (hostname.includes('youtube.com') && search) {
    const v = new URLSearchParams(search).get('v');
    if (v) safeUrl += `?v=${v}`;
  }

  const siteContext = detectSiteContext(hostname, pathname);
  let title = cleanText(document.title, 160);
  let finalHeading = cleanText(heading, 160);
  if (siteContext.platform === 'youtube' && siteContext.section === 'miniplayer') {
    const mini = readActiveYouTubeMiniplayer();
    if (mini) {
      title = mini.title || title;
      finalHeading = mini.title || finalHeading;
      safeUrl = `${protocol}//${hostname}/watch?mini=${encodeURIComponent(mini.title.slice(0, 48))}`;
    }
  }

  return {
    url: safeUrl,
    hostname,
    pathname,
    title,
    heading: finalHeading,
    description: cleanText(desc, 220),
    siteContext
  };
}
