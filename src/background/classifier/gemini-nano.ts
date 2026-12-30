interface ChromeLanguageModelSession {
  prompt: (input: string) => Promise<string>;
  destroy?: () => void;
}

interface ChromeLanguageModelFactory {
  availability?: () => Promise<string>;
  capabilities?: () => Promise<{ available: string }>;
  create: (options?: { systemPrompt?: string }) => Promise<ChromeLanguageModelSession>;
}

function getFactory(): ChromeLanguageModelFactory | null {
  const g = globalThis as unknown as {
    ai?: { languageModel?: ChromeLanguageModelFactory };
    LanguageModel?: ChromeLanguageModelFactory;
  };
  return g.LanguageModel ?? g.ai?.languageModel ?? null;
}

export async function isGeminiNanoAvailable(): Promise<boolean> {
  const factory = getFactory();
  if (!factory) return false;
  try {
    if (typeof factory.availability === 'function') {
      const status = await factory.availability();
      return status === 'available' || status === 'readily';
    }
    if (typeof factory.capabilities === 'function') {
      const caps = await factory.capabilities();
      return caps.available === 'readily';
    }
  } catch {
    return false;
  }
  return false;
}

async function promptWithTimeout(session: ChromeLanguageModelSession, prompt: string, ms = 1800): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      session.prompt(prompt),
      new Promise<string>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), ms);
      })
    ]);
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function classifyWithGeminiNano(
  goal: string,
  summary: string
): Promise<{ allow: boolean; reason: string } | null> {
  const factory = getFactory();
  if (!factory || !(await isGeminiNanoAvailable())) return null;

  let session: ChromeLanguageModelSession | null = null;
  try {
    session = await factory.create({
      systemPrompt:
        'You classify webpages for a student focus extension. Reply ONLY with compact JSON: {"allow": boolean, "reason": "short phrase under 10 words"}.'
    });
    const prompt = `Study goal: "${goal || 'general studying'}"\nPage: "${summary.slice(0, 400)}"\nShould this page be allowed?`;
    const raw = await promptWithTimeout(session, prompt, 1800);
    const parsed = extractJsonObject(raw);
    if (typeof parsed?.allow !== 'boolean') return null;
    return {
      allow: parsed.allow,
      reason: typeof parsed.reason === 'string' ? parsed.reason.slice(0, 80) : 'Checked by built-in browser AI'
    };
  } catch {
    return null;
  } finally {
    session?.destroy?.();
  }
}

export async function judgeExcuseWithGeminiNano(
  goal: string,
  hostname: string,
  reason: string,
  maxMinutes: number
): Promise<{ approved: boolean; grantedMinutes: number; reply: string } | null> {
  const factory = getFactory();
  if (!factory || !(await isGeminiNanoAvailable())) return null;

  let session: ChromeLanguageModelSession | null = null;
  try {
    session = await factory.create({
      systemPrompt:
        'You are a witty but fair study companion cat deciding whether to allow a short distraction pass. Reply ONLY with compact JSON: {"approved": boolean, "minutes": number, "reply": "short phrase under 12 words"}.'
    });
    const prompt = `Goal: "${goal || 'studying'}"\nSite: "${hostname}"\nUser excuse: "${reason.slice(0, 140)}"\nMax minutes: ${maxMinutes}`;
    const raw = await promptWithTimeout(session, prompt, 1800);
    const parsed = extractJsonObject(raw);
    if (typeof parsed?.approved !== 'boolean') return null;
    const mins = typeof parsed.minutes === 'number' ? Math.max(1, Math.min(maxMinutes, Math.round(parsed.minutes))) : maxMinutes;
    return {
      approved: parsed.approved,
      grantedMinutes: parsed.approved ? mins : 0,
      reply: typeof parsed.reply === 'string' ? parsed.reply.slice(0, 90) : parsed.approved ? `Pass granted (${mins}m).` : 'Nice try, back to work.'
    };
  } catch {
    return null;
  } finally {
    session?.destroy?.();
  }
}
