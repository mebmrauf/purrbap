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
  hangout: string[];
  wellness: string[];
  fed: string[];
  booped: string[];
  nap: string[];
  wake: string[];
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
    hangout: [
      'Just keeping you company.',
      'Cozy tab vibes.',
      '{name} is right here beside you.',
      'Tap me anytime to play or focus.'
    ],
    wellness: [
      'Quick sip of water?',
      '20-20-20: look 20 ft away for 20s.',
      'Roll your shoulders and unclench your jaw.',
      'Time for a quick stretch beside {name}.'
    ],
    fed: [
      'Crunch crunch! That was delicious.',
      '{name} does a happy little paw dance.',
      'Best snack ever. Thank you.',
      'Purring with a full tummy.'
    ],
    booped: [
      'Boop! Whiskers wiggling.',
      'Hey! Gentle on the nose.',
      '{name} blinked twice and forgave you.',
      'Tiny surprised chirp.'
    ],
    nap: [
      'Curling up for a cozy nap.',
      'Resting paws right here beside you.',
      '{name} is drifting into dreamland.'
    ],
    wake: [
      'Big stretch! Ready to hang out.',
      'Yawn... oh, hello again.',
      '{name} is awake and watching your cursor.'
    ],
    celebrate: 'Session complete. You earned that break.',
    breakRitual: '20-20-20: look 20 ft away for 20s and drink water.',
    greetings: {
      morning: 'Good morning. Cozy start ahead.',
      afternoon: 'Sunny afternoon vibes.',
      evening: 'Calm evening hangout.',
      night: 'Late night browsing. Sip some water.',
      latenight: 'Very late. Rest helps you feel better tomorrow.'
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
    hangout: [
      'Tomar shathe shudhu boshe achi.',
      'Darun cozy vibe cholche.',
      '{name} tomar pashei ache.',
      'Chaile khelte ba focus korte paro.'
    ],
    wellness: [
      'Ektu pani kheye nao?',
      '20s screen theke dure takao.',
      'Ghar ta ektu ghorao, relax koro.',
      '{name} er shathe ektu stretch koro.'
    ],
    fed: [
      'Kurmuch kurmuch! Darun khabar.',
      '{name} khushi te nachche.',
      'Pet bhore gese, thank you.',
      'Aro bhalo lagche ekhon.'
    ],
    booped: [
      'Boop! Naake chulke gelo.',
      'Oi, aste boop koro!',
      '{name} ektu obak hoye heshe dilo.',
      'Chotto ekta meow!'
    ],
    nap: [
      'Ektu ghumiye nichi ekhane.',
      'Cozy nap time.',
      '{name} chokh bujhe aram korche.'
    ],
    wake: [
      'Boro ekta ari bhanglam!',
      'Abar uthe porechi, hello.',
      '{name} ready tomar pashe thakte.'
    ],
    celebrate: 'Session done! Ebar bhalo kore break nao.',
    breakRitual: 'Ektu pani khao ar 20s dure takao.',
    greetings: {
      morning: 'Shokal shokal darun start.',
      afternoon: 'Shanto dupur, pashe achi.',
      evening: 'Shondhyay cozy hangout.',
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
    hangout: [
      'তোমাকে সঙ্গ দিতে পাশেই আছি।',
      'বেশ আরামদায়ক সময় কাটছে।',
      '{name} সবসময় তোমার পাশে আছে।',
      'ইচ্ছে হলে খেলতে বা ফোকাস করতে পারো।'
    ],
    wellness: [
      'একটু পানি খেয়ে নাও তো?',
      'চোখকে বিশ্রাম দাও: ২০ সেকেন্ড দূরে তাকাও।',
      'কাঁধ দুটো একটু হালকা করে ঘোরও।',
      '{name} এর সাথে একটু হাত-পা ছাড়ো।'
    ],
    fed: [
      'মচমচ! দারুণ স্বাদের খাবার।',
      '{name} আনন্দে লেজ নাড়ছে।',
      'পেট ভরে গেছে, ধন্যবাদ।',
      'এখন বেশ আরাম লাগছে।'
    ],
    booped: [
      'বুপ! নাকে সুড়সুড়ি লাগল।',
      'আস্তে করে নাকে টোকা দাও!',
      '{name} একটু অবাক হয়ে হেসে ফেলল।',
      'মিষ্টি ছোট্ট মিউ।'
    ],
    nap: [
      'এখানে একটু ঘুমিয়ে নিচ্ছি।',
      'আরামদায়ক ঘুমের সময়।',
      '{name} চোখ বন্ধ করে বিশ্রাম নিচ্ছে।'
    ],
    wake: [
      'বড় একটা আড়মোড়া ভেঙে উঠলাম!',
      'আবার জেগে গেছি, হ্যালো।',
      '{name} আবার তোমার পাশে আছে।'
    ],
    celebrate: 'সেশন শেষ! এবার সুন্দর একটি বিরতি নাও।',
    breakRitual: 'একটু পানি খাও এবং ২০ সেকেন্ড দূরে তাকাও।',
    greetings: {
      morning: 'সুপ্রভাত। সুন্দর একটা দিন শুরু হোক।',
      afternoon: 'শান্ত দুপুর, পাশেই আছি।',
      evening: 'সন্ধ্যায় আরামদায়ক আড্ডা।',
      night: 'রাত হচ্ছে, একটু পানি খেয়ে নাও।',
      latenight: 'অনেক রাত হয়েছে। একটু বিশ্রামও জরুরি।'
    }
  }
};

function formatLine(template: string, catName: string): string {
  const safeName = catName.trim() || 'Your cat';
  return template.replace(/\{name\}/g, safeName);
}

export type CompanionLineKind =
  | 'cheers'
  | 'petted'
  | 'caught'
  | 'hangout'
  | 'wellness'
  | 'fed'
  | 'booped'
  | 'nap'
  | 'wake';

export function pickCompanionLine(
  kind: CompanionLineKind,
  lang: CompanionLang = 'en',
  catName = ''
): string {
  const set = PHRASES[lang] ?? PHRASES.en;
  const list = set[kind];
  const raw = list[Math.floor(Math.random() * list.length)];
  return formatLine(raw, catName);
}

export function getCareMoodLabel(lastCaredAt?: number, now = Date.now()): string {
  if (!lastCaredAt) return 'Cozy';
  const minsAgo = (now - lastCaredAt) / 60000;
  if (minsAgo < 15) return 'Happy';
  if (minsAgo < 60) return 'Playful';
  if (minsAgo < 240) return 'Cozy';
  return 'Sleepy';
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
