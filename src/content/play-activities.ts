import { playBubblePop, playHighFive, playWarningChirp } from './sound';

export interface PlayActivityCallbacks {
  setExpression: (expr: 'curious' | 'excited' | 'proud' | 'surprised' | 'comforting' | 'neutral', ms?: number) => void;
  showLine: (kind: 'highfive' | 'peekaboo' | 'bubbles') => void;
  spawnSparkles: () => void;
  isSoundEnabled: () => boolean;
  scheduleTimer: (fn: () => void, ms: number) => number;
  hasPartner: () => boolean;
}

/**
 * Interactive Paw High-Five: main cat raises its paw right away.
 * Click the button for an instant clap; if unattended for ~1.8s, the partner cat
 * automatically leaps in and slaps paws with a golden starburst (or main cat waves happily).
 */
export function launchHighFive(root: HTMLElement, layer: HTMLElement, cb: PlayActivityCallbacks): void {
  layer.querySelector('.pb-highfive-btn')?.remove();
  layer.querySelector('.pb-hf-star')?.remove();
  cb.setExpression('excited', 3600);
  root.dataset.activity = 'highfive-ready';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'pb-highfive-btn';
  btn.setAttribute('aria-label', 'Give cat a paw high-five');
  btn.innerHTML = `<svg viewBox="0 0 36 36" width="26" height="26" aria-hidden="true">
    <ellipse cx="18" cy="21" rx="10" ry="8.5" fill="#FFF7EB" stroke="#3B2F28" stroke-width="1.8"/>
    <circle cx="18" cy="22" r="3.4" fill="#EFA2B2"/>
    <circle cx="12.5" cy="14.5" r="2.2" fill="#EFA2B2"/>
    <circle cx="18" cy="12" r="2.2" fill="#EFA2B2"/>
    <circle cx="23.5" cy="14.5" r="2.2" fill="#EFA2B2"/>
  </svg><span>High five</span>`;

  let done = false;
  const slap = (showToast: boolean) => {
    if (done) return;
    done = true;
    btn.remove();
    root.dataset.activity = 'highfive-slap';

    const star = document.createElement('div');
    star.className = 'pb-hf-star';
    star.innerHTML = `<svg viewBox="0 0 56 56" width="52" height="52" aria-hidden="true">
      <polygon points="28,2 34,19 52,19 37,30 43,48 28,37 13,48 19,30 4,19 22,19" fill="#F2B85E" stroke="#B84A2B" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="28" cy="26" r="6" fill="#FFFDF8"/>
    </svg>`;
    layer.appendChild(star);

    playHighFive(cb.isSoundEnabled());
    cb.setExpression('proud', 1700);
    cb.spawnSparkles();
    if (showToast) cb.showLine('highfive');

    cb.scheduleTimer(() => {
      star.remove();
      if (root.dataset.activity === 'highfive-slap') {
        root.dataset.activity = '';
      }
    }, 950);
  };

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    slap(true);
  });
  layer.appendChild(btn);

  // If user didn't click first, partner cat (or joyful solo clap) finishes the high-five automatically
  cb.scheduleTimer(() => {
    if (done) return;
    if (cb.hasPartner()) {
      slap(true);
    } else {
      slap(false);
    }
  }, 1900);
}

/**
 * Peekaboo: drops a soft cream cushion over the cat, peeks curiously,
 * then pops cleanly back up with a gentle chirp.
 */
export function launchPeekaboo(root: HTMLElement, layer: HTMLElement, cb: PlayActivityCallbacks): void {
  layer.querySelector('.pb-peek-cushion')?.remove();
  const cushion = document.createElement('div');
  cushion.className = 'pb-peek-cushion';
  cushion.innerHTML = `<svg viewBox="0 0 130 66" width="118" height="60" aria-hidden="true">
    <path d="M 10 22 Q 65 2 120 22 Q 126 52 110 60 Q 65 66 20 60 Q 4 52 10 22 Z" fill="#F2DEC6" stroke="#5A4535" stroke-width="2" stroke-linejoin="round"/>
    <path d="M 24 28 Q 65 18 106 28" fill="none" stroke="#E4C4A2" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="65" cy="40" r="3" fill="#D4AE86"/>
  </svg>`;
  layer.appendChild(cushion);
  root.dataset.peekaboo = 'hide';
  cb.setExpression('curious', 2800);

  cb.scheduleTimer(() => {
    root.dataset.peekaboo = 'peek';
  }, 850);

  cb.scheduleTimer(() => {
    root.dataset.peekaboo = 'pop';
    cushion.classList.add('pb-exit');
    cb.setExpression('surprised', 1100);
    playWarningChirp(cb.isSoundEnabled());
    cb.showLine('peekaboo');
  }, 1850);

  cb.scheduleTimer(() => {
    root.dataset.peekaboo = '';
    cushion.remove();
  }, 2450);
}

/**
 * Bubble Pop: spawns 6 skippable floating iridescent bubbles around the stage.
 * User can pop any bubble; cats also playfully leap up to pop a couple automatically.
 */
export function launchBubblePop(root: HTMLElement, layer: HTMLElement, cb: PlayActivityCallbacks): void {
  layer.querySelectorAll('.pb-bubble-toy').forEach((el) => el.remove());
  cb.setExpression('curious', 4800);
  let popped = 0;
  const bubbles: HTMLButtonElement[] = [];

  const popBubble = (b: HTMLButtonElement, notify: boolean) => {
    if (!b.isConnected || b.classList.contains('pb-popped')) return;
    b.classList.add('pb-popped');
    popped += 1;
    playBubblePop(cb.isSoundEnabled());
    cb.setExpression(popped >= 3 ? 'excited' : 'surprised', 900);
    if (notify && (popped === 1 || popped === 6)) {
      cb.showLine('bubbles');
    }
    cb.scheduleTimer(() => b.remove(), 220);
  };

  for (let i = 0; i < 6; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pb-bubble-toy';
    const size = 20 + (i % 3) * 8;
    const left = 18 + ((i * 34) % 165);
    const delay = (i * 0.24).toFixed(2);
    b.style.width = `${size}px`;
    b.style.height = `${size}px`;
    b.style.left = `${left}px`;
    b.style.animationDelay = `${delay}s`;
    b.setAttribute('aria-label', 'Pop bubble');

    b.addEventListener('click', (e) => {
      e.stopPropagation();
      popBubble(b, true);
    });
    bubbles.push(b);
    layer.appendChild(b);
    cb.scheduleTimer(() => {
      if (b.isConnected) b.remove();
    }, 5200);
  }

  // Main cat leaps up to pop a bubble automatically
  cb.scheduleTimer(() => {
    const target = bubbles.find((el) => el.isConnected && !el.classList.contains('pb-popped'));
    if (!target) return;
    root.dataset.gesture = 'catch';
    cb.scheduleTimer(() => popBubble(target, true), 260);
    cb.scheduleTimer(() => {
      if (root.dataset.gesture === 'catch') root.dataset.gesture = '';
    }, 760);
  }, 1350);

  // Partner cat (if visible) leaps up for another bubble
  cb.scheduleTimer(() => {
    const target = bubbles.find((el) => el.isConnected && !el.classList.contains('pb-popped'));
    if (!target) return;
    if (cb.hasPartner()) {
      root.dataset.gesture = 'catch-partner';
      cb.scheduleTimer(() => popBubble(target, false), 260);
      cb.scheduleTimer(() => {
        if (root.dataset.gesture === 'catch-partner') root.dataset.gesture = '';
      }, 760);
    } else {
      popBubble(target, false);
    }
  }, 2800);
}
