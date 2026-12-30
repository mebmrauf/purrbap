export type StrictnessLevel = 'chill' | 'balanced' | 'strict';

export type InterventionStyle = 'gentle' | 'swat';

export type CatBreed = 'calico' | 'persian' | 'deshi' | 'tuxedo' | 'orange';

export type CatPersona = 'female' | 'male' | 'classic';

export type CatAccessory = 'none' | 'headphones' | 'gradcap' | 'scarf' | 'sunglasses' | 'beret';

export type SoundscapeType = 'off' | 'rain' | 'brown' | 'breeze' | 'fireplace' | 'night';

export type TypingSoundStyle = 'thock' | 'typewriter' | 'marimba' | 'off';

export type SearchEngine = 'duckduckgo' | 'brave' | 'bing' | 'google';

export type RoomTheme = 'study' | 'sunny' | 'rainy' | 'moonlit' | 'garden' | 'booknook';

export type RoomProp = 'window' | 'plant' | 'lamp' | 'books' | 'rug' | 'garland';

export type UserFeeling = 'good' | 'tired' | 'stressed' | 'low';

export type ToyType = 'yarn' | 'butterfly' | 'feather';

export type GiftKind = 'crane' | 'leaf' | 'flower' | 'cookie';

export type CompanionLang = 'en' | 'banglish' | 'bn';

export type SessionPhase = 'idle' | 'studying' | 'break';

export type CatMood =
  | 'studying'
  | 'typing'
  | 'warning'
  | 'swatting'
  | 'staring'
  | 'excuse'
  | 'break'
  | 'celebrate'
  | 'napping'
  | 'petted'
  | 'minimized';

export type CatExpression =
  | 'neutral'
  | 'curious'
  | 'excited'
  | 'proud'
  | 'confused'
  | 'sleepy'
  | 'surprised'
  | 'mischievous'
  | 'shy'
  | 'comforting';

export type VerdictAction = 'allow' | 'warn' | 'swat' | 'ambiguous';

export interface SiteContext {
  platform:
    | 'youtube'
    | 'instagram'
    | 'facebook'
    | 'messenger'
    | 'whatsapp'
    | 'discord'
    | 'reddit'
    | 'tiktok'
    | 'x'
    | 'twitch'
    | 'netflix'
    | 'general';
  section?: string;
  channel?: string;
  subreddit?: string;
}

export interface PageMeta {
  url: string;
  hostname: string;
  pathname: string;
  title: string;
  heading: string;
  description: string;
  siteContext: SiteContext;
}

export interface Verdict {
  action: VerdictAction;
  tier: 0 | 1 | 2;
  confidence: number;
  studyScore: number;
  distractionRisk: number;
  reason: string;
}

export interface ExcusePass {
  hostname: string;
  expiresAt: number;
  reason: string;
}

export interface ParkedTab {
  id: string;
  url: string;
  title: string;
  hostname: string;
  reason: string;
  parkedAt: number;
}

export interface DriftHop {
  url: string;
  hostname: string;
  title: string;
  score: number;
  at: number;
}

export interface SessionState {
  phase: SessionPhase;
  goal: string;
  durationMinutes: number;
  breakMinutes: number;
  endsAt: number | null;
  pausedRemainingMs: number | null;
  lastStudyTabId: number | null;
  lastStudyUrl: string | null;
  strikesByHost: Record<string, number>;
  lockedHosts: string[];
  excusePasses: Record<string, ExcusePass>;
  lastBounceByHost: Record<string, number>;
  pendingStareTabId: number | null;
  pendingStareReason: string | null;
  recentChain: DriftHop[];
  autoPausedByBlur?: boolean;
}

export interface CatPosition {
  right: number;
  bottom: number;
}

export interface SemanticAiSettings {
  enabled: boolean;
  downloaded: boolean;
  status: 'disabled' | 'downloading' | 'ready' | 'unloaded' | 'error';
  progress: number;
  lastError: string | null;
  lastUsedAt: number | null;
}

export interface Settings {
  settingsVersion?: number;
  strictness: StrictnessLevel;
  interventionStyle: InterventionStyle;
  soundEnabled: boolean;
  quietMode: boolean;
  sfxVolume: number;
  typingSound: TypingSoundStyle;
  showWhenIdle: boolean;
  companionPaused: boolean;
  wellnessNudgesEnabled: boolean;
  partnerCatEnabled: boolean;
  roamingEnabled: boolean;
  catMinimized: boolean;
  catBreed: CatBreed;
  catPersona: CatPersona;
  catAccessory: CatAccessory;
  catName: string;
  companionLang: CompanionLang;
  catPosition: CatPosition;
  focusLensEnabled: boolean;
  geminiNanoEnabled: boolean;
  autoPauseOnBlur: boolean;
  soundscape: SoundscapeType;
  soundscapeVolume: number;
  searchEngine: SearchEngine;
  roomTheme: RoomTheme;
  roomProps: RoomProp[];
  showRoomOnPages: boolean;
  customAllowHosts: string[];
  customBlockHosts: string[];
  defaultDurationMinutes: number;
  defaultBreakMinutes: number;
  excusePassMinutes: number;
  respectPinnedTabs: boolean;
  semanticAi: SemanticAiSettings;
}

export interface DailyStats {
  date: string;
  tabsBapped: number;
  warningsShown: number;
  excusesGranted: number;
  focusMinutes: number;
  bestStreakMinutes: number;
  bapsByHost: Record<string, number>;
}

export interface HabitData {
  /** 7 days (0=Sun..6=Sat) x 24 hours matrix of off-task drifts */
  hourlyDrifts: number[][];
  treats: number;
  bondXp: number;
  unlockedAccessories: CatAccessory[];
  parkedTabs: ParkedTab[];
  streakDays: number;
  lastCheckInDate: string;
  hangoutTreatsDate: string;
  hangoutTreatsToday: number;
  lastCaredAt?: number;
  smallWins: string[];
  breathsTaken: number;
  giftsReceived: number;
  careActionsWeek: number;
  careWeekStart: string;
  lastFeeling?: UserFeeling;
  activeToy: ToyType;
  earnedStickers: string[];
  totalFocusMinutes: number;
}

export interface PurrBapSnapshot {
  session: SessionState;
  settings: Settings;
  stats: DailyStats;
  habit: HabitData;
  activeTabId: number | null;
  suggestedGoal: string;
  geminiNanoAvailable: boolean;
}

export interface OverlayPushMessage {
  type: 'OVERLAY_UPDATE';
  phase: SessionPhase;
  mood: CatMood;
  breed: CatBreed;
  persona: CatPersona;
  accessory: CatAccessory;
  catName: string;
  companionLang: CompanionLang;
  showWhenIdle: boolean;
  companionPaused?: boolean;
  partnerCatEnabled?: boolean;
  roamingEnabled?: boolean;
  focusLensEnabled: boolean;
  goal: string;
  endsAt: number | null;
  pausedRemainingMs: number | null;
  minimized: boolean;
  position: CatPosition;
  soundEnabled: boolean;
  quietMode?: boolean;
  sfxVolume?: number;
  typingSound: TypingSoundStyle;
  soundscape: SoundscapeType;
  roomTheme?: RoomTheme;
  roomProps?: RoomProp[];
  showRoomOnPages?: boolean;
  interventionStyle?: InterventionStyle;
  activeToy?: ToyType;
  warning?: {
    reason: string;
    countdownSeconds: number;
    strike: number;
    allowExcuse: boolean;
    requireGoalTyping: boolean;
    excuseMinutes: number;
    hostname: string;
    url: string;
    title: string;
    isRabbitHole?: boolean;
  };
  excuse?: {
    hostname: string;
    expiresAt: number;
  };
  stareReason?: string;
}

export interface OverlayActionMessage {
  type: 'OVERLAY_ACTION';
  action: 'pet' | 'yarn' | 'cheer' | 'feed' | 'boop' | 'nap' | 'wellness' | 'breathe' | 'gift' | 'butterfly' | 'feather' | 'highfive' | 'peekaboo' | 'bubbles' | 'playfight' | 'mood-good' | 'mood-tired' | 'mood-stressed' | 'mood-low';
  text?: string;
  giftKind?: GiftKind;
}

export type RuntimeRequest =
  | { type: 'GET_SNAPSHOT' }
  | { type: 'START_SESSION'; goal: string; durationMinutes: number; breakMinutes: number }
  | { type: 'PAUSE_SESSION' }
  | { type: 'RESUME_SESSION' }
  | { type: 'STOP_SESSION' }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<Settings> }
  | { type: 'PAGE_META'; meta: PageMeta }
  | { type: 'USER_REQUEST_EXCUSE'; hostname: string; reason: string; typedGoal?: string }
  | { type: 'USER_PARK_TAB'; url: string; title: string; hostname: string; reason: string }
  | { type: 'OPEN_PARKED_TAB'; id: string }
  | { type: 'OPEN_ALL_PARKED_TABS' }
  | { type: 'REMOVE_PARKED_TAB'; id: string }
  | { type: 'CLEAR_PARKED_TABS' }
  | { type: 'UNLOCK_ACCESSORY'; accessory: CatAccessory }
  | { type: 'PET_CAT' }
  | { type: 'PLAY_YARN' }
  | { type: 'FEED_CAT' }
  | { type: 'BOOP_CAT' }
  | { type: 'ADD_SMALL_WIN'; text: string }
  | { type: 'UPDATE_SMALL_WIN'; index: number; text: string }
  | { type: 'DELETE_SMALL_WIN'; index: number }
  | { type: 'DRAW_SMALL_WIN' }
  | { type: 'EXPORT_BACKUP' }
  | { type: 'IMPORT_BACKUP'; payload: unknown }
  | { type: 'LOG_BREATH' }
  | { type: 'LOG_GIFT' }
  | { type: 'SET_FEELING'; feeling: UserFeeling }
  | { type: 'SET_TOY'; toy: ToyType }
  | { type: 'TRIGGER_OVERLAY_ACTION'; action: OverlayActionMessage['action']; giftKind?: GiftKind }
  | { type: 'SET_SOUNDSCAPE'; soundscape: SoundscapeType; volume: number }
  | { type: 'USER_CLOSE_CURRENT_TAB'; hostname: string; reason: string; url?: string; title?: string }
  | { type: 'WARNING_TIMEOUT'; hostname: string; reason: string; url?: string; title?: string }
  | { type: 'SWAT_ANIMATION_DONE'; hostname: string; reason: string; url?: string; title?: string }
  | { type: 'STARE_DONE' }
  | { type: 'SAVE_CAT_POSITION'; position: CatPosition }
  | { type: 'SET_CAT_MINIMIZED'; minimized: boolean }
  | { type: 'RESET_STATS' }
  | { type: 'SEMANTIC_DOWNLOAD' }
  | { type: 'SEMANTIC_DELETE' }
  | { type: 'SEMANTIC_TEST'; goal: string; sampleTitle: string }
  | { type: 'OFFSCREEN_EMBED_STATUS'; status: SemanticAiSettings['status']; progress?: number; error?: string };
