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

searchInput.addEventListener('keydown', () => {
  catWrap.dataset.typing = 'true';
  playKeyTap(soundEnabled);
  if (typingTimer !== null) clearTimeout(typingTimer);
  typingTimer = window.setTimeout(() => {
    catWrap.dataset.typing = 'false';
  }, 240);
});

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
