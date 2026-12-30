import {
  ALARM_OFFSCREEN_IDLE,
  OFFSCREEN_IDLE_TIMEOUT_MS,
  SEMANTIC_INFERENCE_TIMEOUT_MS
} from '../shared/constants';
import { loadSettings, saveSettings } from '../shared/storage';
import type { SoundscapeType } from '../shared/types';

const OFFSCREEN_URL = 'offscreen/offscreen.html';

export interface SemanticScoreResult {
  studySimilarity: number;
  distractionSimilarity: number;
  margin: number;
  latencyMs: number;
}

class OffscreenManager {
  private creating: Promise<void> | null = null;

  async hasDocument(): Promise<boolean> {
    if (typeof chrome.runtime.getContexts === 'function') {
      const contexts = await chrome.runtime.getContexts({
        contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
        documentUrls: [chrome.runtime.getURL(OFFSCREEN_URL)]
      });
      return contexts.length > 0;
    }
    return false;
  }

  async ensureDocument(): Promise<boolean> {
    if (await this.hasDocument()) {
      return true;
    }
    if (this.creating) {
      await this.creating;
      return this.hasDocument();
    }

    this.creating = chrome.offscreen
      .createDocument({
        url: OFFSCREEN_URL,
        reasons: [chrome.offscreen.Reason.WORKERS, chrome.offscreen.Reason.AUDIO_PLAYBACK],
        justification: 'Play optional procedural ambient soundscapes and run opt-in on-device semantic embeddings.'
      })
      .finally(() => {
        this.creating = null;
      });

    await this.creating;
    this.scheduleIdleUnload();
    return true;
  }

  scheduleIdleUnload(): void {
    chrome.alarms.create(ALARM_OFFSCREEN_IDLE, {
      when: Date.now() + OFFSCREEN_IDLE_TIMEOUT_MS
    });
  }

  async setSoundscape(soundscape: SoundscapeType, volume: number): Promise<void> {
    if (soundscape === 'off' || volume <= 0.005) {
      if (await this.hasDocument()) {
        await chrome.runtime
          .sendMessage({ target: 'offscreen', type: 'SET_SOUNDSCAPE', soundscape: 'off', volume: 0 })
          .catch(() => {});
      }
      return;
    }
    await this.ensureDocument();
    await chrome.runtime
      .sendMessage({ target: 'offscreen', type: 'SET_SOUNDSCAPE', soundscape, volume })
      .catch(() => {});
  }

  async closeDocument(): Promise<void> {
    chrome.alarms.clear(ALARM_OFFSCREEN_IDLE);
    if (!(await this.hasDocument())) {
      return;
    }
    const settings = await loadSettings();
    let audioActive = false;
    try {
      const res = (await chrome.runtime.sendMessage({ target: 'offscreen', type: 'UNLOAD' })) as
        | { audioActive?: boolean }
        | undefined;
      audioActive = Boolean(res?.audioActive);
    } catch {
      // Ignore if document is already closing
    }

    // Keep the singleton offscreen doc alive if procedural ambient sound is actively playing
    if (!audioActive && settings.soundscape === 'off') {
      try {
        await chrome.offscreen.closeDocument();
      } catch {
        // Safe no-op
      }
    }

    if (settings.semanticAi.downloaded && settings.semanticAi.status === 'ready') {
      settings.semanticAi.status = 'unloaded';
      await saveSettings(settings);
    }
  }

  async downloadModel(): Promise<{ ok: boolean; error?: string }> {
    try {
      await this.ensureDocument();
      const response = (await chrome.runtime.sendMessage({
        target: 'offscreen',
        type: 'INIT_MODEL'
      })) as { ok: boolean; error?: string } | undefined;
      this.scheduleIdleUnload();
      return response ?? { ok: false, error: 'No response from offscreen worker' };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  async deleteModel(): Promise<{ ok: boolean }> {
    try {
      if (await this.hasDocument()) {
        await chrome.runtime.sendMessage({ target: 'offscreen', type: 'DELETE_MODEL' });
      } else {
        // Delete cached Hugging Face / transformers weights directly if available
        if (typeof caches !== 'undefined') {
          const names = await caches.keys();
          await Promise.all(
            names
              .filter((n) => n.toLowerCase().includes('transformers'))
              .map((n) => caches.delete(n))
          );
        }
      }
      await this.closeDocument();
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  async scorePage(goal: string, summary: string): Promise<SemanticScoreResult | null> {
    try {
      const ok = await this.ensureDocument();
      if (!ok) return null;

      const timeoutPromise = new Promise<null>((resolve) => {
        setTimeout(() => resolve(null), SEMANTIC_INFERENCE_TIMEOUT_MS);
      });

      const workPromise = chrome.runtime
        .sendMessage({
          target: 'offscreen',
          type: 'SCORE_TEXT',
          goal,
          summary
        })
        .then((res) => (res && res.ok ? (res.result as SemanticScoreResult) : null))
        .catch(() => null);

      const result = await Promise.race([workPromise, timeoutPromise]);
      this.scheduleIdleUnload();
      return result;
    } catch {
      return null;
    }
  }
}

export const offscreenManager = new OffscreenManager();
