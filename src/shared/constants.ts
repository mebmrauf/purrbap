import type { CatAccessory, DailyStats, HabitData, SearchEngine, SessionState, Settings } from './types';

export const SEARCH_ENGINE_URLS: Record<SearchEngine, { label: string; url: string }> = {
  duckduckgo: { label: 'DuckDuckGo (privacy-first)', url: 'https://duckduckgo.com/?q=' },
  brave: { label: 'Brave Search', url: 'https://search.brave.com/search?q=' },
  bing: { label: 'Bing', url: 'https://www.bing.com/search?q=' },
  google: { label: 'Google', url: 'https://www.google.com/search?q=' }
};

export const ALARM_SESSION_END = 'purrbap_session_end';
export const ALARM_EXCUSE_PREFIX = 'purrbap_excuse_';
export const ALARM_OFFSCREEN_IDLE = 'purrbap_offscreen_idle';
export const ALARM_WELLNESS = 'purrbap_wellness';

export const SETTINGS_VERSION = 2;
export const HANGOUT_DAILY_TREAT_CAP = 3;
export const CHECKIN_TREAT_BONUS = 3;
export const WELLNESS_INTERVAL_MINUTES = 25;

export const OFFSCREEN_IDLE_TIMEOUT_MS = 5 * 60 * 1000;
export const SEMANTIC_INFERENCE_TIMEOUT_MS = 1500;
export const SEMANTIC_MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
export const SEMANTIC_CACHE_MAX_ENTRIES = 200;
export const BOUNCE_WINDOW_MS = 60 * 1000;

export const STORAGE_KEYS = {
  SESSION: 'purrbap_session',
  SETTINGS: 'purrbap_settings',
  STATS: 'purrbap_stats',
  HABIT: 'purrbap_habit'
} as const;

export const ACCESSORY_COSTS: Record<CatAccessory, { label: string; cost: number; desc: string }> = {
  none: { label: 'None', cost: 0, desc: 'Clean natural look' },
  scarf: { label: 'Cozy Scarf', cost: 10, desc: 'Unlocked after 1 focus session' },
  headphones: { label: 'Study Headphones', cost: 25, desc: 'Deep focus audio gear' },
  beret: { label: 'Scholar Beret', cost: 40, desc: 'Classic library hat' },
  sunglasses: { label: 'Cool Shades', cost: 60, desc: 'Anti-distraction glare' },
  gradcap: { label: 'Grad Cap', cost: 90, desc: 'Exam season legend' }
};

export const BUILT_IN_STUDY_HOSTS = [
  'docs.google.com',
  'drive.google.com',
  'classroom.google.com',
  'scholar.google.com',
  'notion.so',
  'notion.site',
  'quizlet.com',
  'ankiweb.net',
  'khanacademy.org',
  'coursera.org',
  'edx.org',
  'udemy.com',
  'mit.edu',
  'wikipedia.org',
  'wikimedia.org',
  'arxiv.org',
  'pubmed.ncbi.nlm.nih.gov',
  'github.com',
  'gitlab.com',
  'stackoverflow.com',
  'developer.mozilla.org',
  'leetcode.com',
  'overleaf.com',
  'figma.com',
  'canvas.instructure.com',
  'blackboard.com',
  'moodle.org',
  'localhost',
  '127.0.0.1'
];

export const HIGH_RISK_HOSTS = [
  'instagram.com',
  'facebook.com',
  'fb.com',
  'messenger.com',
  'web.whatsapp.com',
  'discord.com',
  'tiktok.com',
  'threads.net',
  'twitter.com',
  'x.com',
  'snapchat.com',
  'twitch.tv',
  'netflix.com',
  'hulu.com',
  'primevideo.com',
  'disneyplus.com',
  '9gag.com',
  'pinterest.com'
];

export const DISTRACTION_SUBREDDITS = new Set([
  'memes',
  'dankmemes',
  'funny',
  'videos',
  'gifs',
  'pics',
  'aww',
  'shitposting',
  'me_irl',
  'meirl',
  'jokes',
  'askreddit',
  'mildlyinfuriating',
  'mildlyinteresting',
  'gaming',
  'aita',
  'amitheasshole',
  'popculturechat',
  'entertainment'
]);

export const STUDY_KEYWORDS = [
  'lecture',
  'tutorial',
  'course',
  'lesson',
  'exam',
  'review',
  'explained',
  'explanation',
  'study',
  'textbook',
  'notes',
  'chapter',
  'module',
  'biology',
  'chemistry',
  'physics',
  'math',
  'calculus',
  'algebra',
  'statistics',
  'history',
  'economics',
  'programming',
  'coding',
  'algorithm',
  'typescript',
  'javascript',
  'python',
  'documentation',
  'docs',
  'research',
  'paper',
  'crash course',
  'walkthrough',
  'guide',
  'workshop',
  'mitosis',
  'cells',
  'anatomy'
];

export const DISTRACTION_KEYWORDS = [
  'funny',
  'fails',
  'fail compilation',
  'meme',
  'memes',
  'prank',
  'drama',
  'gossip',
  'reaction',
  'highlights',
  'vlog',
  'unboxing',
  'haul',
  'try not to laugh',
  'brainrot',
  'clips',
  'streamer',
  'tier list',
  'celebrity',
  'podcast clip',
  'shorts',
  'reels',
  'episode',
  'full episode',
  'full episodes',
  'season',
  'natok',
  'serial',
  'full movie',
  'movie',
  'trailer',
  'teaser',
  'web series',
  'music video',
  'official video',
  'soundtrack'
];

export const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'this', 'that', 'these', 'those', 'it', 'its', 'my', 'your', 'our', 'their',
  'how', 'what', 'why', 'when', 'where', 'who', 'which', 'about', 'into', 'over',
  'after', 'before', 'just', 'very', 'more', 'most', 'some', 'such', 'no', 'not',
  'can', 'will', 'do', 'does', 'did', 'have', 'has', 'had', 'up', 'out', 'all',
  'you', 'me', 'we', 'they', 'he', 'she', 'video', 'watch', 'page', 'home', 'new'
]);

export function todayKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function weekStartKey(now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = d.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMonday);
  return todayKey(d);
}

export function createDefaultSession(): SessionState {
  return {
    phase: 'idle',
    goal: '',
    durationMinutes: 50,
    breakMinutes: 10,
    endsAt: null,
    pausedRemainingMs: null,
    lastStudyTabId: null,
    lastStudyUrl: null,
    strikesByHost: {},
    lockedHosts: [],
    excusePasses: {},
    lastBounceByHost: {},
    pendingStareTabId: null,
    pendingStareReason: null,
    recentChain: [],
    autoPausedByBlur: false
  };
}

export function createDefaultSettings(): Settings {
  return {
    settingsVersion: SETTINGS_VERSION,
    strictness: 'balanced',
    interventionStyle: 'swat',
    soundEnabled: true,
    quietMode: false,
    sfxVolume: 0.85,
    typingSound: 'thock',
    showWhenIdle: true,
    companionPaused: false,
    wellnessNudgesEnabled: true,
    partnerCatEnabled: true,
    roamingEnabled: true,
    catMinimized: false,
    catBreed: 'calico',
    catPersona: 'female',
    catAccessory: 'none',
    catName: '',
    companionLang: 'en',
    catPosition: { right: 24, bottom: 24 },
    focusLensEnabled: true,
    geminiNanoEnabled: true,
    autoPauseOnBlur: true,
    soundscape: 'off',
    soundscapeVolume: 0.35,
    searchEngine: 'duckduckgo',
    roomTheme: 'study',
    roomProps: ['window', 'plant', 'lamp', 'rug'],
    showRoomOnPages: true,
    customAllowHosts: [],
    customBlockHosts: [],
    defaultDurationMinutes: 50,
    defaultBreakMinutes: 10,
    excusePassMinutes: 2,
    respectPinnedTabs: true,
    semanticAi: {
      enabled: false,
      downloaded: false,
      status: 'disabled',
      progress: 0,
      lastError: null,
      lastUsedAt: null
    }
  };
}

export function createDefaultStats(): DailyStats {
  return {
    date: todayKey(),
    tabsBapped: 0,
    warningsShown: 0,
    excusesGranted: 0,
    focusMinutes: 0,
    bestStreakMinutes: 0,
    bapsByHost: {}
  };
}

export function createEmptyHeatmap(): number[][] {
  return Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
}

export function createDefaultHabit(): HabitData {
  return {
    hourlyDrifts: createEmptyHeatmap(),
    treats: 0,
    bondXp: 0,
    unlockedAccessories: ['none'],
    parkedTabs: [],
    streakDays: 0,
    lastCheckInDate: '',
    hangoutTreatsDate: todayKey(),
    hangoutTreatsToday: 0,
    smallWins: [],
    breathsTaken: 0,
    giftsReceived: 0,
    careActionsWeek: 0,
    careWeekStart: weekStartKey(),
    activeToy: 'yarn',
    earnedStickers: ['first-hello'],
    totalFocusMinutes: 0
  };
}

export const STRICTNESS_CONFIG = {
  chill: {
    warningSeconds: 9,
    swatStrikeThreshold: 3,
    lockStrikeThreshold: 5,
    warnRiskThreshold: 0.72,
    instantSwatRiskThreshold: 0.99
  },
  balanced: {
    warningSeconds: 6,
    swatStrikeThreshold: 2,
    lockStrikeThreshold: 3,
    warnRiskThreshold: 0.6,
    instantSwatRiskThreshold: 0.96
  },
  strict: {
    warningSeconds: 4,
    swatStrikeThreshold: 1,
    lockStrikeThreshold: 2,
    warnRiskThreshold: 0.5,
    instantSwatRiskThreshold: 0.85
  }
} as const;
