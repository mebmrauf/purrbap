import { SEMANTIC_MODEL_ID } from '../shared/constants';
import type { SoundscapeType } from '../shared/types';

type EmbeddingArray = Float32Array | number[];
type FeatureExtractor = (
  text: string,
  options?: { pooling?: 'mean' | 'cls' | 'none'; normalize?: boolean }
) => Promise<{ data: EmbeddingArray }>;

const STUDY_ANCHOR_TEXT =
  'university lecture, textbook chapter, exam review, tutorial, documentation, coding guide, scientific explanation, math notes';
const DISTRACTION_ANCHOR_TEXT =
  'funny memes, viral reels, fail compilation, celebrity gossip, prank clips, entertainment drama, gaming stream highlights, doomscrolling';

let extractor: FeatureExtractor | null = null;
let loadingPromise: Promise<FeatureExtractor> | null = null;
let cachedGoalText = '';
let cachedGoalVec: number[] | null = null;
let studyAnchorVec: number[] | null = null;
let distractionAnchorVec: number[] | null = null;

// Procedural ambient soundscape engine (0 KB audio assets)
let ambientCtx: AudioContext | null = null;
let ambientGain: GainNode | null = null;
let ambientSource: AudioBufferSourceNode | null = null;
let ambientLfo: OscillatorNode | null = null;
let ambientDetailTimer: number | null = null;
let ambientActive: SoundscapeType = 'off';
let cachedNoiseType: 'brown' | 'pink' | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;
let lastProgressSentAt = 0;
let lastProgressSentPct = -1;

function stopAmbient(suspendCtx = false): void {
  if (ambientDetailTimer !== null) {
    clearTimeout(ambientDetailTimer);
    ambientDetailTimer = null;
  }
  try {
    ambientSource?.stop();
  } catch {
    // Source may already be stopped
  }
  try {
    ambientLfo?.stop();
  } catch {
    // LFO may already be stopped
  }
  ambientSource?.disconnect();
  ambientLfo?.disconnect();
  ambientSource = null;
  ambientLfo = null;
  ambientActive = 'off';
  if (suspendCtx && ambientCtx && ambientCtx.state === 'running') {
    ambientCtx.suspend().catch(() => {});
  }
}

function scheduleFireplaceCrackle(): void {
  if (ambientActive !== 'fireplace' || !ambientCtx || !ambientGain) return;
  const delayMs = 260 + Math.random() * 1050;
  ambientDetailTimer = window.setTimeout(() => {
    if (ambientActive !== 'fireplace' || !ambientCtx || !ambientGain) return;
    const now = ambientCtx.currentTime;
    const len = Math.floor(ambientCtx.sampleRate * (0.012 + Math.random() * 0.018));
    const popBuf = ambientCtx.createBuffer(1, len, ambientCtx.sampleRate);
    const ch = popBuf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
    }
    const pop = ambientCtx.createBufferSource();
    pop.buffer = popBuf;
    const bp = ambientCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100 + Math.random() * 1400;
    bp.Q.value = 2.0;
    const g = ambientCtx.createGain();
    g.gain.value = 0.08 + Math.random() * 0.12;
    pop.connect(bp);
    bp.connect(g);
    g.connect(ambientGain);
    pop.start(now);
    scheduleFireplaceCrackle();
  }, delayMs);
}

function scheduleNightCrickets(): void {
  if (ambientActive !== 'night' || !ambientCtx || !ambientGain) return;
  const delayMs = 1300 + Math.random() * 2200;
  ambientDetailTimer = window.setTimeout(() => {
    if (ambientActive !== 'night' || !ambientCtx || !ambientGain) return;
    const baseFreq = 3250 + Math.random() * 450;
    const pulses = Math.random() > 0.4 ? 3 : 2;
    for (let i = 0; i < pulses; i++) {
      const start = ambientCtx.currentTime + i * 0.09;
      const osc = ambientCtx.createOscillator();
      const g = ambientCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.032, start + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.065);
      osc.connect(g);
      g.connect(ambientGain);
      osc.start(start);
      osc.stop(start + 0.07);
    }
    scheduleNightCrickets();
  }, delayMs);
}

function setAmbientSoundscape(type: SoundscapeType, volume: number): void {
  const safeVol = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0));
  if (type === 'off' || safeVol <= 0.005) {
    stopAmbient(true);
    return;
  }

  if (!ambientCtx) {
    ambientCtx = new AudioContext();
    ambientGain = ambientCtx.createGain();
    ambientGain.connect(ambientCtx.destination);
  }
  if (ambientCtx.state === 'suspended') {
    ambientCtx.resume().catch(() => {});
  }

  if (ambientActive === type && ambientGain) {
    ambientGain.gain.setTargetAtTime(safeVol * 0.28, ambientCtx.currentTime, 0.2);
    return;
  }

  stopAmbient(false);
  if (!ambientGain) return;

  // Cache 6-second organic noise buffer to avoid reallocating on every switch
  const sampleRate = ambientCtx.sampleRate;
  const neededKind: 'brown' | 'pink' = type === 'brown' || type === 'fireplace' ? 'brown' : 'pink';
  let buffer = cachedNoiseBuffer;
  if (!buffer || cachedNoiseType !== neededKind || buffer.sampleRate !== sampleRate) {
    const length = sampleRate * 6;
    buffer = ambientCtx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (neededKind === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.3;
      }
    } else {
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        data[i] = (b0 + b1 + b2 + b3 + white * 0.04) * 0.18;
      }
    }

    // Crossfade last 0.15s into start so the loop seam is inaudible
    const fadeSamples = Math.floor(sampleRate * 0.15);
    for (let i = 0; i < fadeSamples; i++) {
      const t = i / fadeSamples;
      data[length - fadeSamples + i] = data[length - fadeSamples + i] * (1 - t) + data[i] * t;
    }
    cachedNoiseBuffer = buffer;
    cachedNoiseType = neededKind;
  }

  const src = ambientCtx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;

  const lowpass = ambientCtx.createBiquadFilter();
  lowpass.type = 'lowpass';

  if (type === 'rain') {
    const highpass = ambientCtx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 180;
    lowpass.frequency.value = 1450;
    src.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(ambientGain);
  } else if (type === 'breeze') {
    // Slow breathing filter (0.14 Hz = ~7s gentle wave/wind swell)
    lowpass.frequency.value = 420;
    lowpass.Q.value = 0.6;
    const lfo = ambientCtx.createOscillator();
    const lfoGain = ambientCtx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(lowpass.frequency);
    lfo.start();
    ambientLfo = lfo;
    src.connect(lowpass);
    lowpass.connect(ambientGain);
  } else if (type === 'fireplace') {
    lowpass.frequency.value = 170;
    src.connect(lowpass);
    lowpass.connect(ambientGain);
    ambientActive = type;
    scheduleFireplaceCrackle();
  } else if (type === 'night') {
    lowpass.frequency.value = 260;
    src.connect(lowpass);
    lowpass.connect(ambientGain);
    ambientActive = type;
    scheduleNightCrickets();
  } else {
    lowpass.frequency.value = 320;
    src.connect(lowpass);
    lowpass.connect(ambientGain);
  }

  ambientGain.gain.setValueAtTime(safeVol * 0.28, ambientCtx.currentTime);
  src.start();
  ambientSource = src;
  ambientActive = type;
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function toNumberArray(vec: EmbeddingArray): number[] {
  return Array.from(vec);
}

function reportStatus(status: 'downloading' | 'ready' | 'unloaded' | 'error', progress?: number, error?: string): void {
  if (status === 'downloading' && typeof progress === 'number') {
    const now = Date.now();
    if (now - lastProgressSentAt < 250 && Math.abs(progress - lastProgressSentPct) < 5 && progress < 98) {
      return;
    }
    lastProgressSentAt = now;
    lastProgressSentPct = progress;
  }
  chrome.runtime
    .sendMessage({
      type: 'OFFSCREEN_EMBED_STATUS',
      status,
      progress,
      error
    })
    .catch(() => {});
}

async function ensureExtractor(): Promise<FeatureExtractor> {
  if (extractor) return extractor;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    reportStatus('downloading', 5);
    const { pipeline, env } = await import('@huggingface/transformers');

    env.allowLocalModels = false;
    env.useBrowserCache = true;
    if (env.backends?.onnx?.wasm) {
      env.backends.onnx.wasm.numThreads = 1;
      env.backends.onnx.wasm.wasmPaths = chrome.runtime.getURL('assets/wasm/');
    }

    const loaded = (await pipeline('feature-extraction', SEMANTIC_MODEL_ID, {
      dtype: 'q8',
      progress_callback: (info: { status?: string; progress?: number }) => {
        if (typeof info.progress === 'number') {
          reportStatus('downloading', Math.min(98, Math.round(info.progress)));
        }
      }
    })) as unknown as FeatureExtractor;

    extractor = loaded;
    const [studyOut, distractOut] = await Promise.all([
      loaded(STUDY_ANCHOR_TEXT, { pooling: 'mean', normalize: true }),
      loaded(DISTRACTION_ANCHOR_TEXT, { pooling: 'mean', normalize: true })
    ]);
    studyAnchorVec = toNumberArray(studyOut.data);
    distractionAnchorVec = toNumberArray(distractOut.data);

    reportStatus('ready', 100);
    return loaded;
  })();

  try {
    return await loadingPromise;
  } catch (err) {
    reportStatus('error', 0, err instanceof Error ? err.message : String(err));
    throw err;
  } finally {
    loadingPromise = null;
  }
}

async function scoreText(goal: string, summary: string) {
  const start = performance.now();
  const model = await ensureExtractor();

  const cleanGoal = goal.trim().slice(0, 200);
  if (cleanGoal !== cachedGoalText || !cachedGoalVec) {
    const goalOut = await model(cleanGoal || 'studying coursework', { pooling: 'mean', normalize: true });
    cachedGoalVec = toNumberArray(goalOut.data);
    cachedGoalText = cleanGoal;
  }

  const pageOut = await model(summary.slice(0, 256), { pooling: 'mean', normalize: true });
  const pageVec = toNumberArray(pageOut.data);

  const goalSim = cachedGoalVec ? cosine(pageVec, cachedGoalVec) : 0;
  const studyAnchorSim = studyAnchorVec ? cosine(pageVec, studyAnchorVec) : 0;
  const distractionSim = distractionAnchorVec ? cosine(pageVec, distractionAnchorVec) : 0;

  const studySimilarity = Math.max(goalSim, goalSim * 0.72 + studyAnchorSim * 0.28);
  const margin = studySimilarity - distractionSim;

  return {
    studySimilarity,
    distractionSimilarity: distractionSim,
    margin,
    latencyMs: Math.round(performance.now() - start)
  };
}

function unloadModelOnly(): void {
  const hadModel = extractor !== null;
  extractor = null;
  cachedGoalVec = null;
  cachedGoalText = '';
  studyAnchorVec = null;
  distractionAnchorVec = null;
  if (hadModel) {
    reportStatus('unloaded');
  }
}

async function deleteCachedWeights(): Promise<void> {
  unloadModelOnly();
  if (typeof caches !== 'undefined') {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((n) => n.toLowerCase().includes('transformers'))
        .map((n) => caches.delete(n))
    );
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Reject messages from other extensions or untrusted content scripts
  if (sender.id !== chrome.runtime.id || sender.tab !== undefined) return false;
  if (!msg || msg.target !== 'offscreen') return false;

  if (msg.type === 'INIT_MODEL') {
    ensureExtractor()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    return true;
  }

  if (msg.type === 'SCORE_TEXT') {
    scoreText(msg.goal, msg.summary)
      .then((result) => sendResponse({ ok: true, result }))
      .catch((err) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    return true;
  }

  if (msg.type === 'SET_SOUNDSCAPE') {
    setAmbientSoundscape(msg.soundscape, msg.volume);
    sendResponse({ ok: true, active: ambientActive !== 'off' });
    return true;
  }

  if (msg.type === 'UNLOAD') {
    unloadModelOnly();
    sendResponse({ ok: true, audioActive: ambientActive !== 'off' });
    return true;
  }

  if (msg.type === 'DELETE_MODEL') {
    deleteCachedWeights()
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    return true;
  }

  return false;
});
