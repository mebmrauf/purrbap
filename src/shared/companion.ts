import type { CompanionLang, DailyStats, GiftKind, HabitData, UserFeeling } from './types';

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
  playfight: string[];
  bonk: string[];
  highfive: string[];
  peekaboo: string[];
  bubbles: string[];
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
    playfight: [
      'Play fight! Bap, bap, hug.',
      'Tiny paw wrestling break.',
      'They squabbled for 2 seconds and are best friends again.'
    ],
    bonk: [
      'BONK! Both leaped for the same one.',
      'Head-to-head collision. Both are dizzy and giggling.',
      'Oops, tiny forehead bonk!'
    ],
    highfive: [
      'Up high! Best paw five ever.',
      'Nice one! Teamwork makes the dream work.',
      'Crisp little paw slap!'
    ],
    peekaboo: [
      'Peekaboo! Found me.',
      'Boo! Just checking if you smiled.',
      'Sneaky cat popped right back out.'
    ],
    bubbles: [
      'Pop, pop! Tiny rainbow calm break.',
      'Caught a floating bubble.',
      'Soft bubbles for a gentle pause.'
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
    playfight: [
      'Choto khunshuti! Bap, bap, abar bhab.',
      'Dujone play fight kore abar hug korlo.',
      'Ektu maramari, ekhon abar best friend.'
    ],
    bonk: [
      'BONK! Dujone eki shathe lap diye dhakka.',
      'Kopal e kopal e choto bonk!',
      'Dujonei matha ghure heshe dilo.'
    ],
    highfive: [
      'High five! Darun paw slap.',
      'Chomotkar! Amra shera team.',
      'Thik shomoye dhore felecho.'
    ],
    peekaboo: [
      'Peekaboo! Khuje pele to.',
      'Hoi! Chotto surprise.',
      'Lukiye chilam, abar ber hlam.'
    ],
    bubbles: [
      'Pop pop! Chotto bubble break.',
      'Halka bubble ta fete gelo.',
      'Mon bhalo korar chotto khela.'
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
      'কাঁধ দুটো একটু হালকা করে ঘোরাও।',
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
    playfight: [
      'দুষ্টুমি খুনসুটি! একটু পরেই আবার ভাব।',
      'দুজন মিলে খেলায় মেতে উঠেছে।',
      'প্যাঁক প্যাঁক করে আবার জড়িয়ে ধরল।'
    ],
    bonk: [
      'বংক! দুজনেই একসাথে লাফ দিয়ে ধাক্কা খেল।',
      'কপালে কপালে মিষ্টি টক্কর!',
      'দুজনই হেসে গড়াগড়ি খাচ্ছে।'
    ],
    highfive: [
      'হাই ফাইভ! দারুণ হয়েছে।',
      'সুন্দর টিমওয়ার্ক! মিষ্টি একটা থাবা।',
      'একদম ঠিক সময়ে ধরে ফেলেছ।'
    ],
    peekaboo: [
      'পিকাবু! খুঁজে পেলে তো।',
      'উঁকি দিয়েই ফিরে এলাম।',
      'ছোট্ট একটু লুকোচুরি!'
    ],
    bubbles: [
      'পপ পপ! হালকা বাবল বিরতি।',
      'একটা বাবল ফাটল!',
      'মন শান্ত করার ছোট্ট খেলা।'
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
  | 'wake'
  | 'playfight'
  | 'bonk'
  | 'highfive'
  | 'peekaboo'
  | 'bubbles';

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

const FEELING_LINES: Record<CompanionLang, Record<UserFeeling, string>> = {
  en: {
    good: 'Love that energy. Celebrating with you.',
    tired: 'Brought warm tea and a blanket. Go gently.',
    stressed: 'Let us take 30 calm seconds to breathe together.',
    low: 'I am right here. Small steps count today.'
  },
  banglish: {
    good: 'Darun energy! Tomar sathe celebrate korchi.',
    tired: 'Cha ar blanket enechi. Ektu aram koro.',
    stressed: 'Cholo 30 second shanto hoye shash nei.',
    low: 'Ami pashei achi. Choto step o boro kotha.'
  },
  bn: {
    good: 'দারুণ এনার্জি! তোমার সাথেই আনন্দ করছি।',
    tired: 'গরম চা আর কম্বল এনেছি। আজ একটু ধীরে চলো।',
    stressed: 'চলো ৩০ সেকেন্ড শান্ত হয়ে একসাথে শ্বাস নিই।',
    low: 'আমি তোমার পাশেই আছি। ছোট পদক্ষেপেও অনেক কিছু হয়।'
  }
};

const GIFT_LINES: Record<CompanionLang, Record<GiftKind, string>> = {
  en: {
    crane: 'Folded a tiny paper crane for good luck.',
    leaf: 'Found this warm golden leaf just for you.',
    flower: 'Picked a small daisy to brighten your tab.',
    cookie: 'Saved you the warmest cookie from the desk.'
  },
  banglish: {
    crane: 'Tomar jonno chotto paper crane banalam.',
    leaf: 'Shundor ekta shonali pata khuje pelam.',
    flower: 'Mon bhalo korar jonno chotto ekta ful.',
    cookie: 'Tomar jonno gorom ekta cookie rekhechi.'
  },
  bn: {
    crane: 'তোমার শুভকামনায় একটি কাগজের সারস বানালাম।',
    leaf: 'তোমার জন্য সুন্দর একটি সোনালি পাতা এনেছি।',
    flower: 'তোমার মন ভালো করতে ছোট্ট একটি ফুল।',
    cookie: 'তোমার জন্য গরম একটি কুকি রেখে দিয়েছি।'
  }
};

export function getFeelingLine(feeling: UserFeeling, lang: CompanionLang = 'en'): string {
  return (FEELING_LINES[lang] ?? FEELING_LINES.en)[feeling];
}

export function getGiftLine(kind: GiftKind, lang: CompanionLang = 'en'): string {
  return (GIFT_LINES[lang] ?? GIFT_LINES.en)[kind];
}

export function pickRandomGift(): GiftKind {
  const list: GiftKind[] = ['crane', 'leaf', 'flower', 'cookie'];
  return list[Math.floor(Math.random() * list.length)];
}

export function buildWhiskerLetter(
  habit: HabitData,
  stats: DailyStats,
  catName = '',
  lang: CompanionLang = 'en'
): string {
  const name = catName.trim() || 'Your cat';
  const days = Math.max(1, habit.streakDays);
  if (lang === 'bn') {
    return `${name} এর পক্ষ থেকে: তোমার ধারা ${days} দিন, এই সপ্তাহে ${habit.careActionsWeek} বার যত্ন নিয়েছ, মোট ${habit.breathsTaken} বার শান্ত হয়ে শ্বাস নিয়েছ, ${habit.smallWins.length} টি ছোট জয় জমা রেখেছ, ${habit.giftsReceived} টি উপহার পেয়েছ এবং আজ ${stats.focusMinutes} মিনিট ফোকাস করেছ। তুমি খুব সুন্দর করছ।`;
  }
  if (lang === 'banglish') {
    return `${name} bolche: ${days} diner streak, ei shoptaye ${habit.careActionsWeek} bar care nile, mot ${habit.breathsTaken} bar shanto hoye shash nile, ${habit.smallWins.length} ta choto win save korle, ${habit.giftsReceived} ta gift pele ar aj ${stats.focusMinutes}m focus korle. Darun korcho!`;
  }
  return `Dear friend, from ${name}: ${days}-day streak, ${habit.careActionsWeek} moments of care this week, ${habit.breathsTaken} calm ${habit.breathsTaken === 1 ? 'breath' : 'breaths'} total, ${habit.smallWins.length} saved ${habit.smallWins.length === 1 ? 'win' : 'wins'}, ${habit.giftsReceived} little ${habit.giftsReceived === 1 ? 'gift' : 'gifts'} received, and ${stats.focusMinutes}m focused today. Thank you for showing up.`;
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
