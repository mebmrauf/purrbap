import type { DailyStats, HabitData } from './types';

export type StickerId =
  | 'first-hello'
  | 'first-win'
  | 'win-collector'
  | 'calm-breath'
  | 'deep-breather'
  | 'desk-bestie'
  | 'cozy-focus'
  | 'gift-friend';

export interface StickerDef {
  id: StickerId;
  title: string;
  desc: string;
  accent: string;
  bg: string;
}

export const STICKERS: StickerDef[] = [
  { id: 'first-hello', title: 'First Hello', desc: 'Met your companion', accent: '#B84A2B', bg: '#FDF0EB' },
  { id: 'first-win', title: 'Win Keeper', desc: 'Save 1 small win', accent: '#B88424', bg: '#FBF3DC' },
  { id: 'win-collector', title: 'Jar Full', desc: 'Save 5 small wins', accent: '#C96F55', bg: '#FDEEE8' },
  { id: 'calm-breath', title: 'Steady Breath', desc: 'Finish 1 calm breath', accent: '#3B7250', bg: '#E7F4EC' },
  { id: 'deep-breather', title: 'Calm Cloud', desc: 'Finish 5 calm breaths', accent: '#486F8A', bg: '#E6EFF5' },
  { id: 'desk-bestie', title: 'Desk Bestie', desc: 'Reach Bond Lv 3', accent: '#7D609B', bg: '#F1ECF7' },
  { id: 'cozy-focus', title: 'Cozy Focus', desc: 'Focus 25 min total', accent: '#8F5832', bg: '#F7EDE3' },
  { id: 'gift-friend', title: 'Tiny Gift', desc: 'Receive 1 cat gift', accent: '#B2526B', bg: '#FAEAEE' }
];

export interface StickerStatus extends StickerDef {
  earned: boolean;
}

function meetsRequirement(id: StickerId, habit: HabitData, stats?: DailyStats): boolean {
  const focusTotal = Math.max(habit.totalFocusMinutes ?? 0, stats?.focusMinutes ?? 0);
  switch (id) {
    case 'first-hello':
      return true;
    case 'first-win':
      return habit.smallWins.length >= 1;
    case 'win-collector':
      return habit.smallWins.length >= 5;
    case 'calm-breath':
      return habit.breathsTaken >= 1;
    case 'deep-breather':
      return habit.breathsTaken >= 5;
    case 'desk-bestie':
      return habit.bondXp >= 60;
    case 'cozy-focus':
      return focusTotal >= 25;
    case 'gift-friend':
      return habit.giftsReceived >= 1;
  }
}

export function getStickerStatuses(habit: HabitData, stats?: DailyStats): StickerStatus[] {
  const persisted = new Set(habit.earnedStickers ?? ['first-hello']);
  return STICKERS.map((s) => ({
    ...s,
    earned: persisted.has(s.id) || meetsRequirement(s.id, habit, stats)
  }));
}

export function mergeEarnedStickers(habit: HabitData, stats?: DailyStats): string[] {
  const set = new Set<string>(habit.earnedStickers ?? ['first-hello']);
  set.add('first-hello');
  for (const s of STICKERS) {
    if (meetsRequirement(s.id, habit, stats)) {
      set.add(s.id);
    }
  }
  return Array.from(set);
}

export function buildStickerSvg(id: StickerId, earned: boolean): string {
  const def = STICKERS.find((s) => s.id === id) ?? STICKERS[0];
  const color = earned ? def.accent : '#A5988D';
  const fillSoft = earned ? def.bg : '#F1ECE6';
  const stroke = earned ? def.accent : '#BEB2A7';

  let glyph = '';
  switch (id) {
    case 'first-hello':
      glyph = `<circle cx="14" cy="18" r="3.4" fill="${color}"/><circle cx="10.2" cy="12.5" r="1.9" fill="${color}"/><circle cx="14" cy="10.8" r="1.9" fill="${color}"/><circle cx="17.8" cy="12.5" r="1.9" fill="${color}"/>`;
      break;
    case 'first-win':
      glyph = `<path d="M14 6.5l2.2 4.6 5 .7-3.6 3.5.9 5L14 18l-4.5 2.3.9-5-3.6-3.5 5-.7z" fill="${color}" stroke="${color}" stroke-width="0.6" stroke-linejoin="round"/>`;
      break;
    case 'win-collector':
      glyph = `<rect x="9" y="9" width="10" height="12" rx="3" fill="none" stroke="${color}" stroke-width="1.8"/><line x1="10" y1="6.8" x2="18" y2="6.8" stroke="${color}" stroke-width="2" stroke-linecap="round"/><circle cx="12.5" cy="15.5" r="1.4" fill="${color}"/><circle cx="15.6" cy="13.8" r="1.4" fill="${color}"/><circle cx="14.5" cy="18" r="1.3" fill="${color}"/>`;
      break;
    case 'calm-breath':
      glyph = `<circle cx="14" cy="14" r="6.2" fill="none" stroke="${color}" stroke-width="1.8" opacity="0.65"/><circle cx="14" cy="14" r="3" fill="${color}"/>`;
      break;
    case 'deep-breather':
      glyph = `<path d="M8.5 17.5a3.2 3.2 0 0 1 .4-6.4 4.3 4.3 0 0 1 8.2-.8 2.9 2.9 0 0 1 1.4 5.5z" fill="${color}" opacity="0.9"/>`;
      break;
    case 'desk-bestie':
      glyph = `<path d="M14 20.5s-6-3.8-6-8a3.4 3.4 0 0 1 6-2 3.4 3.4 0 0 1 6 2c0 4.2-6 8-6 8z" fill="${color}"/>`;
      break;
    case 'cozy-focus':
      glyph = `<rect x="8.5" y="11" width="9.5" height="9" rx="2.2" fill="none" stroke="${color}" stroke-width="1.8"/><path d="M18 13h1.6a2 2 0 0 1 0 4H18" fill="none" stroke="${color}" stroke-width="1.7"/><path d="M11.5 8.5c0-1.2 1-1.6 1-2.6M14.8 8.5c0-1.2 1-1.6 1-2.6" fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round"/>`;
      break;
    case 'gift-friend':
      glyph = `<path d="M14 8c-3 2-5 5-5 8.2a5 5 0 0 0 10 0C19 13 17 10 14 8z" fill="${color}" opacity="0.88"/><line x1="14" y1="11.5" x2="14" y2="20" stroke="${fillSoft}" stroke-width="1.3" stroke-linecap="round"/>`;
      break;
  }

  return `<svg class="sticker-svg" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <circle cx="14" cy="14" r="12.5" fill="${fillSoft}" stroke="${stroke}" stroke-width="1.6"${earned ? '' : ' stroke-dasharray="3 2.5"'}/>
    ${glyph}
  </svg>`;
}
