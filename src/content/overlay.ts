import { CAT_BREEDS, CAT_PERSONAS, buildCatSvg } from '../shared/cat-profiles';
import { getBreakRitualLine, getCelebrateLine, getDayGreeting, getDayMood, getFeelingLine, getGiftLine, pickCompanionLine, pickRandomGift } from '../shared/companion';
import { computeGaze } from '../shared/eye-geometry';
import { clampInt, escapeHtml, formatClock } from '../shared/format';
import { buildRoomDioramaSvg } from '../shared/room-themes';
import type { CatAccessory, CatBreed, CatExpression, CatMood, CatPersona, CatPosition, GiftKind, OverlayActionMessage, OverlayPushMessage, RoomProp, RoomTheme } from '../shared/types';
import { ICONS } from './cat-svg';
import catCss from './cat.css?inline';
import { buildBlanketSvg, buildDeskLampSvg, buildEveningMugSvg, buildGiftSvg, buildProceduralDefsSvg, buildToySvg } from './cozy-assets';
import { setFocusLensActive } from './focus-lens';
import { launchBubblePop, launchHighFive, launchPeekaboo, type PlayActivityCallbacks } from './play-activities';
import { playBoop, playCelebrateChime, playKeyTap, playMeow, playMeowPair, playPurr, playSnackCrunch, playSoftBap, playWarningChirp, playYarnPop, setSfxVolume, unlockAudio } from './sound';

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
  onBreathComplete: () => void;
  onSavePosition: (position: CatPosition) => void;
  onSetMinimized: (minimized: boolean) => void;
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
  private keyPop: HTMLDivElement | null = null;
  private breathRing: HTMLDivElement | null = null;
  private toyLayer: HTMLDivElement | null = null;
  private scrollWrap: HTMLDivElement | null = null;
  private partnerSlot: HTMLDivElement | null = null;
  private miniRoomEl: HTMLDivElement | null = null;
  private renderedRoomKey = '';
  private renderedPartnerKey = '';
  private roamTimer: number | null = null;
  private roamOffsetX = 0;
  private autoPlayDeck: string[] = [];
  private lastTypingAt = 0;
  private stageHovered = false;
  private breathTimer: number | null = null;
  private toyRafId: number | null = null;
  private scrollRafId: number | null = null;
  private scrollResetTimer: number | null = null;
  private lastScrollY = 0;
  private renderedKey = '';
  private cachedStageRect: DOMRect | null = null;
  private cachedSvgEl: SVGSVGElement | null = null;
  private cachedLeftLens: Element | null = null;
  private cachedRightLens: Element | null = null;
  private cachedPupilLeft: Element | null = null;
  private cachedPupilRight: Element | null = null;
  private cachedHeadTrack: Element | null = null;
  private cachedMiniMouse: Element | null = null;
  private fightBtn: HTMLButtonElement | null = null;
  private pendingTimers = new Set<number>();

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
  private keyPopToggle = false;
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

  isVisible(): boolean {
    return Boolean(this.root && !this.root.classList.contains('pb-hidden'));
  }

  private scheduleTimer(fn: () => void, ms: number): number {
    const id = window.setTimeout(() => {
      this.pendingTimers.delete(id);
      fn();
    }, ms);
    this.pendingTimers.add(id);
    return id;
  }

  private clearPendingTimers(): void {
    for (const id of this.pendingTimers) {
      clearTimeout(id);
    }
    this.pendingTimers.clear();
  }

  private isSoundOn(): boolean {
    return Boolean(this.currentState?.soundEnabled && !this.currentState?.quietMode);
  }

  private setExpression(expr: CatExpression, ms = 1800): void {
    if (!this.root) return;
    if (this.isBusyInterventionMood() && expr !== 'mischievous') return;
    this.root.dataset.expr = expr;
    if (expr === 'neutral' || ms <= 0) return;
    this.scheduleTimer(() => {
      if (this.root && this.root.dataset.expr === expr) {
        this.root.dataset.expr = 'neutral';
      }
    }, ms);
  }

  private getActivityCallbacks(): PlayActivityCallbacks {
    return {
      setExpression: (expr, ms) => this.setExpression(expr, ms),
      showLine: (kind) =>
        this.showCheer(pickCompanionLine(kind, this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? '')),
      spawnSparkles: () => this.spawnConfetti(),
      isSoundEnabled: () => this.isSoundOn(),
      scheduleTimer: (fn, ms) => this.scheduleTimer(fn, ms),
      hasPartner: () => Boolean(this.partnerSlot && !this.partnerSlot.classList.contains('pb-hidden'))
    };
  }

  private isBusyInterventionMood(): boolean {
    const mood = this.root?.dataset.mood;
    return mood === 'warning' || mood === 'swatting' || mood === 'staring';
  }

  private cacheSvgRefs(): void {
    if (!this.catSlot) return;
    this.cachedSvgEl = this.catSlot.querySelector('svg');
    this.cachedLeftLens = this.catSlot.querySelector('.pb-lens-left');
    this.cachedRightLens = this.catSlot.querySelector('.pb-lens-right');
    this.cachedPupilLeft = this.catSlot.querySelector('.pb-pupil-left');
    this.cachedPupilRight = this.catSlot.querySelector('.pb-pupil-right');
    this.cachedHeadTrack = this.catSlot.querySelector('.pb-head-track');
    this.cachedMiniMouse = this.catSlot.querySelector('.pb-mini-mouse');
  }

  private defaultRestMood(): CatMood {
    return this.currentState?.phase === 'break' ? 'break' : 'studying';
  }

  destroy(): void {
    this.clearActionTimers();
    this.stopClockLoop();
    this.stopBlinkLoop();
    this.stopRoamLoop();
    this.stopNapLoop();
    if (this.host?.isConnected) this.host.remove();
    this.host = null;
    this.root = null;
    this.stage = null;
  }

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
    const particles = Array.from({ length: 10 }, (_, i) => {
      const left = 6 + (i * 9.5) % 88;
      const delay = ((i * 0.43) % 2.8).toFixed(2);
      const top = 12 + ((i * 19) % 72);
      return `<span class="pb-particle" style="left:${left}%;top:${top}%;animation-delay:${delay}s;"></span>`;
    }).join('');
    stage.innerHTML = `
      ${buildProceduralDefsSvg()}
      <div class="pb-atmo-layer" aria-hidden="true">
        <div class="pb-hearth-glow"></div>
        ${particles}
      </div>
      <div class="pb-desk-lamp" aria-hidden="true">${buildDeskLampSvg()}</div>
      <div class="pb-controls">
        <button class="pb-icon-btn" data-action="pet" data-tip="Pet" aria-label="Pet companion">${ICONS.heart}</button>
        <button class="pb-icon-btn" data-action="feed" data-tip="Feed" aria-label="Feed snack">${ICONS.snack}</button>
        <button class="pb-icon-btn" data-action="yarn" data-tip="Play" aria-label="Play toy">${ICONS.yarn}</button>
        <button class="pb-icon-btn" data-action="breathe" data-tip="Breathe" aria-label="30s calm breath">${ICONS.breathe}</button>
        <button class="pb-icon-btn" data-action="fight" data-tip="Playfight" aria-label="Cute play fight">${ICONS.playfight}</button>
        <button class="pb-icon-btn" data-action="nap" data-tip="Nap" aria-label="Toggle nap">${ICONS.moon}</button>
        <button class="pb-icon-btn" data-action="minimize" data-tip="Minimize" aria-label="Minimize PurrBap">${ICONS.minimize}</button>
      </div>
      <div class="pb-mini-room pb-hidden" aria-hidden="true"></div>
      <div class="pb-stage-platform" aria-hidden="true"></div>
      <div class="pb-breath-ring pb-hidden" aria-live="polite">Inhale</div>
      <div class="pb-toy-layer" aria-hidden="true"></div>
      <div class="pb-scroll-wrap">
        <div class="pb-key-pop" aria-hidden="true"></div>
        <div class="pb-partner-slot pb-hidden" role="button" tabindex="0" title="Click to headbump partner cat" aria-label="Partner companion cat"></div>
        <svg class="pb-fight-fx" viewBox="0 0 110 92" aria-hidden="true">
          <circle cx="44" cy="48" r="19" fill="#FFF9EE" stroke="#5A4535" stroke-width="1.5"/>
          <circle cx="62" cy="42" r="22" fill="#FFFDF8" stroke="#5A4535" stroke-width="1.5"/>
          <circle cx="72" cy="58" r="16" fill="#F9EBD6" stroke="#5A4535" stroke-width="1.4"/>
          <circle cx="50" cy="60" r="16" fill="#FFF9EE"/>
          <path d="M 22 30 Q 34 12 52 16" fill="none" stroke="#E88D72" stroke-width="3" stroke-linecap="round"/>
          <path d="M 88 26 Q 94 46 78 62" fill="none" stroke="#F2B85E" stroke-width="3" stroke-linecap="round"/>
          <polygon points="18,16 21,23 28,24 21,27 18,34 15,27 8,24 15,23" fill="#F2B85E"/>
          <polygon points="88,12 90,18 96,19 90,21 88,27 86,21 80,19 86,18" fill="#E88D72"/>
          <path class="pb-fur-1" d="M 38 42 Q 30 34 26 40" fill="none" stroke="#C88D55" stroke-width="3" stroke-linecap="round"/>
          <path class="pb-fur-2" d="M 70 40 Q 78 32 82 38" fill="none" stroke="#3B2F28" stroke-width="3" stroke-linecap="round"/>
          <path class="pb-fur-3" d="M 55 32 Q 52 22 58 18" fill="none" stroke="#E7D6BE" stroke-width="3" stroke-linecap="round"/>
        </svg>
        <div class="pb-cat-slot">${buildCatSvg('calico', 'female')}</div>
        <div class="pb-blanket-wrap" aria-hidden="true">${buildBlanketSvg()}</div>
        <div class="pb-evening-mug" aria-hidden="true">${buildEveningMugSvg()}</div>
      </div>
      <div class="pb-timer-pill"><span class="pb-pill-clock-icon">${ICONS.clock}</span><span class="pb-clock-text">PurrBap</span></div>
    `;
    this.renderedKey = 'calico:female:none';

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
    this.keyPop = stage.querySelector('.pb-key-pop');
    this.breathRing = stage.querySelector('.pb-breath-ring');
    this.toyLayer = stage.querySelector('.pb-toy-layer');
    this.scrollWrap = stage.querySelector('.pb-scroll-wrap');
    this.partnerSlot = stage.querySelector('.pb-partner-slot');
    this.miniRoomEl = stage.querySelector('.pb-mini-room');
    this.fightBtn = stage.querySelector('[data-action="fight"]');
    this.cacheSvgRefs();

    stage.addEventListener('pointerenter', () => {
      this.stageHovered = true;
      this.cachedStageRect = stage.getBoundingClientRect();
    });
    stage.addEventListener('pointerleave', () => {
      this.stageHovered = false;
    });

    this.partnerSlot?.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      this.triggerPlayFight();
    });

    const handlePartnerBump = () => {
      this.triggerPartnerNuzzle();
      playMeowPair(this.isSoundOn());
      this.showCheer(pickCompanionLine('petted', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    };
    this.partnerSlot?.addEventListener('click', (e) => {
      e.stopPropagation();
      handlePartnerBump();
    });
    this.partnerSlot?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        handlePartnerBump();
      }
    });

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
      const toy = this.currentState?.activeToy ?? 'yarn';
      if (toy === 'butterfly' || toy === 'feather') {
        this.launchMicroToy(toy);
        this.showCheer(pickCompanionLine('hangout', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
        this.callbacks.onPlayYarn();
      } else {
        this.triggerYarnReaction(true);
      }
    });

    stage.querySelector('[data-action="breathe"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.startBreathingSession(true);
    });

    stage.querySelector('[data-action="fight"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerPlayFight();
    });

    stage.querySelector('[data-action="nap"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerNapToggle();
    });

    this.catSlot?.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      this.triggerBoopReaction(true);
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
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      const leftMargin = this.currentState?.partnerCatEnabled !== false ? 310 : 210;
      const right = Math.max(24, Math.min(window.innerWidth - leftMargin, startRight + dx));
      const bottom = Math.max(12, Math.min(window.innerHeight - 210, startBottom + dy));
      this.root.style.right = `${Math.round(right)}px`;
      this.root.style.bottom = `${Math.round(bottom)}px`;
    });

    handle.addEventListener('pointerup', () => {
      if (!dragging || !this.root) return;
      dragging = false;
      this.cachedStageRect = handle.getBoundingClientRect();
      if (!moved) {
        const cheers: CatExpression[] = ['excited', 'proud', 'curious'];
        this.setExpression(cheers[Math.floor(Math.random() * cheers.length)], 1600);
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
    this.scheduleTimer(() => {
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
    this.scheduleTimer(() => layer.remove(), 1300);
  }

  private triggerYarnReaction(notify = false): void {
    if (this.isBusyInterventionMood()) return;
    if (this.root) {
      this.root.dataset.toyPlay = 'yarn';
      this.scheduleTimer(() => {
        if (this.root && this.root.dataset.toyPlay === 'yarn') {
          this.root.dataset.toyPlay = '';
        }
      }, 1100);
    }
    const yarn = this.catSlot?.querySelector('.pb-yarn-ball');
    if (yarn) {
      yarn.classList.remove('pb-rolling');
      void (yarn as HTMLElement).getBoundingClientRect();
      yarn.classList.add('pb-rolling');
    }
    playYarnPop(this.isSoundOn());
    this.showCheer(pickCompanionLine('hangout', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    if (notify) this.callbacks.onPlayYarn();
  }

  private pickPartnerVariant(breed: CatBreed): { breed: CatBreed; persona: CatPersona } {
    if (breed === 'calico') return { breed: 'tuxedo', persona: 'male' };
    if (breed === 'deshi') return { breed: 'calico', persona: 'female' };
    if (breed === 'persian') return { breed: 'orange', persona: 'male' };
    if (breed === 'tuxedo') return { breed: 'persian', persona: 'female' };
    return { breed: 'calico', persona: 'female' };
  }

  private ensureMiniRoom(enabled: boolean, theme: RoomTheme, props: RoomProp[]): void {
    if (this.root) {
      this.root.dataset.roomOn = enabled ? 'true' : 'false';
    }
    if (!this.miniRoomEl) return;
    this.miniRoomEl.classList.toggle('pb-hidden', !enabled);
    if (!enabled) return;
    const key = `${theme}:${[...props].sort().join(',')}`;
    if (this.renderedRoomKey === key) return;
    this.renderedRoomKey = key;
    this.miniRoomEl.innerHTML = buildRoomDioramaSvg(theme, props);
  }

  private ensurePartnerCat(breed: CatBreed, enabled: boolean): void {
    if (this.root) {
      this.root.dataset.partnerOn = enabled ? 'true' : 'false';
      if (!enabled) this.root.dataset.partner = '';
    }
    if (this.fightBtn) {
      this.fightBtn.classList.toggle('pb-hidden', !enabled);
    }
    if (!this.partnerSlot) return;
    this.partnerSlot.classList.toggle('pb-hidden', !enabled);
    if (!enabled) {
      this.partnerSlot.innerHTML = '';
      this.renderedPartnerKey = '';
      return;
    }
    const pair = this.pickPartnerVariant(breed);
    const key = `${pair.breed}:${pair.persona}`;
    if (this.renderedPartnerKey === key) return;
    this.renderedPartnerKey = key;
    this.partnerSlot.innerHTML = buildCatSvg(pair.breed, pair.persona, {
      width: 112,
      height: 102,
      interactive: false
    });
  }

  private triggerPartnerNuzzle(): void {
    if (!this.root || !this.partnerSlot || this.partnerSlot.classList.contains('pb-hidden')) return;
    if (this.root.dataset.partner === 'fight') return;
    this.root.dataset.partner = '';
    void this.root.offsetWidth;
    this.root.dataset.partner = 'nuzzle';
    this.scheduleTimer(() => {
      if (this.root && this.root.dataset.partner === 'nuzzle') {
        this.root.dataset.partner = '';
      }
    }, 1100);
  }

  private triggerPlayFight(): void {
    if (!this.root || !this.partnerSlot || this.partnerSlot.classList.contains('pb-hidden')) return;
    if (this.isBusyInterventionMood()) return;
    if (this.root.dataset.partner === 'fight') return;
    if (this.root.dataset.mood === 'napping') {
      this.root.dataset.mood = this.defaultRestMood();
    }
    this.root.dataset.partner = '';
    void this.root.offsetWidth;
    this.root.dataset.partner = 'fight';
    const soundOn = this.isSoundOn();
    // Beat 1: crouch anticipation growl -> Beat 2: clash bap + angry meow -> Beat 3: flurry -> Beat 5: peace hug
    playMeow(soundOn, 'angry', 0.88);
    this.scheduleTimer(() => playSoftBap(soundOn), 360);
    this.scheduleTimer(() => playMeow(soundOn, 'angry', 1.22), 480);
    this.scheduleTimer(() => playSoftBap(soundOn), 740);
    this.scheduleTimer(() => playSoftBap(soundOn), 980);
    this.scheduleTimer(() => playMeow(soundOn, 'angry', 0.98), 1120);
    this.scheduleTimer(() => playMeow(soundOn, 'cute', 1.06), 1920);
    this.showCheer(pickCompanionLine('playfight', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    this.scheduleTimer(() => {
      if (this.root && this.root.dataset.partner === 'fight') {
        this.root.dataset.partner = '';
        this.triggerPartnerNuzzle();
      }
    }, 2150);
  }

  private stopRoamLoop(): void {
    if (this.roamTimer !== null) {
      clearInterval(this.roamTimer);
      this.roamTimer = null;
    }
  }

  private stopNapLoop(): void {
    if (this.napTimer !== null) {
      clearInterval(this.napTimer);
      this.napTimer = null;
    }
  }

  private nextAutoActivity(partnerVisible: boolean, roamingEnabled: boolean): string {
    if (this.autoPlayDeck.length === 0) {
      const base = ['toy', 'highfive', 'peekaboo', 'bubbles'];
      if (partnerVisible) base.push('playfight', 'nuzzle');
      if (roamingEnabled) base.push('stroll');
      // Fisher-Yates shuffle so every single game plays regularly without repeats
      for (let i = base.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [base[i], base[j]] = [base[j], base[i]];
      }
      this.autoPlayDeck = base;
    }
    return this.autoPlayDeck.pop() ?? 'toy';
  }

  private startRoamLoop(): void {
    if (this.roamTimer !== null || document.hidden) return;
    this.roamTimer = window.setInterval(() => {
      if (typeof chrome !== 'undefined' && !chrome.runtime?.id) {
        this.destroy();
        return;
      }
      if (!this.root || !this.currentState) return;
      if (document.hidden || this.stageHovered || this.root.classList.contains('pb-hidden')) return;
      const mood = this.root.dataset.mood ?? 'studying';
      if (mood === 'napping' || mood === 'warning' || mood === 'swatting' || mood === 'staring' || mood === 'minimized') return;
      if (mood === 'typing' || this.root.dataset.typing === 'true' || Date.now() - this.lastTypingAt < 8000) return;
      if (this.breathRing && !this.breathRing.classList.contains('pb-hidden')) return;
      if (this.root.dataset.partner === 'fight' || this.root.dataset.activity || this.root.dataset.peekaboo || this.toyRafId !== null) return;

      const partnerVisible = Boolean(this.partnerSlot && !this.partnerSlot.classList.contains('pb-hidden'));
      const act = this.nextAutoActivity(partnerVisible, Boolean(this.currentState.roamingEnabled));

      if (act === 'toy') {
        const toy = this.currentState.activeToy ?? 'yarn';
        if (toy === 'butterfly' || toy === 'feather') {
          this.launchMicroToy(toy);
        } else {
          this.triggerYarnReaction(false);
        }
        return;
      }
      if (act === 'highfive' && this.toyLayer) {
        launchHighFive(this.root, this.toyLayer, this.getActivityCallbacks());
        return;
      }
      if (act === 'peekaboo' && this.toyLayer) {
        launchPeekaboo(this.root, this.toyLayer, this.getActivityCallbacks());
        return;
      }
      if (act === 'bubbles' && this.toyLayer) {
        launchBubblePop(this.root, this.toyLayer, this.getActivityCallbacks());
        return;
      }
      if (act === 'playfight' && partnerVisible) {
        this.triggerPlayFight();
        return;
      }
      if (act === 'nuzzle' && partnerVisible) {
        this.triggerPartnerNuzzle();
        return;
      }

      if (!this.currentState.roamingEnabled) {
        if (this.roamOffsetX !== 0) {
          this.roamOffsetX = 0;
          this.root.style.setProperty('--pb-roam-x', '0px');
        }
        return;
      }

      // Gentle short stroll left/right, always returning safely inside the corner
      const target = Math.abs(this.roamOffsetX) > 22
        ? 0
        : Math.round(-16 - Math.random() * 44);
      const dir = target < this.roamOffsetX ? 'left' : 'right';
      this.roamOffsetX = target;
      this.root.dataset.walking = dir;
      this.root.style.setProperty('--pb-roam-x', `${target}px`);
      this.scheduleTimer(() => {
        if (this.root) this.root.dataset.walking = '';
      }, 2100);
    }, 12000);
  }

  private playGesture(gesture: 'boop' | 'happy' | 'wake', ms = 750): void {
    if (!this.root) return;
    this.root.dataset.gesture = '';
    void this.root.offsetWidth;
    this.root.dataset.gesture = gesture;
    if (gesture === 'happy' || gesture === 'boop') {
      this.triggerPartnerNuzzle();
    }
    this.scheduleTimer(() => {
      if (this.root && this.root.dataset.gesture === gesture) {
        this.root.dataset.gesture = '';
      }
    }, ms);
  }

  private triggerFeedReaction(notify = false): void {
    if (!this.root || this.isBusyInterventionMood()) return;
    this.setExpression('excited', 1700);
    this.playGesture('happy', 1700);
    this.spawnConfetti();
    playSnackCrunch(this.isSoundOn());
    this.showCheer(pickCompanionLine('fed', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    if (notify) this.callbacks.onFeedCat();
  }

  private triggerBoopReaction(notify = false): void {
    if (!this.root || this.isBusyInterventionMood()) return;
    this.setExpression('surprised', 700);
    this.playGesture('boop', 520);
    playBoop(this.isSoundOn());
    this.showCheer(pickCompanionLine('booped', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    if (notify) this.callbacks.onBoopCat();
  }

  private triggerNapToggle(): void {
    if (!this.root || this.isBusyInterventionMood()) return;
    const isNapping = this.root.dataset.mood === 'napping';
    if (isNapping) {
      this.root.dataset.mood = this.defaultRestMood();
      this.lastActivityAt = Date.now();
      this.playGesture('wake', 700);
      playMeow(this.isSoundOn(), 'cute', 1.04);
      this.showCheer(pickCompanionLine('wake', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    } else {
      this.root.dataset.mood = 'napping';
      this.showCheer(pickCompanionLine('nap', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    }
  }

  private startBreathingSession(notify = true): void {
    if (!this.breathRing || !this.root) return;
    if (this.breathTimer !== null) {
      clearTimeout(this.breathTimer);
      this.breathTimer = null;
    }
    const steps: { key: 'inhale' | 'hold' | 'exhale'; label: string; ms: number }[] = [
      { key: 'inhale', label: 'Inhale', ms: 4000 },
      { key: 'hold', label: 'Hold', ms: 3000 },
      { key: 'exhale', label: 'Exhale', ms: 4000 },
      { key: 'inhale', label: 'Inhale', ms: 4000 },
      { key: 'hold', label: 'Hold', ms: 3000 },
      { key: 'exhale', label: 'Exhale', ms: 4000 }
    ];
    let idx = 0;
    this.breathRing.classList.remove('pb-hidden');
    const prevMood = this.root.dataset.mood ?? 'studying';
    this.root.dataset.mood = 'petted';

    const runStep = () => {
      if (!this.breathRing || !this.root) return;
      if (idx >= steps.length) {
        this.breathRing.classList.add('pb-hidden');
        this.breathRing.dataset.step = '';
        if (this.root.dataset.mood === 'petted') this.root.dataset.mood = prevMood;
        this.showCheer(pickCompanionLine('hangout', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
        if (notify) this.callbacks.onBreathComplete();
        return;
      }
      const s = steps[idx++];
      this.breathRing.textContent = s.label;
      this.breathRing.dataset.step = s.key;
      this.breathTimer = window.setTimeout(runStep, s.ms);
    };
    runStep();
  }

  private launchMicroToy(kind: 'butterfly' | 'feather'): void {
    if (!this.toyLayer || !this.stage) return;
    if (this.toyRafId !== null) {
      cancelAnimationFrame(this.toyRafId);
      this.toyRafId = null;
    }

    const count = kind === 'butterfly' ? 5 : 6;
    const specs = Array.from({ length: count }, (_, i) => ({
      phase: (i * Math.PI * 2) / count + (i * 0.37),
      freqX: kind === 'butterfly' ? 2.4 + (i % 3) * 0.7 : 3.2 + (i % 3) * 0.65,
      freqY: kind === 'butterfly' ? 1.8 + (i % 2) * 0.9 : 1,
      ampX: kind === 'butterfly' ? 68 + (i % 3) * 26 : 38 + (i % 3) * 18,
      ampY: kind === 'butterfly' ? 28 + (i % 3) * 14 : 118 + (i % 2) * 28,
      baseX: 30 + (i * 38) % 165,
      baseY: kind === 'butterfly' ? 18 + (i % 3) * 26 : -26 - (i % 3) * 18,
      scale: 0.68 + ((i * 23) % 45) / 100,
      delay: i * 0.06,
      hue: i === 0 ? 0 : (i * 28 - 40)
    }));

    this.toyLayer.innerHTML = specs
      .map(
        (s) =>
          `<div class="pb-toy-actor" style="filter:hue-rotate(${s.hue}deg);">${buildToySvg(kind)}</div>`
      )
      .join('');
    const actors = Array.from(this.toyLayer.querySelectorAll('.pb-toy-actor')) as HTMLElement[];
    if (actors.length === 0) return;

    const start = performance.now();
    const duration = kind === 'butterfly' ? 4800 : 4200;
    const stageRect = this.stage.getBoundingClientRect();
    let mainLeapDone = false;
    let partnerLeapDone = false;
    const willBonk =
      this.partnerSlot !== null &&
      !this.partnerSlot.classList.contains('pb-hidden') &&
      Math.random() < 0.55;
    const triggerCatchLeap = (who: 'catch' | 'catch-partner' | 'bonk') => {
      if (!this.root || this.root.dataset.partner === 'fight') return;
      this.root.dataset.gesture = who;
      if (who === 'bonk') {
        const soundOn = this.isSoundOn();
        this.scheduleTimer(() => {
          playSoftBap(soundOn);
          playBoop(soundOn);
        }, 420);
        this.showCheer(pickCompanionLine('bonk', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
      } else {
        playBoop(this.isSoundOn());
      }
      this.scheduleTimer(() => {
        if (this.root && this.root.dataset.gesture === who) {
          this.root.dataset.gesture = '';
          if (who === 'bonk') this.triggerPartnerNuzzle();
        }
      }, who === 'bonk' ? 1220 : 760);
    };

    const frame = (now: number) => {
      const globalT = Math.min(1, (now - start) / duration);
      if (!mainLeapDone && globalT > 0.28) {
        mainLeapDone = true;
        if (willBonk) {
          partnerLeapDone = true;
          triggerCatchLeap('bonk');
        } else {
          triggerCatchLeap('catch');
        }
      }
      if (!partnerLeapDone && globalT > 0.56) {
        partnerLeapDone = true;
        if (this.partnerSlot && !this.partnerSlot.classList.contains('pb-hidden') && Math.random() < 0.65) {
          triggerCatchLeap('catch-partner');
        }
      }
      let leadX = 0;
      let leadY = 0;
      actors.forEach((actor, i) => {
        const s = specs[i];
        const t = Math.max(0, Math.min(1, (globalT - s.delay) / (1 - s.delay)));
        const x = kind === 'butterfly'
          ? s.baseX + Math.sin(t * Math.PI * s.freqX + s.phase) * s.ampX
          : s.baseX + Math.sin(t * Math.PI * s.freqX + s.phase) * (s.ampX * (1 - t * 0.4));
        const y = kind === 'butterfly'
          ? s.baseY + Math.sin(t * Math.PI * s.freqY + s.phase) * s.ampY
          : s.baseY + t * s.ampY;
        const rot = Math.cos(t * Math.PI * s.freqX + s.phase) * (kind === 'butterfly' ? 16 : 26);
        const alpha = t <= 0 ? 0 : t > 0.84 ? (1 - t) / 0.16 : 1;
        actor.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${s.scale.toFixed(2)}) rotate(${rot.toFixed(1)}deg)`;
        actor.style.opacity = alpha.toFixed(2);
        if (i === 0) {
          leadX = x;
          leadY = y;
        }
      });

      // Cat eyes chase the lead butterfly/feather using exact elliptical eye geometry
      this.trackPointer(stageRect.left - 80 + leadX + 16, stageRect.top - 70 + leadY + 14);
      if (globalT < 1) {
        this.toyRafId = requestAnimationFrame(frame);
      } else if (this.toyLayer) {
        this.toyLayer.innerHTML = '';
        this.toyRafId = null;
      }
    };
    this.toyRafId = requestAnimationFrame(frame);
    playYarnPop(this.isSoundOn());
  }

  private showGiftCard(kind: GiftKind, text?: string): void {
    if (!this.root) return;
    this.root.querySelector('.pb-gift-card')?.remove();
    const card = document.createElement('div');
    card.className = 'pb-gift-card';
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.innerHTML = buildGiftSvg(kind);
    const label = document.createElement('span');
    label.textContent = text || getGiftLine(kind, this.currentState?.companionLang ?? 'en');
    card.appendChild(label);
    card.addEventListener('click', () => card.remove());
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        card.remove();
      }
    });
    this.root.insertBefore(card, this.root.firstChild);
    this.playGesture('happy', 1500);
    this.scheduleTimer(() => card.remove(), 6500);
  }

  handleScroll(): void {
    if (!this.scrollWrap || document.hidden || this.scrollRafId !== null) return;
    this.scrollRafId = requestAnimationFrame(() => {
      this.scrollRafId = null;
      if (!this.scrollWrap) return;
      const y = window.scrollY;
      const delta = Math.max(-24, Math.min(24, y - this.lastScrollY));
      this.lastScrollY = y;
      const bob = Math.sin(y * 0.012) * 3;
      const tilt = delta * 0.12;
      this.scrollWrap.style.transform = `translate3d(0, ${bob.toFixed(1)}px, 0) rotate(${tilt.toFixed(1)}deg)`;
      if (this.scrollResetTimer !== null) clearTimeout(this.scrollResetTimer);
      this.scrollResetTimer = window.setTimeout(() => {
        this.scrollResetTimer = null;
        if (this.scrollWrap) this.scrollWrap.style.transform = `translate3d(0, ${bob.toFixed(1)}px, 0) rotate(0deg)`;
      }, 180);
    });
  }

  triggerExternalAction(action: OverlayActionMessage['action'], text?: string, giftKind?: GiftKind): void {
    if (!this.root || this.root.classList.contains('pb-hidden')) return;
    if (action === 'pet') {
      this.triggerPetReaction(false);
    } else if (action === 'yarn') {
      this.triggerYarnReaction(false);
    } else if (action === 'butterfly') {
      if (this.currentState) this.currentState.activeToy = 'butterfly';
      this.launchMicroToy('butterfly');
    } else if (action === 'feather') {
      if (this.currentState) this.currentState.activeToy = 'feather';
      this.launchMicroToy('feather');
    } else if (action === 'highfive' && this.toyLayer && this.root) {
      launchHighFive(this.root, this.toyLayer, this.getActivityCallbacks());
    } else if (action === 'peekaboo' && this.toyLayer && this.root) {
      launchPeekaboo(this.root, this.toyLayer, this.getActivityCallbacks());
    } else if (action === 'bubbles' && this.toyLayer && this.root) {
      launchBubblePop(this.root, this.toyLayer, this.getActivityCallbacks());
    } else if (action === 'playfight') {
      this.triggerPlayFight();
    } else if (action === 'breathe') {
      this.setExpression('comforting', 22000);
      this.startBreathingSession(true);
    } else if (action === 'gift') {
      this.setExpression('proud', 2600);
      this.showGiftCard(giftKind ?? pickRandomGift(), text);
    } else if (action === 'feed') {
      this.triggerFeedReaction(false);
    } else if (action === 'boop') {
      this.triggerBoopReaction(false);
    } else if (action === 'nap') {
      this.triggerNapToggle();
    } else if (action === 'mood-good') {
      this.root.dataset.comfort = 'false';
      this.setExpression('excited', 1800);
      this.playGesture('happy', 1700);
      this.spawnConfetti();
      this.showCheer(getFeelingLine('good', this.currentState?.companionLang ?? 'en'));
    } else if (action === 'mood-tired') {
      this.root.dataset.comfort = 'true';
      this.setExpression('comforting', 3200);
      this.showCheer(getFeelingLine('tired', this.currentState?.companionLang ?? 'en'));
    } else if (action === 'mood-low') {
      this.root.dataset.comfort = 'true';
      this.setExpression('comforting', 3200);
      this.showCheer(getFeelingLine('low', this.currentState?.companionLang ?? 'en'));
    } else if (action === 'mood-stressed') {
      this.root.dataset.comfort = 'true';
      this.setExpression('comforting', 22000);
      this.showCheer(getFeelingLine('stressed', this.currentState?.companionLang ?? 'en'));
      this.startBreathingSession(true);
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
    if (now - this.lastPetAt < 1800 || !this.root || this.isBusyInterventionMood()) return;
    this.lastPetAt = now;
    const prevMood = this.root.dataset.mood ?? this.defaultRestMood();
    this.root.dataset.mood = 'petted';
    this.triggerPartnerNuzzle();
    playPurr(this.isSoundOn());
    this.scheduleTimer(() => playMeowPair(this.isSoundOn()), 180);
    this.showCheer(pickCompanionLine('petted', this.currentState?.companionLang ?? 'en', this.currentState?.catName ?? ''));
    if (notify) this.callbacks.onPetCat();
    this.scheduleTimer(() => {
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
    setSfxVolume(msg.sfxVolume ?? 0.85);

    this.root.style.right = `${msg.position.right}px`;
    this.root.style.bottom = `${msg.position.bottom}px`;
    this.root.dataset.daymood = getDayMood();
    this.root.dataset.atmo = msg.soundscape ?? 'off';

    // Toggle surgical Focus Lens CSS cleanly (0% CPU)
    setFocusLensActive(!msg.companionPaused && msg.phase === 'studying' && msg.focusLensEnabled);

    // Honor one-click Pause / Snooze and showWhenIdle cleanly
    const shouldHide =
      Boolean(msg.companionPaused) ||
      (!msg.showWhenIdle &&
        msg.phase === 'idle' &&
        msg.mood !== 'warning' &&
        msg.mood !== 'swatting' &&
        msg.mood !== 'staring' &&
        msg.mood !== 'celebrate');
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
    this.ensurePartnerCat(msg.breed, msg.partnerCatEnabled !== false);
    this.ensureMiniRoom(
      msg.showRoomOnPages !== false,
      msg.roomTheme ?? 'study',
      msg.roomProps ?? ['window', 'plant', 'lamp', 'rug']
    );
    this.startRoamLoop();
    if (!msg.roamingEnabled) {
      this.roamOffsetX = 0;
      this.root.style.setProperty('--pb-roam-x', '0px');
    }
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

    if (this.currentState?.mood === 'warning' && msg.warning) {
      if (msg.interventionStyle === 'gentle') {
        this.setExpression('comforting', 4500);
      } else {
        playWarningChirp(this.isSoundOn());
      }
      this.renderWarningBubble(msg.warning);
    } else if (msg.mood === 'swatting' && msg.warning) {
      if (msg.interventionStyle === 'gentle') {
        this.setExpression('comforting', 3000);
        this.renderWarningBubble({ ...msg.warning, countdownSeconds: Math.max(4, msg.warning.countdownSeconds) });
      } else {
        this.bubble.classList.add('pb-hidden');
        this.launchFullScreenSwat(msg.breed);
        playSoftBap(this.isSoundOn());
        const { hostname, reason, url, title } = msg.warning;
        this.swatTimer = window.setTimeout(() => {
          this.removeSwatLayer();
          this.callbacks.onSwatDone(hostname, reason, url, title);
        }, 720);
      }
    } else if (msg.mood === 'staring') {
      this.renderStareBubble(msg.stareReason ?? 'Back to studying.');
      this.stareTimer = window.setTimeout(() => {
        this.callbacks.onStareDone();
      }, 2600);
    } else if (msg.mood === 'celebrate') {
      this.bubble.classList.add('pb-hidden');
      playCelebrateChime(this.isSoundOn());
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
    this.cacheSvgRefs();
    const yarn = this.catSlot.querySelector('.pb-yarn-ball');
    yarn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.triggerYarnReaction(true);
    });
  }

  private renderWarningBubble(warning: NonNullable<OverlayPushMessage['warning']>): void {
    if (!this.bubble) return;
    const isGentle = this.currentState?.interventionStyle === 'gentle';
    this.bubble.dataset.style = isGentle ? 'gentle' : 'swat';
    this.warningRemaining = warning.countdownSeconds;
    this.bubble.classList.remove('pb-hidden');
    const persona = CAT_PERSONAS[this.currentState?.persona ?? 'female'];
    const headerTitle = isGentle
      ? 'Gentle nudge'
      : warning.isRabbitHole
        ? 'Rabbit hole detected'
        : `${persona.warnLead} (Strike ${warning.strike})`;

    const goalLine = this.currentState?.goal
      ? `Current goal: ${escapeHtml(this.currentState.goal)}`
      : 'Stay focused on your study session.';

    const bodyLine = isGentle
      ? `${escapeHtml(warning.reason)}. Take a breath and head back whenever ready.`
      : `${escapeHtml(warning.reason)}. ${goalLine}`;

    const safeExcuseMinutes = clampInt(warning.excuseMinutes, 1, 15, 2);
    this.bubble.innerHTML = `
      <div class="pb-bubble-header">
        ${ICONS.shield}
        <span>${escapeHtml(headerTitle)}</span>
        <span class="pb-warn-count" style="margin-left:auto;color:${isGentle ? '#3b7250' : '#a94326'};">${Math.max(0, Math.round(this.warningRemaining))}s</span>
      </div>
      <p class="pb-bubble-reason">${bodyLine}</p>
      <div class="pb-bubble-actions">
        <button class="pb-btn pb-btn-primary" data-action="park-break">Park for break</button>
        <button class="pb-btn" data-action="close-now">${isGentle ? 'Close quietly' : 'Close'}</button>
        ${warning.allowExcuse ? `<button class="pb-btn" data-action="show-excuse">${safeExcuseMinutes}m pass</button>` : ''}
      </div>
      <div class="pb-excuse-slot"></div>
    `;

    this.bubble.querySelector('[data-action="park-break"]')?.addEventListener('click', () => {
      this.clearActionTimers();
      if (!isGentle) playSoftBap(this.isSoundOn());
      this.callbacks.onParkTab(warning.url, warning.title, warning.hostname, warning.reason);
    });

    this.bubble.querySelector('[data-action="close-now"]')?.addEventListener('click', () => {
      if (isGentle) {
        this.clearActionTimers();
        this.callbacks.onWarningTimeout(warning.hostname, warning.reason, warning.url, warning.title);
      } else {
        this.triggerSwatVisual(warning.hostname, warning.reason, warning.url, warning.title);
      }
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
        if (isGentle) {
          this.callbacks.onParkTab(warning.url, warning.title, warning.hostname, warning.reason);
        } else {
          this.triggerSwatVisual(warning.hostname, warning.reason, warning.url, warning.title);
        }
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
    playSoftBap(this.isSoundOn());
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
      this.root.dataset.mood = this.defaultRestMood();
    }
    this.scheduleNapCheck();

    // Detect gentle petting using cached rect (refreshed on enter/drag/rAF)
    const rectNow = this.cachedStageRect;
    if (rectNow) {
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
            this.petResetTimer = null;
            this.petFlips = 0;
            this.petDir = 0;
          }, 1200);
        }
      }
    }

    this.pendingPointer = { x: clientX, y: clientY };
    if (this.eyeRafId !== null) return;

    this.eyeRafId = window.requestAnimationFrame(() => {
      this.eyeRafId = null;
      if (!this.pendingPointer || !this.root || !this.stage) return;
      const svgEl = this.cachedSvgEl;
      const leftLens = this.cachedLeftLens;
      const rightLens = this.cachedRightLens;
      if (!svgEl || !leftLens || !rightLens) return;

      this.cachedStageRect = this.stage.getBoundingClientRect();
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

      this.cachedPupilLeft?.setAttribute('transform', `translate(${gaze.left.x.toFixed(2)} ${gaze.left.y.toFixed(2)})`);
      this.cachedPupilRight?.setAttribute('transform', `translate(${gaze.right.x.toFixed(2)} ${gaze.right.y.toFixed(2)})`);
      this.cachedHeadTrack?.setAttribute(
        'transform',
        `translate(${gaze.head.x.toFixed(2)} ${gaze.head.y.toFixed(2)}) rotate(${gaze.headRotateDeg.toFixed(2)} 109 105)`
      );
      if (this.scrollWrap) {
        const tiltY = Math.max(-4, Math.min(4, gaze.head.x * 1.4));
        const tiltX = Math.max(-3, Math.min(3, -gaze.head.y * 1.4));
        this.scrollWrap.style.transform = `rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg)`;
      }
      this.cachedMiniMouse?.setAttribute(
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
    if (this.currentState?.soundEnabled) unlockAudio(true);
    this.lastActivityAt = Date.now();
    this.lastTypingAt = this.lastActivityAt;
    if (this.root.dataset.mood === 'napping') {
      this.root.dataset.mood = this.defaultRestMood();
    }
    const mood = this.root.dataset.mood as CatMood;
    if (mood === 'swatting' || mood === 'warning' || mood === 'staring' || mood === 'minimized') return;

    this.root.dataset.typing = 'true';
    if (this.keyPop) {
      const jitterX = Math.round((Math.random() - 0.5) * 28);
      this.keyPop.textContent = keyLabel;
      this.keyPop.style.left = `calc(50% + ${jitterX}px)`;
      this.keyPopToggle = !this.keyPopToggle;
      this.keyPop.classList.remove('pb-active-a', 'pb-active-b');
      this.keyPop.classList.add(this.keyPopToggle ? 'pb-active-a' : 'pb-active-b');
    }

    const now = Date.now();
    if (now - this.lastKeySoundAt > 85 && this.isSoundOn()) {
      this.lastKeySoundAt = now;
      playKeyTap(true, this.currentState?.typingSound ?? 'thock');
    }

    if (this.typingTimeout !== null) clearTimeout(this.typingTimeout);
    this.typingTimeout = window.setTimeout(() => {
      this.typingTimeout = null;
      if (this.root) this.root.dataset.typing = 'false';
    }, 300);
  }

  setPausedForHidden(hidden: boolean): void {
    if (!this.root) return;
    this.root.dataset.paused = hidden ? 'true' : 'false';
    if (hidden) {
      this.stopClockLoop();
      this.stopBlinkLoop();
      this.stopRoamLoop();
      this.stopNapLoop();
      if (this.eyeRafId !== null) {
        cancelAnimationFrame(this.eyeRafId);
        this.eyeRafId = null;
      }
      if (this.scrollRafId !== null) {
        cancelAnimationFrame(this.scrollRafId);
        this.scrollRafId = null;
      }
      if (this.scrollResetTimer !== null) {
        clearTimeout(this.scrollResetTimer);
        this.scrollResetTimer = null;
      }
    } else if (this.currentState && (this.currentState.phase !== 'idle' || this.currentState.showWhenIdle)) {
      this.updateClockDisplay();
      this.startClockLoop();
      this.startBlinkLoop();
      this.startRoamLoop();
      this.scheduleNapCheck();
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
    this.clearPendingTimers();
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
    if (this.breathTimer !== null) {
      clearTimeout(this.breathTimer);
      this.breathTimer = null;
    }
    if (this.breathRing) {
      this.breathRing.classList.add('pb-hidden');
      this.breathRing.dataset.step = '';
    }
    if (this.typingTimeout !== null) {
      clearTimeout(this.typingTimeout);
      this.typingTimeout = null;
    }
    if (this.petResetTimer !== null) {
      clearTimeout(this.petResetTimer);
      this.petResetTimer = null;
    }
    if (this.toyRafId !== null) {
      cancelAnimationFrame(this.toyRafId);
      this.toyRafId = null;
    }
    if (this.eyeRafId !== null) {
      cancelAnimationFrame(this.eyeRafId);
      this.eyeRafId = null;
    }
    if (this.scrollRafId !== null) {
      cancelAnimationFrame(this.scrollRafId);
      this.scrollRafId = null;
    }
    if (this.scrollResetTimer !== null) {
      clearTimeout(this.scrollResetTimer);
      this.scrollResetTimer = null;
    }
  }
}
