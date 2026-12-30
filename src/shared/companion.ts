import type { CompanionLang } from './types';

export type DayMood = 'morning' | 'afternoon' | 'evening' | 'night' | 'latenight';

export interface BondInfo {
  level: number;
  title: string;
  xp: number;
  nextXp: number;
  progress: number;
}

const BOND_TIERS = [
  { level: 1, title: 'New Friend', minXp: 0, nextXp: 20 },
  { level: 2, title: 'Study Buddy', minXp: 20, nextXp: 60 },
  { level: 3, title: 'Desk Bestie', minXp: 60, nextXp: 140 },
  { level: 4, title: 'Soulmate Cat', minXp: 140, nextXp: 140 }
];

export function getBondInfo(xp: number): BondInfo {
  const safeXp = Math.max(0, Math.floor(xp));
  let tier = BOND_TIERS[0];
  for (const t of BOND_TIERS) {
    if (safeXp >= t.minXp) tier = t;
  }
  const span = tier.nextXp - tier.minXp;
  const progress = span > 0 ? Math.min(1, (safeXp - tier.minXp) / span) : 1;
  return { level: tier.level, title: tier.title, xp: safeXp, nextXp: tier.nextXp, progress };
}

export function getDayMood(date = new Date()): DayMood {
  const h = date.getHours();
  if (h >= 5 && h < 12) return 'morning';
  if (h >= 12 && h < 18) return 'afternoon';
  if (h >= 18 && h < 22) return 'evening';
  if (h >= 22) return 'night';
  return 'latenight';
}

interface PhraseSet {
  cheers: string[];
  petted: string[];
  caught: string[];
  celebrate: string;
  breakRitual: string;
  greetings: Record<DayMood, string>;
}

const PHRASES: Record<CompanionLang, PhraseSet> = {
  en: {
    cheers: [
      'Great focus. Keep going.',
      '{name} is proud of you.',
      'Steady progress beats cramming.',
      'Nice pace right now.'
    ],
    petted: [
      'Purring loudly.',
      '{name} loves that.',
      'Right behind the ears, please.',
      'Feeling cozy beside you.'
    ],
    caught: [
      'Caught you. Back to your notes.',
      '{name} saw that tab.',
      'Nice try. Stay locked in.'
    ],
    celebrate: 'Session complete. You earned that break.',
    breakRitual: '20-20-20: look 20 ft away for 20s and drink water.',
    greetings: {
      morning: 'Good morning. Slow start is still a start.',
      afternoon: 'Sunny afternoon focus.',
      evening: 'Calm evening session.',
      night: 'Late night grind. Sip some water.',
      latenight: 'Very late. Rest helps memory too.'
    }
  },
  banglish: {
    cheers: [
      'Darun focus! Ebhabei chole jao.',
      '{name} tomar jonno proud.',
      'Aste astei best progress hoy.',
      'Khub bhalo pace cholche.'
    ],
    petted: [
      'Purr purr! Khub bhalo lagche.',
      '{name} khushi hoye gese.',
      'Kaner pichone arektu dao.',
      'Tomar pashe bose darun lagche.'
    ],
    caught: [
      'Dhora pore gecho! Abar poray firo.',
      '{name} kintu dekhe felse.',
      'Oho, abar scroll? Back to study.'
    ],
    celebrate: 'Session done! Ebar bhalo kore break nao.',
    breakRitual: 'Ektu pani khao ar 20s dure takao.',
    greetings: {
      morning: 'Shokal shokal darun start.',
      afternoon: 'Choto goal niye focus koro.',
      evening: 'Shondhyay shanto pora.',
      night: 'Raat hoye gese. Ektu pani khao.',
      latenight: 'Onek raat! Ghumao ektu por.'
    }
  },
  bn: {
    cheers: [
      'দারুণ মনোযোগ! এভাবেই চালিয়ে যাও।',
      '{name} তোমাকে নিয়ে গর্বিত।',
      'ধীরে হলেও নিয়মিত পড়াই সেরা।',
      'চমৎকার গতিতে এগোচ্ছ।'
    ],
    petted: [
      'মিষ্টি ঘড়ঘড় শব্দ হচ্ছে।',
      '{name} খুব খুশি হয়েছে।',
      'কানের পেছনে আরেকটু আদর দাও।',
      'তোমার পাশে বসে আরাম লাগছে।'
    ],
    caught: [
      'ধরা পড়ে গেছ! আবার পড়ায় ফিরো।',
      '{name} কিন্তু দেখে ফেলেছে।',
      'আবার স্ক্রল? এখন মন দিয়ে পড়ো।'
    ],
    celebrate: 'সেশন শেষ! এবার সুন্দর একটি বিরতি নাও।',
    breakRitual: 'একটু পানি খাও এবং ২০ সেকেন্ড দূরে তাকাও।',
    greetings: {
      morning: 'সুপ্রভাত। ধীরে শুরু করাও ভালো শুরু।',
      afternoon: 'দুপুরের শান্ত ফোকাস সময়।',
      evening: 'সন্ধ্যায় মন দিয়ে একটু পড়াশোনা।',
      night: 'রাত হচ্ছে, একটু পানি খেয়ে নাও।',
      latenight: 'অনেক রাত হয়েছে। ঘুমও পরীক্ষার জন্য জরুরি।'
    }
  }
};

function formatLine(template: string, catName: string): string {
  const safeName = catName.trim() || 'Your cat';
  return template.replace(/\{name\}/g, safeName);
}

export function pickCompanionLine(
  kind: 'cheers' | 'petted' | 'caught',
  lang: CompanionLang = 'en',
  catName = ''
): string {
  const set = PHRASES[lang] ?? PHRASES.en;
  const list = set[kind];
  const raw = list[Math.floor(Math.random() * list.length)];
  return formatLine(raw, catName);
}

export function getCelebrateLine(lang: CompanionLang = 'en'): string {
  return (PHRASES[lang] ?? PHRASES.en).celebrate;
}

export function getBreakRitualLine(lang: CompanionLang = 'en'): string {
  return (PHRASES[lang] ?? PHRASES.en).breakRitual;
}

export function getDayGreeting(lang: CompanionLang = 'en', date = new Date()): string {
  const mood = getDayMood(date);
  return (PHRASES[lang] ?? PHRASES.en).greetings[mood];
}
