import { CAT_BREEDS, CAT_PERSONAS, buildCatSvg } from '../shared/cat-profiles';
import { getBreakRitualLine, getCelebrateLine, getDayGreeting, getDayMood, pickCompanionLine } from '../shared/companion';
import { computeGaze } from '../shared/eye-geometry';
import type { CatAccessory, CatBreed, CatMood, CatPersona, CatPosition, OverlayPushMessage } from '../shared/types';
import { ICONS } from './cat-svg';
import catCss from './cat.css?inline';
import { setFocusLensActive } from './focus-lens';
import { playBoop, playCelebrateChime, playKeyTap, playPurr, playSnackCrunch, playSoftBap, playWarningChirp, playYarnPop, unlockAudio } from './sound';

export interface ExcuseResponse {
  ok: boolean;
  approved?: boolean;
  reply?: string;
}

export interface OverlayCallbacks {
  onCloseTab: (hostname: string, reason: string, url: string, title: string) => void;
  onParkTab: (url: string, title: string, hostname: string, reason: string) => void;
  onRequestExcuse: (hostname: string, reason: string, typedGoal?: string) => Promise<ExcuseResponse>;
  onWarningTimeout: (hostname: string, reason: string, url: string, title: string) => void;
  onSwatDone: (hostname: string, reason: string, url: string, title: string) => void;
  onStareDone: () => void;
  onPetCat: () => void;
  onPlayYarn: () => void;
  onFeedCat: () => void;
  onBoopCat: () => void;
  onQuickFocus: () => void;
  onSavePosition: (position: CatPosition) => void;
  onSetMinimized: (minimized: boolean) => void;
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export class PurrBapOverlay {
  private host: HTMLDivElement | null = null;
  private shadow: ShadowRoot | null = null;
  private swatLayer: SVGSVGElement | null = null;
  private root: HTMLDivElement | null = null;
  private stage: HTMLDivElement | null = null;
  private catSlot: HTMLDivElement | null = null;
  private bubble: HTMLDivElement | null = null;
  private timerPill: HTMLDivElement | null = null;
  private miniPill: HTMLButtonElement | null = null;
  private miniLabel: HTMLSpanElement | null = null;
  private miniClock: HTMLSpanElement | null = null;
  private quickFocusBtn: HTMLButtonElement | null = null;
  private keyPop: HTMLDivElement | null = null;
  private renderedKey = '';

  private currentState: OverlayPushMessage | null = null;
  private clockTimer: number | null = null;
  private warningTimer: number | null = null;
  private warningRemaining = 0;
  private swatTimer: number | null = null;
  private stareTimer: number | null = null;
  private typingTimeout: number | null = null;
  private blinkTimer: number | null = null;
  private eyeRafId: number | null = null;
  private pendingPointer: { x: number; y: number } | null = null;
  private lastKeySoundAt = 0;
  private lastActivityAt = Date.now();
  private napTimer: number | null = null;
  private petLastX = 0;
  private petDir = 0;
  private petFlips = 0;
  private petResetTimer: number | null = null;
  private lastPetAt = 0;
  private greetedOnce = false;

  constructor(private readonly callbacks: OverlayCallbacks) {}

  private ensureMounted(): void {
    if (this.host && this.host.isConnected) return;

    const host = document.createElement('div');
    host.id = 'purrbap-shadow-host';
    const shadow = host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = catCss;
    shadow.appendChild(style);

    const root = document.createElement('div');
    root.className = 'pb-root pb-hidden';
    root.dataset.mood = 'studying';

    const bubble = document.createElement('div');
    bubble.className = 'pb-bubble pb-hidden';
    // Prevent host sites (e.g. YouTube shortcuts like p/k/f/m/space) from stealing keys typed in our Shadow DOM inputs
    for (const evtName of ['keydown', 'keyup', 'keypress'] as const) {
      bubble.addEventListener(evtName, (e) => {
        if ((e.target as HTMLElement | null)?.closest('input, textarea')) {
          e.stopPropagation();
        }
      });
    }

    const stage = document.createElement('div');
    stage.className = 'pb-stage';
    stage.innerHTML = `
      <div class="pb-controls">
        <button class="pb-icon-btn" data-action="pet" title="Pet companion">${ICONS.heart}</button>
        <button class="pb-icon-btn" data-action="feed" title="Feed snack">${ICONS.snack}</button>
        <button class="pb-icon-btn" data-action="yarn" title="Toss yarn ball">${ICONS.yarn}</button>
        <button class="pb-icon-btn" data-action="nap" title="Toggle nap">${ICONS.moon}</button>
        <button class="pb-icon-btn" data-action="quick-focus" title="Start quick focus">${ICONS.play}</button>
        <button class="pb-icon-btn" data-action="minimize" title="Minimize PurrBap">${ICONS.minimize}</button>
      </div>
      <div class="pb-key-pop" aria-hidden="true"></div>
      <div class="pb-cat-slot">${buildCatSvg('calico', 'female')}</div>
      <div class="pb-timer-pill"><span class="pb-pill-clock-icon">${ICONS.clock}</span><span class="pb-clock-text">PurrBap</span></div>
    `;
    this.renderedKey = 'calico:female';

    const miniPill = document.createElement('button');
    miniPill.className = 'pb-mini-pill pb-hidden';
    miniPill.title = 'Expand PurrBap';
    miniPill.innerHTML = `${ICONS.expand}<span class="pb-mini-label">PurrBap</span><span class="pb-mini-clock">50:00</span>`;

    root.appendChild(bubble);
    root.appendChild(stage);
    root.appendChild(miniPill);
    shadow.appendChild(root);

    document.documentElement.appendChild(host);

    this.host = host;
    this.shadow = shadow;
    this.root = root;
    this.stage = stage;
    this.catSlot = stage.querySelector('.pb-cat-slot');
    this.bubble = bubble;
    this.timerPill = stage.querySelector('.pb-clock-text');
    this.miniPill = miniPill;
    this.miniLabel = miniPill.querySelector('.pb-mini-label');
    this.miniClock = miniPill.querySelector('.pb-mini-clock');
    this.quickFocusBtn = stage.querySelector('[data-action="quick-focus"]');
    this.keyPop = stage.querySelector('.pb-key-pop');

    stage.querySelector('[data-action="pet"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerPetReaction();
    });

    stage.querySelector('[data-action="feed"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerFeedReaction(true);
    });

    stage.querySelector('[data-action="yarn"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerYarnReaction(true);
    });

    stage.querySelector('[data-action="nap"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerNapToggle();
    });

    this.catSlot?.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      this.triggerBoopReaction(true);
    });

    stage.querySelector('[data-action="quick-focus"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onQuickFocus();
    });

    stage.querySelector('[data-action="minimize"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onSetMinimized(true);
    });

    miniPill.addEventListener('click', () => {
      this.callbacks.onSetMinimized(false);
    });

    this.setupDrag(stage);
  }

  private setupDrag(handle: HTMLElement): void {
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startY = 0;
    let startRight = 24;
    let startBottom = 24;

    handle.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement)?.closest('button')) return;
      if (!this.root) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      startRight = parseFloat(this.root.style.right || '24');
      startBottom = parseFloat(this.root.style.bottom || '24');
      handle.setPointerCapture(e.pointerId);
    });

    handle.addEventListener('pointermove', (e) => {
      if (!dragging || !this.root) return;
      const dx = startX - e.clientX;
      const dy = startY - e.clientY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
      const right = Math.max(8, Math.min(window.innerWidth - 190, startRight + dx));
      const bottom = Math.max(8, Math.min(window.innerHeight - 190, startBottom + dy));
      this.root.style.right = `${Math.round(right)}px`;
      this.root.style.bottom = `${Math.round(bottom)}px`;
    });

    handle.addEventListener('pointerup', () => {
      if (!dragging || !this.root) return;
      dragging = false;
      if (!moved) {
        this.showCheer();
        return;
      }
      this.callbacks.onSavePosition({
        right: Math.round(parseFloat(this.root.style.right || '24')),
        bottom: Math.round(parseFloat(this.root.style.bottom || '24'))
      });
    });
  }

  private showCheer(customText?: string): void {
    if (!this.root) return;
    const mood = this.root.dataset.mood as CatMood;
    if (!customText && mood !== 'studying' && mood !== 'typing' && mood !== 'break' && mood !== 'petted') return;

    const lang = this.currentState?.companionLang ?? 'en';
    const name = this.currentState?.catName ?? '';
    const line = customText ?? pickCompanionLine('cheers', lang, name);

    this.root.dataset.cheer = 'false';
    void this.root.offsetWidth;
    this.root.dataset.cheer = 'true';

    this.root.querySelector('.pb-cheer-toast')?.remove();
    const toast = document.createElement('div');
    toast.className = 'pb-cheer-toast';
    toast.textContent = line;
    this.root.insertBefore(toast, this.root.firstChild);
    window.setTimeout(() => {
      toast.remove();
      if (this.root) this.root.dataset.cheer = 'false';
    }, 2600);
  }

  private spawnConfetti(): void {
    if (!this.stage) return;
    const layer = document.createElement('div');
    layer.className = 'pb-confetti-layer';
    const colors = ['#D96B4C', '#E5B95C', '#5C916F', '#E57A8E', '#4E7A9E'];
    for (let i = 0; i < 16; i++) {
      const dot = document.createElement('span');
      dot.className = 'pb-confetti-dot';
      dot.style.left = `${45 + Math.random() * 10}%`;
      dot.style.top = '50%';
      dot.style.background = colors[i % colors.length];
      dot.style.setProperty('--cx', `${Math.round((Math.random() - 0.5) * 160)}px`);
      dot.style.setProperty('--cy', `${Math.round(-50 - Math.random() * 90)}px`);
      layer.appendChild(dot);
    }
    this.stage.appendChild(layer);
    window.setTimeout(() => layer.remove(), 1300);
  }

  private triggerYarnReaction(notify = false): void {
    const yarn = this.catSlot?.querySelector('.pb-yarn-ball');
    if (yarn) {
      yarn.classList.remove('pb-rolling');
      void (yarn as HTMLElement).getBoundingClientRect();
      yarn.classList.add('pb-rolling');
    }
    playYarnPop(Boolean(this.currentState?.soundEnabled));
    this.showCheer(pickCompanionLine('hangout', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    if (notify) this.callbacks.onPlayYarn();
  }

  private playGesture(gesture: 'boop' | 'happy' | 'wake', ms = 750): void {
    if (!this.root) return;
    this.root.dataset.gesture = '';
    void this.root.offsetWidth;
    this.root.dataset.gesture = gesture;
    window.setTimeout(() => {
      if (this.root && this.root.dataset.gesture === gesture) {
        this.root.dataset.gesture = '';
      }
    }, ms);
  }

  private triggerFeedReaction(notify = false): void {
    if (!this.root) return;
    this.playGesture('happy', 1700);
    this.spawnConfetti();
    playSnackCrunch(Boolean(this.currentState?.soundEnabled));
    this.showCheer(pickCompanionLine('fed', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    if (notify) this.callbacks.onFeedCat();
  }

  private triggerBoopReaction(notify = false): void {
    if (!this.root) return;
    this.playGesture('boop', 520);
    playBoop(Boolean(this.currentState?.soundEnabled));
    this.showCheer(pickCompanionLine('booped', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    if (notify) this.callbacks.onBoopCat();
  }

  private triggerNapToggle(): void {
    if (!this.root) return;
    const isNapping = this.root.dataset.mood === 'napping';
    if (isNapping) {
      this.root.dataset.mood = this.currentState?.phase === 'break' ? 'break' : 'studying';
      this.lastActivityAt = Date.now();
      this.playGesture('wake', 700);
      this.showCheer(pickCompanionLine('wake', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    } else {
      this.root.dataset.mood = 'napping';
      this.showCheer(pickCompanionLine('nap', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    }
  }

  triggerExternalAction(action: 'pet' | 'yarn' | 'cheer' | 'feed' | 'boop' | 'nap' | 'wellness', text?: string): void {
    if (!this.root || this.root.classList.contains('pb-hidden')) return;
    if (action === 'pet') {
      this.triggerPetReaction(false);
    } else if (action === 'yarn') {
      this.triggerYarnReaction(false);
    } else if (action === 'feed') {
      this.triggerFeedReaction(false);
    } else if (action === 'boop') {
      this.triggerBoopReaction(false);
    } else if (action === 'nap') {
      this.triggerNapToggle();
    } else if (action === 'cheer') {
      this.playGesture('happy', 1700);
      this.spawnConfetti();
      this.showCheer(pickCompanionLine('cheers', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    } else if (action === 'wellness') {
      if (this.root.dataset.mood === 'warning' || this.root.dataset.mood === 'swatting' || this.root.dataset.mood === 'napping') return;
      this.showCheer(text || pickCompanionLine('wellness', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    }
  }

  private triggerPetReaction(notify = true): void {
    const now = Date.now();
    if (now - this.lastPetAt < 1800 || !this.root) return;
    this.lastPetAt = now;
    const prevMood = this.root.dataset.mood ?? 'studying';
    this.root.dataset.mood = 'petted';
    playPurr(Boolean(this.currentState?.soundEnabled));
    this.showCheer(pickCompanionLine('petted', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    if (notify) this.callbacks.onPetCat();
    window.setTimeout(() => {
      if (this.root && this.root.dataset.mood === 'petted') {
        this.root.dataset.mood = prevMood;
      }
    }, 1500);
  }

  applyUpdate(msg: OverlayPushMessage): void {
    this.ensureMounted();
    if (!this.root || !this.stage || !this.miniPill || !this.bubble) return;

    this.clearActionTimers();
    this.currentState = msg;

    this.root.style.right = `${msg.position.right}px`;
    this.root.style.bottom = `${msg.position.bottom}px`;
    this.root.dataset.daymood = getDayMood();

    // Toggle surgical Focus Lens CSS cleanly (0% CPU)
    setFocusLensActive(msg.phase === 'studying' && msg.focusLensEnabled);

    // Honor showWhenIdle so the cat stays visible when requested
    const shouldHide =
      !msg.showWhenIdle &&
      msg.phase === 'idle' &&
      msg.mood !== 'warning' &&
      msg.mood !== 'swatting' &&
      msg.mood !== 'staring' &&
      msg.mood !== 'celebrate';
    if (shouldHide) {
      this.root.classList.add('pb-hidden');
      this.stopClockLoop();
      this.stopBlinkLoop();
      return;
    }

    this.root.classList.remove('pb-hidden');
    this.root.dataset.phase = msg.phase;
    this.root.dataset.mood = msg.mood;
    this.root.dataset.breed = msg.breed;
    this.root.dataset.persona = msg.persona;
    this.ensureCatVariant(msg.breed, msg.persona, msg.accessory);
    this.quickFocusBtn?.classList.toggle('pb-hidden', msg.phase !== 'idle');
    if (this.miniLabel) {
      this.miniLabel.textContent = msg.catName.trim() || 'PurrBap';
    }

    if (!this.greetedOnce && msg.mood === 'studying') {
      this.greetedOnce = true;
      window.setTimeout(() => this.showCheer(getDayGreeting(msg.companionLang)), 600);
    }

    // Never hide minimized during active warning/swat/stare moments
    const showMinimized =
      msg.minimized && msg.mood !== 'warning' && msg.mood !== 'swatting' && msg.mood !== 'staring';

    if (showMinimized) {
      this.stage.style.display = 'none';
      this.bubble.classList.add('pb-hidden');
      this.miniPill.classList.remove('pb-hidden');
    } else {
      this.stage.style.display = 'flex';
      this.miniPill.classList.add('pb-hidden');
    }

    this.updateClockDisplay();
    this.startClockLoop();
    this.startBlinkLoop();

    if (msg.mood === 'warning' && msg.warning) {
      playWarningChirp(msg.soundEnabled);
      this.renderWarningBubble(msg.warning);
    } else if (msg.mood === 'swatting' && msg.warning) {
      this.bubble.classList.add('pb-hidden');
      this.launchFullScreenSwat(msg.breed);
      playSoftBap(msg.soundEnabled);
      const { hostname, reason, url, title } = msg.warning;
      this.swatTimer = window.setTimeout(() => {
        this.removeSwatLayer();
        this.callbacks.onSwatDone(hostname, reason, url, title);
      }, 720);
    } else if (msg.mood === 'staring') {
      this.renderStareBubble(msg.stareReason ?? 'Back to studying.');
      this.stareTimer = window.setTimeout(() => {
        this.callbacks.onStareDone();
      }, 2600);
    } else if (msg.mood === 'celebrate') {
      this.bubble.classList.add('pb-hidden');
      playCelebrateChime(msg.soundEnabled);
      this.spawnConfetti();
      this.showCheer(getCelebrateLine(msg.companionLang));
      this.stareTimer = window.setTimeout(() => {
        if (this.root) this.root.dataset.mood = 'break';
        this.showCheer(getBreakRitualLine(msg.companionLang));
      }, 3200);
    } else if (msg.mood === 'break') {
      this.bubble.classList.add('pb-hidden');
    } else if (msg.mood === 'excuse' && msg.excuse) {
      this.renderExcuseBubble(msg.excuse.hostname);
    } else {
      this.bubble.classList.add('pb-hidden');
    }
  }

  private ensureCatVariant(breed: CatBreed, persona: CatPersona, accessory: CatAccessory): void {
    if (!this.catSlot) return;
    const key = `${breed}:${persona}:${accessory}`;
    if (this.renderedKey === key) return;
    this.renderedKey = key;
    this.catSlot.innerHTML = buildCatSvg(breed, persona, { accessory });
    const yarn = this.catSlot.querySelector('.pb-yarn-ball');
    yarn?.addEventListener('click', (e) => {
      e.stopPropagation();
      yarn.classList.remove('pb-rolling');
      void (yarn as HTMLElement).getBoundingClientRect();
      yarn.classList.add('pb-rolling');
      playYarnPop(Boolean(this.currentState?.soundEnabled));
    });
  }

  private renderWarningBubble(warning: NonNullable<OverlayPushMessage['warning']>): void {
    if (!this.bubble) return;
    this.warningRemaining = warning.countdownSeconds;
    this.bubble.classList.remove('pb-hidden');
    const persona = CAT_PERSONAS[this.currentState?.persona ?? 'female'];
    const headerTitle = warning.isRabbitHole
      ? 'Rabbit hole detected'
      : `${persona.warnLead} (Strike ${warning.strike})`;

    const goalLine = this.currentState?.goal
      ? `Current goal: ${escapeHtml(this.currentState.goal)}`
      : 'Stay focused on your study session.';

    this.bubble.innerHTML = `
      <div class="pb-bubble-header">
        ${ICONS.shield}
        <span>${escapeHtml(headerTitle)}</span>
        <span class="pb-warn-count" style="margin-left:auto;color:#c95e41;">${this.warningRemaining}s</span>
      </div>
      <p class="pb-bubble-reason">${escapeHtml(warning.reason)}. ${goalLine}</p>
      <div class="pb-bubble-actions">
        <button class="pb-btn pb-btn-primary" data-action="park-break">Park for break</button>
        <button class="pb-btn" data-action="close-now">Close</button>
        ${warning.allowExcuse ? `<button class="pb-btn" data-action="show-excuse">${warning.excuseMinutes}m pass</button>` : ''}
      </div>
      <div class="pb-excuse-slot"></div>
    `;

    this.bubble.querySelector('[data-action="park-break"]')?.addEventListener('click', () => {
      this.clearActionTimers();
      playSoftBap(Boolean(this.currentState?.soundEnabled));
      this.callbacks.onParkTab(warning.url, warning.title, warning.hostname, warning.reason);
    });

    this.bubble.querySelector('[data-action="close-now"]')?.addEventListener('click', () => {
      this.triggerSwatVisual(warning.hostname, warning.reason, warning.url, warning.title);
    });

    this.bubble.querySelector('[data-action="show-excuse"]')?.addEventListener('click', () => {
      if (this.warningTimer !== null) {
        clearInterval(this.warningTimer);
        this.warningTimer = null;
      }
      const slot = this.bubble?.querySelector('.pb-excuse-slot');
      if (!slot) return;
      const goalPrompt = this.currentState?.goal
        ? `Type your goal: ${this.currentState.goal}`
        : 'Type "focus" to confirm';
      slot.innerHTML = `
        <form class="pb-excuse-form" style="flex-direction:column;gap:5px;">
          ${warning.requireGoalTyping ? `<input class="pb-excuse-input" data-field="goal" type="text" maxlength="80" placeholder="${escapeHtml(goalPrompt)}" required />` : ''}
          <div style="display:flex;gap:5px;">
            <input class="pb-excuse-input" data-field="reason" type="text" maxlength="80" placeholder="Real reason (e.g. group DM)" required />
            <button class="pb-btn pb-btn-primary" type="submit">Ask</button>
          </div>
          <div class="pb-excuse-feedback" style="font-size:11px;color:#b2483d;"></div>
        </form>
      `;
      const firstInput = slot.querySelector('input') as HTMLInputElement | null;
      firstInput?.focus();
      slot.querySelector('form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const reasonInput = slot.querySelector('[data-field="reason"]') as HTMLInputElement | null;
        const goalInput = slot.querySelector('[data-field="goal"]') as HTMLInputElement | null;
        const feedback = slot.querySelector('.pb-excuse-feedback') as HTMLDivElement | null;
        const reason = reasonInput?.value.trim() || '';
        const typedGoal = goalInput?.value.trim();
        if (feedback) feedback.textContent = 'Checking...';
        const res = await this.callbacks.onRequestExcuse(warning.hostname, reason, typedGoal);
        if (!res.approved && feedback) {
          feedback.textContent = res.reply || 'Not convinced. Try parking it for break.';
        }
      });
    });

    const countEl = this.bubble.querySelector('.pb-warn-count');
    this.warningTimer = window.setInterval(() => {
      this.warningRemaining -= 1;
      if (countEl) countEl.textContent = `${Math.max(0, this.warningRemaining)}s`;
      if (this.warningRemaining <= 0) {
        this.clearActionTimers();
        this.triggerSwatVisual(warning.hostname, warning.reason, warning.url, warning.title);
      }
    }, 1000);
  }

  private launchFullScreenSwat(breed: CatBreed): void {
    this.removeSwatLayer();
    if (!this.shadow || !this.stage) return;

    const b = CAT_BREEDS[breed] ?? CAT_BREEDS.calico;
    const pawFill = b.tuxedo ? b.secondaryFur : b.baseFur;
    const rect = this.stage.getBoundingClientRect();

    // Start from the cat's right shoulder inside the current viewport
    const startX = rect.width > 0 ? rect.left + rect.width * 0.58 : window.innerWidth - 90;
    const startY = rect.height > 0 ? rect.top + rect.height * 0.62 : window.innerHeight - 90;

    // Aim cleanly straight up to the top browser tab edge (y = 2)
    const endX = Math.max(80, Math.min(window.innerWidth - 60, startX - Math.min(180, window.innerWidth * 0.14)));
    const endY = 4;
    const ctrlX = (startX + endX) / 2 + 28;
    const ctrlY = (startY + endY) / 2;

    const svgNS = 'http://www.w3.org/2000/svg';
    const layer = document.createElementNS(svgNS, 'svg');
    layer.setAttribute('class', 'pb-swat-layer');
    layer.setAttribute('viewBox', `0 0 ${window.innerWidth} ${window.innerHeight}`);
    layer.style.setProperty('--pb-start-x', `${startX}px`);
    layer.style.setProperty('--pb-start-y', `${startY}px`);

    layer.innerHTML = `
      <g class="pb-swat-arm-group">
        <path d="M${startX} ${startY} Q${ctrlX} ${ctrlY} ${endX} ${endY + 14}" fill="none" stroke="${b.outline}" stroke-width="26" stroke-linecap="round"/>
        <path d="M${startX} ${startY} Q${ctrlX} ${ctrlY} ${endX} ${endY + 14}" fill="none" stroke="${pawFill}" stroke-width="19" stroke-linecap="round"/>
        <g transform="translate(${endX}, ${endY + 14}) rotate(-8)">
          <ellipse cx="0" cy="0" rx="20" ry="16" fill="${pawFill}" stroke="${b.outline}" stroke-width="2.6"/>
          <circle cx="0" cy="3" r="6" fill="${b.pawPad}"/>
          <circle cx="-9" cy="-6" r="3.4" fill="${b.pawPad}"/>
          <circle cx="0" cy="-9" r="3.4" fill="${b.pawPad}"/>
          <circle cx="9" cy="-6" r="3.4" fill="${b.pawPad}"/>
        </g>
      </g>
      <circle class="pb-swat-ripple" cx="${endX}" cy="${endY + 10}" r="22" fill="none" stroke="#FFFFFF" stroke-width="4" />
    `;

    this.shadow.appendChild(layer);
    this.swatLayer = layer;
  }

  private removeSwatLayer(): void {
    if (this.swatLayer) {
      this.swatLayer.remove();
      this.swatLayer = null;
    }
  }

  private triggerSwatVisual(hostname: string, reason: string, url: string, title: string): void {
    if (!this.root || !this.bubble) return;
    this.bubble.classList.add('pb-hidden');
    this.root.dataset.mood = 'swatting';
    this.launchFullScreenSwat(this.currentState?.breed ?? 'calico');
    playSoftBap(Boolean(this.currentState?.soundEnabled));
    this.swatTimer = window.setTimeout(() => {
      this.removeSwatLayer();
      this.callbacks.onWarningTimeout(hostname, reason, url, title);
    }, 680);
  }

  private renderStareBubble(reason: string): void {
    if (!this.bubble) return;
    const lang = this.currentState?.companionLang ?? 'en';
    const name = this.currentState?.catName ?? '';
    const line = pickCompanionLine('caught', lang, name);
    this.bubble.classList.remove('pb-hidden');
    this.bubble.innerHTML = `
      <div class="pb-bubble-header">${ICONS.shield}<span>${escapeHtml(line)}</span></div>
      <p class="pb-bubble-reason" style="margin-bottom:0;">${escapeHtml(reason)}.</p>
    `;
  }

  private renderExcuseBubble(hostname: string): void {
    if (!this.bubble) return;
    const persona = CAT_PERSONAS[this.currentState?.persona ?? 'female'];
    this.bubble.classList.remove('pb-hidden');
    this.bubble.innerHTML = `
      <div class="pb-bubble-header">${ICONS.clock}<span>Timed pass active</span></div>
      <p class="pb-bubble-reason" style="margin-bottom:0;">${escapeHtml(persona.excuseLead)} (${escapeHtml(hostname)})</p>
    `;
  }

  trackPointer(clientX: number, clientY: number): void {
    if (!this.root || this.root.classList.contains('pb-hidden') || !this.stage) return;

    this.lastActivityAt = Date.now();
    if (this.root.dataset.mood === 'napping') {
      this.root.dataset.mood = 'studying';
    }
    this.scheduleNapCheck();

    // Detect gentle petting (scrubbing horizontally back and forth over the cat's head)
    const rectNow = this.stage.getBoundingClientRect();
    const overHead =
      clientX >= rectNow.left + 20 &&
      clientX <= rectNow.right - 20 &&
      clientY >= rectNow.top + 8 &&
      clientY <= rectNow.top + rectNow.height * 0.6;
    if (overHead) {
      const dxPet = clientX - this.petLastX;
      if (Math.abs(dxPet) > 6) {
        const dir = dxPet > 0 ? 1 : -1;
        if (this.petDir !== 0 && dir !== this.petDir) {
          this.petFlips += 1;
          if (this.petFlips >= 3) {
            this.petFlips = 0;
            this.triggerPetReaction();
          }
        }
        this.petDir = dir;
        this.petLastX = clientX;
        if (this.petResetTimer !== null) clearTimeout(this.petResetTimer);
        this.petResetTimer = window.setTimeout(() => {
          this.petFlips = 0;
          this.petDir = 0;
        }, 1200);
      }
    }

    this.pendingPointer = { x: clientX, y: clientY };
    if (this.eyeRafId !== null) return;

    this.eyeRafId = window.requestAnimationFrame(() => {
      this.eyeRafId = null;
      if (!this.pendingPointer || !this.root || !this.catSlot) return;
      const svgEl = this.catSlot.querySelector('svg');
      const leftLens = this.catSlot.querySelector('.pb-lens-left');
      const rightLens = this.catSlot.querySelector('.pb-lens-right');
      if (!svgEl || !leftLens || !rightLens) return;

      const svgRect = svgEl.getBoundingClientRect();
      if (svgRect.width === 0 || svgRect.height === 0) return;
      const lRect = leftLens.getBoundingClientRect();
      const rRect = rightLens.getBoundingClientRect();

      const gaze = computeGaze(
        this.pendingPointer.x,
        this.pendingPointer.y,
        { x: lRect.left + lRect.width / 2, y: lRect.top + lRect.height / 2 },
        { x: rRect.left + rRect.width / 2, y: rRect.top + rRect.height / 2 },
        { x: svgRect.left + svgRect.width * (109 / 220), y: svgRect.top + svgRect.height * (76 / 200) },
        window.innerWidth,
        window.innerHeight
      );

      this.catSlot.querySelector('.pb-pupil-left')?.setAttribute('transform', `translate(${gaze.left.x.toFixed(2)} ${gaze.left.y.toFixed(2)})`);
      this.catSlot.querySelector('.pb-pupil-right')?.setAttribute('transform', `translate(${gaze.right.x.toFixed(2)} ${gaze.right.y.toFixed(2)})`);
      this.catSlot.querySelector('.pb-head-track')?.setAttribute(
        'transform',
        `translate(${gaze.head.x.toFixed(2)} ${gaze.head.y.toFixed(2)}) rotate(${gaze.headRotateDeg.toFixed(2)} 109 105)`
      );
      this.catSlot.querySelector('.pb-mini-mouse')?.setAttribute(
        'transform',
        `translate(${(36 + gaze.mouse.x).toFixed(2)} ${(162 + gaze.mouse.y).toFixed(2)})`
      );
    });
  }

  private scheduleNapCheck(): void {
    if (this.napTimer !== null) return;
    this.napTimer = window.setInterval(() => {
      if (document.hidden || !this.root) return;
      const idleMs = Date.now() - this.lastActivityAt;
      if (idleMs > 4 * 60 * 1000 && this.root.dataset.mood === 'studying') {
        this.root.dataset.mood = 'napping';
      }
    }, 15000);
  }

  private startBlinkLoop(): void {
    if (this.blinkTimer !== null || document.hidden) return;
    const scheduleNext = () => {
      const delay = 2800 + Math.random() * 2600;
      this.blinkTimer = window.setTimeout(() => {
        if (!document.hidden && this.root && !this.root.classList.contains('pb-hidden')) {
          const mood = this.root.dataset.mood as CatMood;
          if (mood === 'studying' || mood === 'typing') {
            this.root.dataset.blink = 'true';
            window.setTimeout(() => {
              if (this.root) this.root.dataset.blink = 'false';
            }, 135);
          }
        }
        scheduleNext();
      }, delay);
    };
    scheduleNext();
  }

  private stopBlinkLoop(): void {
    if (this.blinkTimer !== null) {
      clearTimeout(this.blinkTimer);
      this.blinkTimer = null;
    }
  }

  pulseTyping(keyLabel = 'tap'): void {
    if (!this.root || this.root.classList.contains('pb-hidden')) return;
    unlockAudio();
    this.lastActivityAt = Date.now();
    if (this.root.dataset.mood === 'napping') {
      this.root.dataset.mood = 'studying';
    }
    const mood = this.root.dataset.mood as CatMood;
    if (mood === 'swatting' || mood === 'warning' || mood === 'staring' || mood === 'minimized') return;

    this.root.dataset.typing = 'true';
    if (this.keyPop) {
      const jitterX = Math.round((Math.random() - 0.5) * 28);
      this.keyPop.textContent = keyLabel;
      this.keyPop.style.left = `calc(50% + ${jitterX}px)`;
      this.keyPop.classList.remove('pb-active');
      void this.keyPop.offsetWidth;
      this.keyPop.classList.add('pb-active');
    }

    const now = Date.now();
    if (now - this.lastKeySoundAt > 85 && this.currentState?.soundEnabled) {
      this.lastKeySoundAt = now;
      playKeyTap(true, this.currentState?.typingSound ?? 'thock');
    }

    if (this.typingTimeout !== null) clearTimeout(this.typingTimeout);
    this.typingTimeout = window.setTimeout(() => {
      if (this.root) this.root.dataset.typing = 'false';
    }, 300);
  }

  setPausedForHidden(hidden: boolean): void {
    if (!this.root) return;
    this.root.dataset.paused = hidden ? 'true' : 'false';
    if (hidden) {
      this.stopClockLoop();
      this.stopBlinkLoop();
    } else if (this.currentState && (this.currentState.phase !== 'idle' || this.currentState.showWhenIdle)) {
      this.updateClockDisplay();
      this.startClockLoop();
      this.startBlinkLoop();
    }
  }

  private updateClockDisplay(): void {
    if (!this.currentState) return;
    if (this.currentState.phase === 'idle') {
      const label = this.currentState.catName.trim() || 'PurrBap';
      if (this.timerPill) this.timerPill.textContent = label;
      return;
    }
    let remainingMs = 0;

    if (this.currentState.mood === 'excuse' && this.currentState.excuse) {
      remainingMs = this.currentState.excuse.expiresAt - Date.now();
    } else if (this.currentState.pausedRemainingMs !== null) {
      remainingMs = this.currentState.pausedRemainingMs;
    } else if (this.currentState.endsAt !== null) {
      remainingMs = this.currentState.endsAt - Date.now();
    }

    const text = formatClock(remainingMs);
    if (this.timerPill) this.timerPill.textContent = text;
    if (this.miniClock) this.miniClock.textContent = text;
  }

  private startClockLoop(): void {
    this.stopClockLoop();
    if (document.hidden) return;
    this.clockTimer = window.setInterval(() => this.updateClockDisplay(), 1000);
  }

  private stopClockLoop(): void {
    if (this.clockTimer !== null) {
      clearInterval(this.clockTimer);
      this.clockTimer = null;
    }
  }

  private clearActionTimers(): void {
    this.removeSwatLayer();
    if (this.warningTimer !== null) {
      clearInterval(this.warningTimer);
      this.warningTimer = null;
    }
    if (this.swatTimer !== null) {
      clearTimeout(this.swatTimer);
      this.swatTimer = null;
    }
    if (this.stareTimer !== null) {
      clearTimeout(this.stareTimer);
      this.stareTimer = null;
    }
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
