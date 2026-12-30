import { playKeyTap } from '../content/sound';
import { buildCatSvg } from '../shared/cat-profiles';
import type { PurrBapSnapshot, RuntimeRequest } from '../shared/types';

function send<T = unknown>(msg: RuntimeRequest): Promise<T> {
  return chrome.runtime.sendMessage(msg) as Promise<T>;
}

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

const catStage = document.getElementById('nt-cat-stage')!;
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

async function load(): Promise<void> {
  snapshot = await send<PurrBapSnapshot>({ type: 'GET_SNAPSHOT' });
  const { session, settings, stats, habit } = snapshot;
  soundEnabled = settings.soundEnabled;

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
        : 'Start a study session from the PurrBap toolbar icon.';

  statsEl.textContent = `${stats.tabsBapped} tabs bapped today | ${stats.focusMinutes}m focused`;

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

document.addEventListener(
  'pointermove',
  (e) => {
    pointerPos = { x: e.clientX, y: e.clientY };
    if (eyeRaf !== null) return;
    eyeRaf = window.requestAnimationFrame(() => {
      eyeRaf = null;
      if (!pointerPos) return;
      const rect = catWrap.getBoundingClientRect();
      const faceX = rect.left + rect.width * 0.5;
      const faceY = rect.top + rect.height * 0.38;
      const dx = pointerPos.x - faceX;
      const dy = pointerPos.y - faceY;
      const dist = Math.hypot(dx, dy) || 1;
      const scale = Math.min(1, dist / 240);
      catWrap.style.setProperty('--nt-eye-x', `${((dx / dist) * 3.8 * scale).toFixed(2)}px`);
      catWrap.style.setProperty('--nt-eye-y', `${((dy / dist) * 2.8 * scale).toFixed(2)}px`);
      catWrap.style.setProperty('--nt-mouse-x', `${((pointerPos.x / Math.max(1, window.innerWidth) - 0.5) * 9).toFixed(2)}px`);
      catWrap.style.setProperty('--nt-mouse-y', `${((pointerPos.y / Math.max(1, window.innerHeight) - 0.5) * 7).toFixed(2)}px`);
    });
  },
  { passive: true }
);

document.addEventListener('keydown', (e) => {
  catWrap.dataset.typing = 'true';
  playKeyTap(soundEnabled);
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
  const lines = ['Great focus. Keep going.', 'You have got this.', 'Steady progress wins.', 'Nice pace right now.'];
  catWrap.dataset.cheer = 'false';
  void catWrap.offsetWidth;
  catWrap.dataset.cheer = 'true';
  catStage.querySelector('.cheer-toast')?.remove();
  const toast = document.createElement('div');
  toast.className = 'cheer-toast';
  toast.textContent = lines[Math.floor(Math.random() * lines.length)];
  catStage.appendChild(toast);
  window.setTimeout(() => {
    toast.remove();
    catWrap.dataset.cheer = 'false';
  }, 2100);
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
    window.location.href = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  }
});

openSettingsBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

load();
window.setInterval(updateClock, 1000);
