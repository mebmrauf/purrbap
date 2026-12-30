import { keywordMatches, phraseWordsMatch } from '../../shared/format';

const LOW_EFFORT_EXCUSES = [
  'bored',
  'just scrolling',
  'scroll',
  'idk',
  'nothing',
  'chill',
  'break',
  'meme',
  'memes',
  'fun',
  'funny',
  'relax',
  'reels',
  'shorts',
  '5 min',
  'quick break',
  'just checking',
  'checking'
];

const LEGITIMATE_EXCUSES = [
  'project',
  'group',
  'assignment',
  'homework',
  'deadline',
  'teacher',
  'professor',
  'tutor',
  'lab',
  'partner',
  'slides',
  'notes',
  'exam',
  'class',
  'urgent',
  'family',
  'call',
  'message',
  'dm',
  'meeting',
  'email',
  'pdf',
  'file'
];

export interface ExcuseEvaluation {
  approved: boolean;
  grantedMinutes: number;
  reply: string;
}

export function goalConfirmationMatches(typedGoal: string | undefined, activeGoal: string): boolean {
  return phraseWordsMatch(typedGoal, activeGoal, true);
}

export function evaluateExcuseLocally(
  reason: string,
  defaultMinutes: number,
  requireGoalTyping: boolean,
  activeGoal: string,
  typedGoal?: string
): ExcuseEvaluation {
  if (requireGoalTyping && !goalConfirmationMatches(typedGoal, activeGoal)) {
    return {
      approved: false,
      grantedMinutes: 0,
      reply: activeGoal
        ? `Type your goal first ("${activeGoal}") to prove this is intentional.`
        : 'Type "focus" first to prove this is intentional.'
    };
  }

  const clean = reason.trim().toLowerCase();
  if (clean.length < 4) {
    return {
      approved: false,
      grantedMinutes: 0,
      reply: 'Give a real reason (at least a few words).'
    };
  }

  const lowHit = LOW_EFFORT_EXCUSES.some((p) => clean === p || keywordMatches(clean, p));
  const legitHit = LEGITIMATE_EXCUSES.some((p) => keywordMatches(clean, p));

  if (lowHit && !legitHit) {
    return {
      approved: false,
      grantedMinutes: 0,
      reply: 'That sounds like a distraction urge. Park it for your break instead.'
    };
  }

  if (legitHit) {
    const grantedMinutes = Math.max(1, Math.min(5, defaultMinutes));
    return {
      approved: true,
      grantedMinutes,
      reply: `Fair enough. You have ${grantedMinutes} min.`
    };
  }

  // Neutral specific reason gets a shorter leash
  const shortMinutes = Math.max(1, Math.min(2, defaultMinutes));
  return {
    approved: true,
    grantedMinutes: shortMinutes,
    reply: `Okay, keeping it short (${shortMinutes} min).`
  };
}
