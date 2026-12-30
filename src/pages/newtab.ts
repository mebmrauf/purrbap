import { playKeyTap, playPurr, setSfxVolume, unlockAudio } from '../content/sound';
import { buildCatSvg } from '../shared/cat-profiles';
import { getDayGreeting, pickCompanionLine } from '../shared/companion';
import { SEARCH_ENGINE_URLS } from '../shared/constants';
import { computeGaze } from '../shared/eye-geometry';
import { formatClock } from '../shared/format';
import { ROOM_THEMES, ROOM_THEME_LIST, buildRoomDioramaSvg } from '../shared/room-themes';
import { getStickerStatuses } from '../shared/stickers';
import type { CompanionLang, PurrBapSnapshot, RoomProp, RoomTheme, RuntimeRequest, SearchEngine, TypingSoundStyle } from '../shared/types';

function send<T = unknown>(msg: RuntimeRequest): Promise<T> {
  return chrome.runtime.sendMessage(msg) as Promise<T>;
}

const catStage = document.getElementById('nt-cat-stage')!;
const roomBackdrop = document.getElementById('nt-room-backdrop')!;
const themePills = document.getElementById('nt-theme-pills')!;
const keyPop = document.getElementById('nt-key-pop')!;
const catWrap = document.getElementById('nt-cat')!;
const timerEl = document.getElementById('nt-timer')!;
const goalEl = document.getElementById('nt-goal')!;
const statsEl = document.getElementById('nt-stats')!;
const queueWrap = document.getElementById('nt-queue-wrap')!;
const queueChips = document.getElementById('nt-queue-chips')!;
const searchForm = document.getElementById('nt-search-form')!;
const searchInput = document.getElementById('nt-search-input') as HTMLInputElement;
const openSettingsBtn = document.getElementById('nt-open-settings')!;

let soundEnabled = true;
let typingSound: TypingSoundStyle = 'thock';
let searchEngine: SearchEngine = 'duckduckgo';
let catName = '';
let companionLang: CompanionLang = 'en';
let typingTimer: number | null = null;
let snapshot: PurrBapSnapshot | null = null;

function updateClock(): void {
  if (!snapshot) return;
  const { session } = snapshot;
  if (session.phase === 'idle') {
    timerEl.textContent = 'Idle';
    return;
  }
  const remaining =
    session.pausedRemainingMs !== null
      ? session.pausedRemainingMs
      : session.endsAt !== null
        ? session.endsAt - Date.now()
        : 0;
  const label = session.phase === 'break' ? 'Break' : session.pausedRemainingMs !== null ? 'Paused' : 'Studying';
  timerEl.textContent = `${label}: ${formatClock(remaining)}`;
}

function applyRoomTheme(themeId: RoomTheme, props: RoomProp[]): void {
  const t = ROOM_THEMES[themeId] ?? ROOM_THEMES.study;
  document.body.style.background = `radial-gradient(circle at 50% 30%, ${t.bgTop}, ${t.bgBottom})`;
  document.documentElement.style.setProperty('--ink', t.ink);
  document.documentElement.style.setProperty('--muted', t.muted);
  document.documentElement.style.setProperty('--surface', t.surface);
  document.documentElement.style.setProperty('--line', t.line);
  document.documentElement.style.setProperty('--accent', t.accent);
  document.documentElement.style.setProperty('--accent-hover', t.accent);
  roomBackdrop.innerHTML = buildRoomDioramaSvg(themeId, props);
  themePills.innerHTML = '';
  for (const id of ROOM_THEME_LIST) {
    const prof = ROOM_THEMES[id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `theme-pill${id === themeId ? ' active' : ''}`;
    btn.setAttribute('aria-pressed', String(id === themeId));
    btn.textContent = prof.name;
    btn.addEventListener('click', async () => {
      if (!snapshot) return;
      snapshot.settings.roomTheme = id;
      applyRoomTheme(id, snapshot.settings.roomProps ?? props);
      await send({ type: 'UPDATE_SETTINGS', patch: { roomTheme: id } });
    });
    themePills.appendChild(btn);
  }
}

async function load(): Promise<void> {
  try {
    snapshot = await send<PurrBapSnapshot>({ type: 'GET_SNAPSHOT' });
  } catch {
    goalEl.textContent = 'Could not load companion state. Reload the tab to retry.';
    return;
  }
  if (!snapshot) return;
  const { session, settings, stats, habit } = snapshot;
  soundEnabled = settings.soundEnabled && !settings.quietMode;
  setSfxVolume(settings.sfxVolume ?? 0.85);
  typingSound = settings.typingSound;
  searchEngine = settings.searchEngine ?? 'duckduckgo';
  catName = settings.catName;
  companionLang = settings.companionLang;
  applyRoomTheme(settings.roomTheme ?? 'study', settings.roomProps ?? ['window', 'plant', 'lamp', 'rug']);

  catWrap.setAttribute('role', 'button');
  catWrap.setAttribute('tabindex', '0');
  catWrap.setAttribute('aria-label', `${catName || 'PurrBap'} companion cat. Press Enter for cheer.`);

  catWrap.innerHTML = buildCatSvg(settings.catBreed, settings.catPersona, {
    width: 220,
    height: 200,
    interactive: true,
    accessory: settings.catAccessory
  });

  goalEl.textContent =
    session.phase === 'studying' && session.goal
      ? `Current goal: ${session.goal}`
      : session.phase === 'break'
        ? 'Break time. Stretch and hydrate.'
        : `${getDayGreeting(companionLang)}${catName ? ` (${catName})` : ''}`;

  const stickers = getStickerStatuses(habit, stats);
  const earnedCount = stickers.filter((s) => s.earned).length;
  statsEl.textContent = `${stats.tabsBapped} tabs bapped today | ${stats.focusMinutes}m focused | ${earnedCount}/${stickers.length} stickers`;

  if (habit.parkedTabs.length === 0) {
    queueWrap.classList.add('hidden');
  } else {
    queueWrap.classList.remove('hidden');
    queueChips.innerHTML = '';
    for (const item of habit.parkedTabs.slice(0, 6)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'queue-chip';
      btn.textContent = item.title;
      btn.addEventListener('click', async () => {
        await send({ type: 'OPEN_PARKED_TAB', id: item.id });
        await load();
      });
      queueChips.appendChild(btn);
    }
  }

  updateClock();
}

let eyeRaf: number | null = null;
let pointerPos: { x: number; y: number } | null = null;

function keyLabel(e: KeyboardEvent): string {
  if (e.key === ' ') return 'space';
  if (e.key === 'Enter') return 'return';
  if (e.key === 'Backspace') return 'back';
  if (e.key === 'Tab') return 'tab';
  if (e.key === 'Shift') return 'shift';
  return 'tap';
}

let petLastX = 0;
let petDir = 0;
let petFlips = 0;
let lastPetAt = 0;

function showToast(text: string): void {
  catWrap.dataset.cheer = 'false';
  void catWrap.offsetWidth;
  catWrap.dataset.cheer = 'true';
  catStage.querySelector('.cheer-toast')?.remove();
  const toast = document.createElement('div');
  toast.className = 'cheer-toast';
  toast.textContent = text;
  catStage.appendChild(toast);
  window.setTimeout(() => {
    toast.remove();
    catWrap.dataset.cheer = 'false';
  }, 2200);
}

const handleMove = (e: MouseEvent) => {
  pointerPos = { x: e.clientX, y: e.clientY };

  const rectNow = catWrap.getBoundingClientRect();
  if (
    e.clientX >= rectNow.left + 20 &&
    e.clientX <= rectNow.right - 20 &&
    e.clientY >= rectNow.top + 8 &&
    e.clientY <= rectNow.top + rectNow.height * 0.62
  ) {
    const dxPet = e.clientX - petLastX;
    if (Math.abs(dxPet) > 6) {
      const dir = dxPet > 0 ? 1 : -1;
      if (petDir !== 0 && dir !== petDir) {
        petFlips += 1;
        if (petFlips >= 3 && Date.now() - lastPetAt > 1800) {
          petFlips = 0;
          lastPetAt = Date.now();
          playPurr(soundEnabled);
          showToast(pickCompanionLine('petted', companionLang, catName));
          void send({ type: 'PET_CAT' });
        }
      }
      petDir = dir;
      petLastX = e.clientX;
    }
  }

  if (eyeRaf !== null) return;
  eyeRaf = window.requestAnimationFrame(() => {
    eyeRaf = null;
    if (!pointerPos) return;
    const svgEl = catWrap.querySelector('svg');
    const leftLens = catWrap.querySelector('.pb-lens-left');
    const rightLens = catWrap.querySelector('.pb-lens-right');
    if (!svgEl || !leftLens || !rightLens) return;

    const svgRect = svgEl.getBoundingClientRect();
    const lRect = leftLens.getBoundingClientRect();
    const rRect = rightLens.getBoundingClientRect();

    const gaze = computeGaze(
      pointerPos.x,
      pointerPos.y,
      { x: lRect.left + lRect.width / 2, y: lRect.top + lRect.height / 2 },
      { x: rRect.left + rRect.width / 2, y: rRect.top + rRect.height / 2 },
      { x: svgRect.left + svgRect.width * (109 / 220), y: svgRect.top + svgRect.height * (76 / 200) },
      window.innerWidth,
      window.innerHeight
    );

    catWrap.querySelector('.pb-pupil-left')?.setAttribute('transform', `translate(${gaze.left.x.toFixed(2)} ${gaze.left.y.toFixed(2)})`);
    catWrap.querySelector('.pb-pupil-right')?.setAttribute('transform', `translate(${gaze.right.x.toFixed(2)} ${gaze.right.y.toFixed(2)})`);
    catWrap.querySelector('.pb-head-track')?.setAttribute(
      'transform',
      `translate(${gaze.head.x.toFixed(2)} ${gaze.head.y.toFixed(2)}) rotate(${gaze.headRotateDeg.toFixed(2)} 109 105)`
    );
    catWrap.querySelector('.pb-mini-mouse')?.setAttribute(
      'transform',
      `translate(${(36 + gaze.mouse.x).toFixed(2)} ${(162 + gaze.mouse.y).toFixed(2)})`
    );
  });
};

window.addEventListener('mousemove', handleMove, { passive: true });
document.addEventListener('pointermove', handleMove, { passive: true });

window.addEventListener('pointerdown', () => unlockAudio(soundEnabled), { passive: true, once: true });
window.addEventListener('keydown', (e) => {
  if (soundEnabled) unlockAudio(true);
  catWrap.dataset.typing = 'true';
  playKeyTap(soundEnabled, typingSound);
  const jitter = Math.round((Math.random() - 0.5) * 34);
  keyPop.textContent = keyLabel(e);
  keyPop.style.left = `calc(50% + ${jitter}px)`;
  keyPop.classList.remove('active');
  void keyPop.offsetWidth;
  keyPop.classList.add('active');
  if (typingTimer !== null) clearTimeout(typingTimer);
  typingTimer = window.setTimeout(() => {
    catWrap.dataset.typing = 'false';
  }, 260);
});

catWrap.addEventListener('click', () => {
  showToast(pickCompanionLine('cheers', companionLang, catName));
});
catWrap.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    showToast(pickCompanionLine('cheers', companionLang, catName));
  }
});

function scheduleBlink(): void {
  window.setTimeout(() => {
    if (!document.hidden) {
      catWrap.dataset.blink = 'true';
      window.setTimeout(() => {
        catWrap.dataset.blink = 'false';
      }, 135);
    }
    scheduleBlink();
  }, 2800 + Math.random() * 2800);
}
scheduleBlink();

searchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (!q) return;
  if (/^https?:\/\//i.test(q)) {
    window.location.href = q;
  } else if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(q) && !q.includes(' ')) {
    window.location.href = `https://${q}`;
  } else {
    const base = SEARCH_ENGINE_URLS[searchEngine]?.url ?? SEARCH_ENGINE_URLS.duckduckgo.url;
    window.location.href = `${base}${encodeURIComponent(q)}`;
  }
});

openSettingsBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

// Render default room immediately before async snapshot hydration
applyRoomTheme('study', ['window', 'plant', 'lamp', 'rug']);
load();
window.setInterval(updateClock, 1000);
