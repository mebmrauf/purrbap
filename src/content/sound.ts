import type { TypingSoundStyle } from '../shared/types';

let audioCtx: AudioContext | null = null;
let sfxMasterGain: GainNode | null = null;
let sfxVolumeLevel = 0.85;

function getCtx(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  if (!audioCtx) {
    audioCtx = new AudioContext();
    sfxMasterGain = audioCtx.createGain();
    sfxMasterGain.gain.value = sfxVolumeLevel;
    sfxMasterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {
      // Autoplay policies may block until first user gesture
    });
  }
  return audioCtx;
}

function getOut(ctx: AudioContext): AudioNode {
  return sfxMasterGain ?? ctx.destination;
}

export function setSfxVolume(volume: number): void {
  sfxVolumeLevel = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.85));
  if (sfxMasterGain && audioCtx) {
    sfxMasterGain.gain.setTargetAtTime(sfxVolumeLevel, audioCtx.currentTime, 0.04);
  }
}

export function unlockAudio(enabled = true): void {
  if (!enabled || sfxVolumeLevel <= 0.005) return;
  getCtx();
}

export function isAudioRunning(): boolean {
  return Boolean(audioCtx && audioCtx.state === 'running');
}

export function playSoftBap(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(340, now);
  osc.frequency.exponentialRampToValueAtTime(110, now + 0.11);

  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

  osc.connect(gain);
  gain.connect(getOut(ctx));
  osc.start(now);
  osc.stop(now + 0.14);
}

export function playWarningChirp(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(410, now + 0.09);

  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

  osc.connect(gain);
  gain.connect(getOut(ctx));
  osc.start(now);
  osc.stop(now + 0.13);
}

let noiseBuffer: AudioBuffer | null = null;

function getClickNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const len = Math.floor(ctx.sampleRate * 0.04);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const env = Math.exp(-i / (len * 0.22));
    data[i] = (Math.random() * 2 - 1) * env;
  }
  noiseBuffer = buf;
  return buf;
}

const KALIMBA_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
let kalimbaIdx = 0;

export function playKeyTap(enabled: boolean, style: TypingSoundStyle = 'thock'): void {
  if (!enabled || style === 'off') return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const pitchJitter = 0.9 + Math.random() * 0.22;

  if (style === 'marimba') {
    // Gentle pentatonic kalimba/marimba pluck
    const freq = KALIMBA_NOTES[kalimbaIdx % KALIMBA_NOTES.length];
    kalimbaIdx = (kalimbaIdx + 1 + (Math.random() > 0.65 ? 1 : 0)) % KALIMBA_NOTES.length;

    const fund = ctx.createOscillator();
    const fundGain = ctx.createGain();
    fund.type = 'sine';
    fund.frequency.setValueAtTime(freq, now);
    fundGain.gain.setValueAtTime(0.001, now);
    fundGain.gain.linearRampToValueAtTime(0.075, now + 0.008);
    fundGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    fund.connect(fundGain);
    fundGain.connect(getOut(ctx));
    fund.start(now);
    fund.stop(now + 0.22);

    const over = ctx.createOscillator();
    const overGain = ctx.createGain();
    over.type = 'triangle';
    over.frequency.setValueAtTime(freq * 2, now);
    overGain.gain.setValueAtTime(0.018, now);
    overGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    over.connect(overGain);
    overGain.connect(getOut(ctx));
    over.start(now);
    over.stop(now + 0.07);
    return;
  }

  if (style === 'typewriter') {
    // Crisp vintage typewriter snap + faint metallic tine overtone
    const snap = ctx.createBufferSource();
    snap.buffer = getClickNoiseBuffer(ctx);
    const snapFilter = ctx.createBiquadFilter();
    snapFilter.type = 'bandpass';
    snapFilter.frequency.setValueAtTime(3400 * pitchJitter, now);
    snapFilter.Q.setValueAtTime(2.6, now);
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(0.11, now);
    snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    snap.connect(snapFilter);
    snapFilter.connect(snapGain);
    snapGain.connect(getOut(ctx));
    snap.start(now);

    const tine = ctx.createOscillator();
    const tineGain = ctx.createGain();
    tine.type = 'triangle';
    tine.frequency.setValueAtTime(1180 * pitchJitter, now);
    tine.frequency.exponentialRampToValueAtTime(760, now + 0.025);
    tineGain.gain.setValueAtTime(0.032, now);
    tineGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    tine.connect(tineGain);
    tineGain.connect(getOut(ctx));
    tine.start(now);
    tine.stop(now + 0.032);
    return;
  }

  // Classic crisp subtle keycap click (bandpass noise burst)
  const noise = ctx.createBufferSource();
  noise.buffer = getClickNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1650 * pitchJitter, now);
  filter.Q.setValueAtTime(1.4, now);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.085, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(getOut(ctx));
  noise.start(now);

  // Warm soft mechanical "thock" body
  const thock = ctx.createOscillator();
  const thockGain = ctx.createGain();
  thock.type = 'triangle';
  thock.frequency.setValueAtTime(190 * pitchJitter, now);
  thock.frequency.exponentialRampToValueAtTime(95, now + 0.028);
  thockGain.gain.setValueAtTime(0.055, now);
  thockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
  thock.connect(thockGain);
  thockGain.connect(getOut(ctx));
  thock.start(now);
  thock.stop(now + 0.034);
}

export function playPurr(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const carrier = ctx.createOscillator();
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  carrier.type = 'sawtooth';
  carrier.frequency.setValueAtTime(52, now);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(140, now);

  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(24, now);
  lfoGain.gain.setValueAtTime(0.035, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.045, now + 0.12);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

  lfo.connect(lfoGain);
  lfoGain.connect(gain.gain);
  carrier.connect(filter);
  filter.connect(gain);
  gain.connect(getOut(ctx));

  carrier.start(now);
  lfo.start(now);
  carrier.stop(now + 0.9);
  lfo.stop(now + 0.9);
}

export function playCelebrateChime(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99];
  notes.forEach((freq, i) => {
    const t = now + i * 0.11;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.11, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    osc.connect(gain);
    gain.connect(getOut(ctx));
    osc.start(t);
    osc.stop(t + 0.38);
  });
}

export function playYarnPop(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(390, now);
  osc.frequency.exponentialRampToValueAtTime(620, now + 0.08);
  gain.gain.setValueAtTime(0.09, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
  osc.connect(gain);
  gain.connect(getOut(ctx));
  osc.start(now);
  osc.stop(now + 0.11);
}

export function playBoop(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(640, now);
  osc.frequency.exponentialRampToValueAtTime(880, now + 0.045);
  osc.frequency.exponentialRampToValueAtTime(520, now + 0.095);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.085, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  osc.connect(gain);
  gain.connect(getOut(ctx));
  osc.start(now);
  osc.stop(now + 0.12);
}

export function playSnackCrunch(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  [0, 0.085, 0.17].forEach((offset, idx) => {
    const t = now + offset;
    const src = ctx.createBufferSource();
    src.buffer = getClickNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400 + idx * 240, t);
    filter.Q.setValueAtTime(1.8, t);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(getOut(ctx));
    src.start(t);
  });
}

function synthMeowVoice(
  ctx: AudioContext,
  startAt: number,
  variant: 'cute' | 'angry',
  pitchScale = 1
): void {
  const osc = ctx.createOscillator();
  const formant1 = ctx.createBiquadFilter();
  const formant2 = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  const dur = variant === 'angry' ? 0.36 : 0.34;
  osc.type = variant === 'angry' ? 'sawtooth' : 'triangle';

  if (variant === 'angry') {
    // Dramatic cartoon "mroww!" pitch contour with playful flutter
    osc.frequency.setValueAtTime(430 * pitchScale, startAt);
    osc.frequency.exponentialRampToValueAtTime(860 * pitchScale, startAt + 0.11);
    osc.frequency.exponentialRampToValueAtTime(340 * pitchScale, startAt + dur);

    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.type = 'sine';
    vib.frequency.setValueAtTime(28, startAt);
    vibGain.gain.setValueAtTime(32, startAt);
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);
    vib.start(startAt);
    vib.stop(startAt + dur + 0.04);

    formant1.type = 'bandpass';
    formant1.Q.setValueAtTime(4.2, startAt);
    formant1.frequency.setValueAtTime(920, startAt);
    formant1.frequency.exponentialRampToValueAtTime(1850, startAt + 0.1);
    formant1.frequency.exponentialRampToValueAtTime(760, startAt + dur);

    formant2.type = 'bandpass';
    formant2.Q.setValueAtTime(3.2, startAt);
    formant2.frequency.setValueAtTime(2200, startAt);
    formant2.frequency.exponentialRampToValueAtTime(1350, startAt + dur);

    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.linearRampToValueAtTime(0.085, startAt + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + dur);
  } else {
    // Soft affectionate "mew" vowel glide (/i/ -> /a/ -> /u/)
    osc.frequency.setValueAtTime(520 * pitchScale, startAt);
    osc.frequency.exponentialRampToValueAtTime(740 * pitchScale, startAt + 0.09);
    osc.frequency.exponentialRampToValueAtTime(470 * pitchScale, startAt + dur);

    formant1.type = 'bandpass';
    formant1.Q.setValueAtTime(3.0, startAt);
    formant1.frequency.setValueAtTime(640, startAt);
    formant1.frequency.exponentialRampToValueAtTime(1380, startAt + 0.12);
    formant1.frequency.exponentialRampToValueAtTime(720, startAt + dur);

    formant2.type = 'bandpass';
    formant2.Q.setValueAtTime(2.6, startAt);
    formant2.frequency.setValueAtTime(1800, startAt);
    formant2.frequency.exponentialRampToValueAtTime(1180, startAt + dur);

    gain.gain.setValueAtTime(0.001, startAt);
    gain.gain.linearRampToValueAtTime(0.11, startAt + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, startAt + dur);
  }

  const mix = ctx.createGain();
  mix.gain.setValueAtTime(1.0, startAt);
  osc.connect(formant1);
  osc.connect(formant2);
  formant1.connect(mix);
  formant2.connect(mix);
  mix.connect(gain);
  gain.connect(getOut(ctx));

  osc.start(startAt);
  osc.stop(startAt + dur + 0.05);
}

export function playMeow(enabled: boolean, variant: 'cute' | 'angry' = 'cute', pitchScale = 1): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  synthMeowVoice(ctx, ctx.currentTime, variant, pitchScale);
}

export function playBubblePop(enabled: boolean): void {
  if (!enabled || sfxVolumeLevel <= 0.005) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  const base = 480 + Math.random() * 260;
  osc.frequency.setValueAtTime(base, now);
  osc.frequency.exponentialRampToValueAtTime(base * 1.9, now + 0.055);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.09, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
  osc.connect(gain);
  gain.connect(getOut(ctx));
  osc.start(now);
  osc.stop(now + 0.085);
}

export function playHighFive(enabled: boolean): void {
  if (!enabled || sfxVolumeLevel <= 0.005) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  // Crisp soft slap + bright cheerful ping
  const snap = ctx.createBufferSource();
  snap.buffer = getClickNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1900, now);
  bp.Q.setValueAtTime(1.2, now);
  const sg = ctx.createGain();
  sg.gain.setValueAtTime(0.11, now);
  sg.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
  snap.connect(bp);
  bp.connect(sg);
  sg.connect(getOut(ctx));
  snap.start(now);

  const chime = ctx.createOscillator();
  const cg = ctx.createGain();
  chime.type = 'triangle';
  chime.frequency.setValueAtTime(659.25, now + 0.02);
  chime.frequency.exponentialRampToValueAtTime(987.77, now + 0.1);
  cg.gain.setValueAtTime(0.001, now + 0.02);
  cg.gain.linearRampToValueAtTime(0.095, now + 0.04);
  cg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
  chime.connect(cg);
  cg.connect(getOut(ctx));
  chime.start(now + 0.02);
  chime.stop(now + 0.26);
}

export function playMeowPair(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  synthMeowVoice(ctx, now, 'cute', 0.96);
  synthMeowVoice(ctx, now + 0.39, 'cute', 1.12);
}
