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
  const cleanActive = activeGoal.trim().toLowerCase();
  const cleanTyped = (typedGoal ?? '').trim().toLowerCase();
  if (!cleanActive) {
    return cleanTyped === 'focus' || cleanTyped.length >= 4;
  }
  if (cleanTyped === cleanActive) return true;

  // Accept if the user typed at least 70% of the meaningful words from their study goal
  const activeWords = cleanActive.split(/\s+/).filter((w) => w.length >= 3);
  if (activeWords.length === 0) return cleanTyped.length >= 3;
  const matched = activeWords.filter((w) => cleanTyped.includes(w)).length;
  return matched / activeWords.length >= 0.7;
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

  const lowHit = LOW_EFFORT_EXCUSES.some((p) => clean === p || clean.includes(p));
  const legitHit = LEGITIMATE_EXCUSES.some((p) => clean.includes(p));

  if (lowHit && !legitHit) {
    return {
      approved: false,
      grantedMinutes: 0,
      reply: 'That sounds like a distraction urge. Park it for your break instead.'
    };
  }

  if (legitHit) {
    return {
      approved: true,
      grantedMinutes: Math.max(1, Math.min(5, defaultMinutes)),
      reply: `Fair enough. You have ${defaultMinutes} min.`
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
