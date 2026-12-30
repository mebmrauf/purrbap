import { earlyExitPhraseMatches, getEarlyExitPolicy } from '../background/state-machine';
import { playBubblePop, playHighFive, playMeow, playMeowPair, playPurr, playSnackCrunch, playSoftBap, playWarningChirp, playYarnPop, setSfxVolume, unlockAudio } from '../content/sound';
import { CAT_BREEDS, CAT_PERSONAS, buildCatSvg } from '../shared/cat-profiles';
import { getBondInfo, getCareMoodLabel, getDayGreeting, getFeelingLine, pickCompanionLine } from '../shared/companion';
import { ACCESSORY_COSTS } from '../shared/constants';
import { escapeHtml, formatClock } from '../shared/format';
import { buildStickerSvg, getStickerStatuses } from '../shared/stickers';
import type {
  CatAccessory,
  CatBreed,
  CatPersona,
  CompanionLang,
  InterventionStyle,
  PurrBapSnapshot,
  RuntimeRequest,
  StrictnessLevel,
  ToyType,
  UserFeeling
} from '../shared/types';

function send<T = unknown>(msg: RuntimeRequest): Promise<T> {
  return chrome.runtime.sendMessage(msg) as Promise<T>;
}

const STRICTNESS_HINTS: Record<StrictnessLevel, string> = {
  chill: 'Gentle 9s warning',
  balanced: 'Warn first, bap on repeat',
  strict: 'Instant bap on distractions'
};

const INTERVENTION_HINTS: Record<InterventionStyle, string> = {
  gentle: 'Soft reminder, no paw swat',
  swat: 'Playful classic paw swat'
};

const RING_CIRCUMFERENCE = 2 * Math.PI * 43;
const ACCESSORY_LIST: CatAccessory[] = ['none', 'scarf', 'headphones', 'beret', 'sunglasses', 'gradcap'];
const SHORT_ACC_LABELS: Record<CatAccessory, string> = {
  none: 'None',
  scarf: 'Scarf',
  headphones: 'Headphones',
  beret: 'Beret',
  sunglasses: 'Shades',
  gradcap: 'Grad Cap'
};

const headerStatus = document.getElementById('header-status')!;
const treatCount = document.getElementById('treat-count')!;
const pauseCompanionBtn = document.getElementById('pause-companion-btn')!;
const pauseCompanionIcon = document.getElementById('pause-companion-icon')!;
const openFocusTabBtn = document.getElementById('open-focus-tab')!;
const openOptionsBtn = document.getElementById('open-options')!;
const openWardrobeLink = document.getElementById('open-wardrobe-link')!;
const jumpCompanionBtn = document.getElementById('jump-companion')!;

const navTabs = Array.from(document.querySelectorAll('.nav-tab')) as HTMLButtonElement[];
const panelHome = document.getElementById('panel-home')!;
const panelPlay = document.getElementById('panel-play')!;
const panelFocus = document.getElementById('panel-focus')!;
const panelCompanion = document.getElementById('panel-companion')!;

const homeCatPreview = document.getElementById('home-cat-preview')!;
const homeCatTitle = document.getElementById('home-cat-title')!;
const homeCarePill = document.getElementById('home-care-pill')!;
const homeStreakPill = document.getElementById('home-streak-pill')!;
const homeGreeting = document.getElementById('home-greeting')!;
const homeBondTitle = document.getElementById('home-bond-title')!;
const homeBondXp = document.getElementById('home-bond-xp')!;
const homeBondFill = document.getElementById('home-bond-fill')!;
const homePetBtn = document.getElementById('home-pet-btn')!;
const homeFeedBtn = document.getElementById('home-feed-btn')!;
const homeBreatheBtn = document.getElementById('home-breathe-btn')!;
const feelingBtns = Array.from(document.querySelectorAll('.feeling-chip')) as HTMLButtonElement[];
const homeWinCount = document.getElementById('home-win-count')!;
const homeWinPreview = document.getElementById('home-win-preview')!;
const homeOpenPlayBtn = document.getElementById('home-open-play-btn')!;
const winCount = document.getElementById('win-count')!;
const winDrawBtn = document.getElementById('win-draw-btn')!;
const winToggleBtn = document.getElementById('win-toggle-btn')!;
const winForm = document.getElementById('win-form') as HTMLFormElement;
const winInput = document.getElementById('win-input') as HTMLInputElement;
const winList = document.getElementById('win-list')!;
const stickerCount = document.getElementById('sticker-count')!;
const popupStickerGrid = document.getElementById('popup-sticker-grid')!;
const homeFeedback = document.getElementById('home-feedback')!;
const playFeedback = document.getElementById('play-feedback')!;
const playLaunchToyBtn = document.getElementById('play-launch-toy-btn')!;
const playToyBtns = Array.from(document.querySelectorAll('#play-toy-row button')) as HTMLButtonElement[];
const homeFocusTitle = document.getElementById('home-focus-title')!;
const homeFocusSub = document.getElementById('home-focus-sub')!;
const homeQuickFocusBtn = document.getElementById('home-quick-focus-btn')!;
const homeOpenFocusBtn = document.getElementById('home-open-focus-btn')!;

const idleView = document.getElementById('idle-view')!;
const activeView = document.getElementById('active-view')!;
const miniCatPreview = document.getElementById('mini-cat-preview')!;
const miniCatName = document.getElementById('mini-cat-name')!;
const miniCatSub = document.getElementById('mini-cat-sub')!;
const goalInput = document.getElementById('goal-input') as HTMLInputElement;
const suggestGoalBtn = document.getElementById('suggest-goal-btn') as HTMLButtonElement;
const durationInput = document.getElementById('duration-input') as HTMLInputElement;
const breakInput = document.getElementById('break-input') as HTMLInputElement;
const presetBtns = Array.from(document.querySelectorAll('.preset-btn')) as HTMLButtonElement[];
const strictnessHint = document.getElementById('strictness-hint')!;
const strictnessBtns = Array.from(document.querySelectorAll('#strictness-group button')) as HTMLButtonElement[];
const interventionHint = document.getElementById('intervention-hint')!;
const interventionBtns = Array.from(document.querySelectorAll('#intervention-group button')) as HTMLButtonElement[];
const startBtn = document.getElementById('start-btn')!;
const pauseBtn = document.getElementById('pause-btn')!;
const stopBtn = document.getElementById('stop-btn')!;
const activeBtnRow = document.getElementById('active-btn-row')!;
const exitGuard = document.getElementById('exit-guard')!;
const exitCatPreview = document.getElementById('exit-cat-preview')!;
const exitMessage = document.getElementById('exit-message')!;
const exitConfirmInput = document.getElementById('exit-confirm-input') as HTMLInputElement;
const exitKeepBtn = document.getElementById('exit-keep-btn')!;
const exitConfirmBtn = document.getElementById('exit-confirm-btn') as HTMLButtonElement;
const ringFill = document.getElementById('ring-fill')!;
const phaseBadge = document.getElementById('phase-badge')!;
const sessionClock = document.getElementById('session-clock')!;
const activeGoal = document.getElementById('active-goal')!;

const queueCard = document.getElementById('queue-card')!;
const queueCount = document.getElementById('queue-count')!;
const queueList = document.getElementById('queue-list')!;
const openAllParkedBtn = document.getElementById('open-all-parked')!;
const clearParkedBtn = document.getElementById('clear-parked')!;

const statBaps = document.getElementById('stat-baps')!;
const statFocus = document.getElementById('stat-focus')!;
const statPasses = document.getElementById('stat-passes')!;

const catPreview = document.getElementById('popup-cat-preview')!;
const stageCatTitle = document.getElementById('stage-cat-title')!;
const catVibe = document.getElementById('popup-cat-vibe')!;
const breedBtns = Array.from(document.querySelectorAll('#popup-breed-row button')) as HTMLButtonElement[];
const personaBtns = Array.from(document.querySelectorAll('#popup-persona-row button')) as HTMLButtonElement[];
const langBtns = Array.from(document.querySelectorAll('#popup-lang-row button')) as HTMLButtonElement[];
const toyBtns = Array.from(document.querySelectorAll('#popup-toy-row button')) as HTMLButtonElement[];
const popupPartnerToggle = document.getElementById('popup-partner-toggle') as HTMLInputElement;
const popupRoomToggle = document.getElementById('popup-room-toggle') as HTMLInputElement;
const popupCatName = document.getElementById('popup-cat-name') as HTMLInputElement;
const popupBondLabel = document.getElementById('popup-bond-label')!;
const accRow = document.getElementById('popup-acc-row')!;

const soundToggle = document.getElementById('sound-toggle') as HTMLInputElement;
const quietToggle = document.getElementById('quiet-toggle') as HTMLInputElement;
const lensToggle = document.getElementById('lens-toggle') as HTMLInputElement;
const roomToggle = document.getElementById('room-toggle') as HTMLInputElement;
const playHighfiveBtn = document.getElementById('play-highfive-btn')!;
const playPeekabooBtn = document.getElementById('play-peekaboo-btn')!;
const playBubblesBtn = document.getElementById('play-bubbles-btn')!;
const playFightBtn = document.getElementById('play-fight-btn')!;
const aiPill = document.getElementById('ai-pill')!;
const aiPillText = document.getElementById('ai-pill-text')!;

let snapshot: PurrBapSnapshot | null = null;
let selectedStrictness: StrictnessLevel = 'balanced';
let selectedIntervention: InterventionStyle = 'swat';
let selectedBreed: CatBreed = 'calico';
let selectedPersona: CatPersona = 'female';
let selectedAccessory: CatAccessory = 'none';
let selectedToy: ToyType = 'yarn';
let tickTimer: number | null = null;
let exitCooldownTimer: number | null = null;
let exitRemainingSec = 0;
let exitExpectedPhrase = '';
let exitRequireTyping = false;

function resetExitGuard(): void {
  if (exitCooldownTimer !== null) {
    clearInterval(exitCooldownTimer);
    exitCooldownTimer = null;
  }
  exitGuard.classList.add('hidden');
  activeBtnRow.classList.remove('hidden');
  exitConfirmInput.value = '';
  exitConfirmInput.classList.add('hidden');
  exitConfirmBtn.disabled = true;
}

function syncExitButtonState(): void {
  const typedOk = !exitRequireTyping || earlyExitPhraseMatches(exitConfirmInput.value, exitExpectedPhrase);
  if (exitRemainingSec > 0) {
    exitConfirmBtn.disabled = true;
    exitConfirmBtn.textContent = `Wait ${exitRemainingSec}s`;
  } else if (!typedOk) {
    exitConfirmBtn.disabled = true;
    exitConfirmBtn.textContent = 'Type to confirm';
  } else {
    exitConfirmBtn.disabled = false;
    exitConfirmBtn.textContent = 'End anyway';
  }
}

function switchTab(tab: 'home' | 'play' | 'focus' | 'companion'): void {
  for (const btn of navTabs) {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  }
  panelHome.classList.toggle('hidden', tab !== 'home');
  panelPlay.classList.toggle('hidden', tab !== 'play');
  panelFocus.classList.toggle('hidden', tab !== 'focus');
  panelCompanion.classList.toggle('hidden', tab !== 'companion');
}

let homeFeedbackTimer: number | null = null;
function showHomeFeedback(text: string): void {
  homeFeedback.textContent = text;
  homeFeedback.classList.remove('hidden');
  playFeedback.textContent = text;
  playFeedback.classList.remove('hidden');
  if (homeFeedbackTimer !== null) clearTimeout(homeFeedbackTimer);
  homeFeedbackTimer = window.setTimeout(() => {
    homeFeedback.classList.add('hidden');
    playFeedback.classList.add('hidden');
  }, 2400);
}

let editingWinIndex: number | null = null;
function renderWinJar(): void {
  const wins = snapshot?.habit.smallWins ?? [];
  homeWinCount.textContent = String(wins.length);
  winCount.textContent = String(wins.length);
  (winDrawBtn as HTMLButtonElement).disabled = wins.length === 0;
  homeWinPreview.textContent = wins.length > 0
    ? wins[0]
    : 'Save one small win inside Play whenever something goes well.';

  if (wins.length === 0) {
    winList.innerHTML = `<p class="win-empty">No small wins saved yet.</p>`;
    return;
  }

  winList.innerHTML = wins
    .map(
      (win, i) => `
      <div class="win-item">
        <span class="win-item-text" title="${escapeHtml(win)}">${escapeHtml(win)}</span>
        <button type="button" class="link-btn" data-edit-win="${i}">Edit</button>
        <button type="button" class="link-btn muted-link" data-del-win="${i}">Delete</button>
      </div>`
    )
    .join('');

  winList.querySelectorAll('[data-edit-win]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number((btn as HTMLButtonElement).dataset.editWin);
      if (!Number.isInteger(idx) || !wins[idx]) return;
      editingWinIndex = idx;
      winInput.value = wins[idx];
      winForm.classList.remove('hidden');
      winInput.focus();
    });
  });

  winList.querySelectorAll('[data-del-win]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number((btn as HTMLButtonElement).dataset.delWin);
      if (!Number.isInteger(idx)) return;
      await send({ type: 'DELETE_SMALL_WIN', index: idx });
      showHomeFeedback('Removed from win jar.');
      await refresh();
    });
  });
}

function renderPresets(): void {
  const d = Number(durationInput.value);
  for (const btn of presetBtns) {
    btn.classList.toggle('active', Number(btn.dataset.dur) === d);
  }
}

function renderCatViews(): void {
  const breed = CAT_BREEDS[selectedBreed];
  const persona = CAT_PERSONAS[selectedPersona];
  const customName = snapshot?.settings.catName.trim();
  const title = customName ? `${customName} (${breed.name})` : `${breed.name}, ${persona.name}`;
  const bond = getBondInfo(snapshot?.habit.bondXp ?? 0);
  const streak = Math.max(1, snapshot?.habit.streakDays ?? 1);
  popupBondLabel.textContent = `Lv ${bond.level} ${bond.title}`;
  homeCatTitle.textContent = customName ? customName : `${breed.name} cat`;
  homeCarePill.textContent = getCareMoodLabel(snapshot?.habit.lastCaredAt);
  homeStreakPill.textContent = `Day ${streak}`;
  homeGreeting.textContent = getDayGreeting(snapshot?.settings.companionLang ?? 'en');
  homeBondTitle.textContent = `Lv ${bond.level} ${bond.title}`;
  homeBondXp.textContent = bond.xp >= bond.nextXp && bond.level === 4 ? 'Max bond' : `${bond.xp} / ${bond.nextXp} XP`;
  homeBondFill.style.width = `${Math.max(8, Math.round(bond.progress * 100))}%`;
  renderWinJar();
  selectedToy = snapshot?.habit.activeToy ?? 'yarn';
  for (const btn of [...toyBtns, ...playToyBtns]) {
    const active = btn.dataset.toy === selectedToy;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  playFightBtn.classList.toggle('hidden', snapshot?.settings.partnerCatEnabled === false);
  for (const btn of feelingBtns) {
    const active = btn.dataset.feeling === snapshot?.habit.lastFeeling;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  homeCatPreview.innerHTML = buildCatSvg(selectedBreed, selectedPersona, {
    width: 80,
    height: 72,
    interactive: false,
    accessory: selectedAccessory
  });
  if (document.activeElement !== popupCatName) {
    popupCatName.value = snapshot?.settings.catName ?? '';
  }
  const activeLang = snapshot?.settings.companionLang ?? 'en';
  for (const btn of langBtns) {
    const active = btn.dataset.lang === activeLang;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }

  miniCatPreview.innerHTML = buildCatSvg(selectedBreed, selectedPersona, {
    width: 48,
    height: 44,
    interactive: false,
    accessory: selectedAccessory
  });
  miniCatName.textContent = title;
  miniCatSub.textContent = breed.vibe;

  for (const btn of interventionBtns) {
  btn.addEventListener('click', async () => {
    selectedIntervention = (btn.dataset.style as InterventionStyle) === 'gentle' ? 'gentle' : 'swat';
    if (snapshot) snapshot.settings.interventionStyle = selectedIntervention;
    renderStrictness();
    await send({ type: 'UPDATE_SETTINGS', patch: { interventionStyle: selectedIntervention } });
  });
}

for (const btn of breedBtns) {
    const active = btn.dataset.breed === selectedBreed;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  for (const btn of personaBtns) {
    const active = btn.dataset.persona === selectedPersona;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }

  catPreview.innerHTML = buildCatSvg(selectedBreed, selectedPersona, {
    width: 68,
    height: 62,
    interactive: false,
    accessory: selectedAccessory
  });
  stageCatTitle.textContent = title;
  catVibe.textContent = `${breed.vibe}. ${persona.vibe}.`;

  const unlocked = snapshot?.habit.unlockedAccessories ?? ['none'];
  accRow.innerHTML = ACCESSORY_LIST.map((id) => {
    const isUnlocked = unlocked.includes(id);
    const active = selectedAccessory === id ? ' active' : '';
    const locked = isUnlocked ? '' : ' locked';
    const shortName = SHORT_ACC_LABELS[id];
    const ariaPressed = String(selectedAccessory === id);
    return `<button type="button" class="${active}${locked}" aria-pressed="${ariaPressed}" data-acc="${id}" title="${escapeHtml(isUnlocked ? ACCESSORY_COSTS[id].label : `${ACCESSORY_COSTS[id].cost} treats (unlock in Settings)`)}">${escapeHtml(shortName)}</button>`;
  }).join('');

  accRow.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const accessory = (btn as HTMLButtonElement).dataset.acc as CatAccessory;
      const res = await send<{ ok: boolean }>({ type: 'UNLOCK_ACCESSORY', accessory });
      if (res.ok) {
        await refresh();
      } else {
        chrome.runtime.openOptionsPage();
      }
    });
  });
}

function renderScrapbook(): void {
  if (!snapshot) return;
  const statuses = getStickerStatuses(snapshot.habit, snapshot.stats);
  const earnedTotal = statuses.filter((s) => s.earned).length;
  stickerCount.textContent = String(earnedTotal);
  popupStickerGrid.innerHTML = statuses
    .map(
      (s) => `
      <div class="sticker-tile${s.earned ? ' earned' : ' locked'}" title="${escapeHtml(s.earned ? `${s.title}: earned (${s.desc})` : `${s.title}: ${s.desc}`)}" aria-label="${escapeHtml(s.title)} ${s.earned ? 'earned' : 'locked'}">
        ${buildStickerSvg(s.id, s.earned)}
        <span class="sticker-name">${escapeHtml(s.title)}</span>
      </div>`
    )
    .join('');
}

function renderStrictness(): void {
  for (const btn of strictnessBtns) {
    const active = btn.dataset.level === selectedStrictness;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  strictnessHint.textContent = STRICTNESS_HINTS[selectedStrictness];
  for (const btn of interventionBtns) {
    const active = btn.dataset.style === selectedIntervention;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  interventionHint.textContent = INTERVENTION_HINTS[selectedIntervention];
}

function renderQueue(): void {
  if (!snapshot) return;
  const items = snapshot.habit.parkedTabs;
  queueCount.textContent = String(items.length);
  if (items.length === 0) {
    queueCard.classList.add('hidden');
    return;
  }
  queueCard.classList.remove('hidden');
  queueList.innerHTML = items
    .map(
      (item) => `
      <div class="queue-item">
        <span class="queue-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</span>
        <button type="button" class="link-btn" data-open-id="${escapeHtml(item.id)}">Open</button>
        <button type="button" class="link-btn muted-link" data-remove-id="${escapeHtml(item.id)}">Drop</button>
      </div>`
    )
    .join('');

  queueList.querySelectorAll('[data-open-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = (btn as HTMLButtonElement).dataset.openId;
      if (!id) return;
      await send({ type: 'OPEN_PARKED_TAB', id });
      await refresh();
    });
  });

  queueList.querySelectorAll('[data-remove-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = (btn as HTMLButtonElement).dataset.removeId;
      if (!id) return;
      await send({ type: 'REMOVE_PARKED_TAB', id });
      await refresh();
    });
  });
}

function updateClock(): void {
  if (!snapshot) return;
  const { session } = snapshot;
  const remaining =
    session.pausedRemainingMs !== null
      ? session.pausedRemainingMs
      : session.endsAt !== null
        ? session.endsAt - Date.now()
        : 0;
  sessionClock.textContent = formatClock(remaining);

  const totalMs = (session.phase === 'break' ? session.breakMinutes : session.durationMinutes) * 60 * 1000;
  const pct = totalMs > 0 ? Math.max(0, Math.min(1, remaining / totalMs)) : 0;
  ringFill.style.strokeDasharray = String(RING_CIRCUMFERENCE);
  ringFill.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - pct));
  ringFill.classList.toggle('break', session.phase === 'break');
}

function render(): void {
  if (!snapshot) return;
  const { session, settings, stats, habit } = snapshot;

  selectedStrictness = settings.strictness;
  selectedIntervention = settings.interventionStyle ?? 'swat';
  selectedBreed = settings.catBreed;
  selectedPersona = settings.catPersona;
  selectedAccessory = settings.catAccessory;

  treatCount.textContent = String(habit.treats);
  statBaps.textContent = String(stats.tabsBapped);
  statFocus.textContent = `${stats.focusMinutes}m`;
  statPasses.textContent = String(stats.excusesGranted);

  soundToggle.checked = settings.soundEnabled;
  quietToggle.checked = Boolean(settings.quietMode);
  lensToggle.checked = settings.focusLensEnabled;
  const pausedAll = Boolean(settings.companionPaused);
  pauseCompanionBtn.classList.toggle('is-paused', pausedAll);
  pauseCompanionBtn.setAttribute('aria-pressed', String(pausedAll));
  pauseCompanionBtn.title = pausedAll ? 'Resume PurrBap' : 'Pause / Snooze PurrBap';
  pauseCompanionIcon.innerHTML = pausedAll
    ? '<polygon points="4.5,2.5 13.5,8 4.5,13.5" />'
    : '<rect x="3.5" y="2.5" width="3.2" height="11" rx="1" /><rect x="9.3" y="2.5" width="3.2" height="11" rx="1" />';
  const roomOn = settings.showRoomOnPages !== false;
  roomToggle.checked = roomOn;
  popupRoomToggle.checked = roomOn;
  popupPartnerToggle.checked = settings.partnerCatEnabled;

  renderStrictness();
  renderCatViews();
  renderScrapbook();
  renderQueue();

  if (snapshot.geminiNanoAvailable && settings.geminiNanoEnabled) {
    aiPillText.textContent = 'Built-in AI ready';
    aiPill.classList.add('ready');
  } else if (settings.semanticAi.downloaded && settings.semanticAi.enabled) {
    aiPillText.textContent = settings.semanticAi.status === 'ready' ? 'Local AI ready' : 'Local AI standby';
    aiPill.classList.add('ready');
  } else {
    aiPillText.textContent = 'Local heuristics';
    aiPill.classList.remove('ready');
  }

  if (session.phase === 'idle') {
    resetExitGuard();
    headerStatus.textContent = settings.companionPaused
      ? 'Snoozed'
      : settings.showWhenIdle
        ? 'Hanging out'
        : 'Companion paused';
    homeFocusTitle.textContent = 'Need Focus Mode?';
    homeFocusSub.textContent = 'Optional timer and distraction guard.';
    homeQuickFocusBtn.textContent = `Start ${settings.defaultDurationMinutes}m`;
    homeQuickFocusBtn.classList.remove('hidden');
    homeOpenFocusBtn.textContent = 'Focus';
    idleView.classList.remove('hidden');
    activeView.classList.add('hidden');
    durationInput.value = String(settings.defaultDurationMinutes);
    breakInput.value = String(settings.defaultBreakMinutes);
    renderPresets();
    if (session.goal && !goalInput.value) goalInput.value = session.goal;

    if (snapshot.suggestedGoal && snapshot.suggestedGoal !== goalInput.value) {
      suggestGoalBtn.textContent = `Use tab: ${snapshot.suggestedGoal}`;
      suggestGoalBtn.classList.remove('hidden');
    } else {
      suggestGoalBtn.classList.add('hidden');
    }

    if (tickTimer !== null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
    return;
  }

  headerStatus.textContent = settings.companionPaused
    ? 'Snoozed'
    : session.phase === 'break'
      ? 'On break'
      : session.pausedRemainingMs !== null
        ? 'Focus paused'
        : 'Focusing';
  homeFocusTitle.textContent = session.phase === 'break' ? 'Taking a break' : 'Focus session active';
  homeFocusSub.textContent = session.goal ? session.goal : 'Distraction guard is running.';
  homeQuickFocusBtn.classList.add('hidden');
  homeOpenFocusBtn.textContent = 'Open timer';

  idleView.classList.add('hidden');
  activeView.classList.remove('hidden');

  phaseBadge.textContent =
    session.phase === 'break' ? 'Break' : session.pausedRemainingMs !== null ? 'Paused' : 'Studying';
  phaseBadge.classList.toggle('break', session.phase === 'break');
  activeGoal.textContent = session.goal ? session.goal : 'Staying focused';
  pauseBtn.textContent = session.pausedRemainingMs !== null ? 'Resume' : 'Pause';

  updateClock();
  if (tickTimer === null) {
    tickTimer = window.setInterval(updateClock, 1000);
  }
}

async function refresh(): Promise<void> {
  try {
    snapshot = await send<PurrBapSnapshot>({ type: 'GET_SNAPSHOT' });
    render();
  } catch {
    headerStatus.textContent = 'Disconnected';
    showHomeFeedback('Could not load companion state. Reopen the popup.');
  }
}

navTabs.forEach((btn, idx) => {
  btn.addEventListener('click', () => switchTab((btn.dataset.tab as 'home' | 'play' | 'focus' | 'companion') || 'home'));
  btn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextIdx = (idx + (e.key === 'ArrowRight' ? 1 : -1) + navTabs.length) % navTabs.length;
      const target = navTabs[nextIdx];
      target.focus();
      switchTab((target.dataset.tab as 'home' | 'play' | 'focus' | 'companion') || 'home');
    }
  });
});

function popupSfxEnabled(): boolean {
  const s = snapshot?.settings;
  if (!s || !s.soundEnabled || s.quietMode) return false;
  setSfxVolume(s.sfxVolume ?? 0.85);
  return true;
}

function playFallbackPopupSound(action: string): void {
  if (!popupSfxEnabled()) return;
  if (action === 'pet') {
    playPurr(true);
    window.setTimeout(() => playMeowPair(true), 180);
  } else if (action === 'feed') {
    playSnackCrunch(true);
  } else if (action === 'yarn' || action === 'butterfly' || action === 'feather') {
    playYarnPop(true);
  } else if (action === 'highfive') {
    window.setTimeout(() => playHighFive(true), 120);
  } else if (action === 'peekaboo') {
    window.setTimeout(() => playWarningChirp(true), 600);
  } else if (action === 'bubbles') {
    playBubblePop(true);
  } else if (action === 'playfight') {
    playMeow(true, 'angry', 0.9);
    window.setTimeout(() => playSoftBap(true), 360);
    window.setTimeout(() => playMeow(true, 'angry', 1.2), 480);
  }
}

homePetBtn.addEventListener('click', async () => {
  unlockAudio(popupSfxEnabled());
  const res = await send<{ ok: boolean; earnedTreat?: boolean; tabSoundRunning?: boolean }>({ type: 'TRIGGER_OVERLAY_ACTION', action: 'pet' });
  if (!res?.tabSoundRunning) playFallbackPopupSound('pet');
  const line = pickCompanionLine('petted', snapshot?.settings.companionLang ?? 'en', snapshot?.settings.catName ?? '');
  showHomeFeedback(res?.earnedTreat ? `${line} (+1 treat)` : line);
  await refresh();
});

homeFeedBtn.addEventListener('click', async () => {
  unlockAudio(popupSfxEnabled());
  const res = await send<{ ok: boolean; gourmet?: boolean; tabSoundRunning?: boolean }>({ type: 'TRIGGER_OVERLAY_ACTION', action: 'feed' });
  if (!res?.tabSoundRunning) playFallbackPopupSound('feed');
  const line = pickCompanionLine('fed', snapshot?.settings.companionLang ?? 'en', snapshot?.settings.catName ?? '');
  showHomeFeedback(res?.gourmet ? `${line} (+6 bond XP)` : `${line} (+2 bond XP)`);
  await refresh();
});

homeOpenPlayBtn.addEventListener('click', () => switchTab('play'));

playLaunchToyBtn.addEventListener('click', async () => {
  unlockAudio(popupSfxEnabled());
  const res = await send<{ ok: boolean; earnedTreat?: boolean; tabSoundRunning?: boolean }>({ type: 'TRIGGER_OVERLAY_ACTION', action: selectedToy });
  if (!res?.tabSoundRunning) playFallbackPopupSound(selectedToy);
  const line = pickCompanionLine('hangout', snapshot?.settings.companionLang ?? 'en', snapshot?.settings.catName ?? '');
  showHomeFeedback(res?.earnedTreat ? `${line} (+1 treat)` : line);
  await refresh();
});

playFightBtn.addEventListener('click', async () => {
  unlockAudio(popupSfxEnabled());
  const res = await send<{ ok: boolean; tabSoundRunning?: boolean }>({ type: 'TRIGGER_OVERLAY_ACTION', action: 'playfight' });
  if (!res?.tabSoundRunning) playFallbackPopupSound('playfight');
  showHomeFeedback('Play fight started on your active tab.');
});

homeBreatheBtn.addEventListener('click', async () => {
  await send({ type: 'TRIGGER_OVERLAY_ACTION', action: 'breathe' });
  showHomeFeedback('Breathing together on your active tab.');
});

playHighfiveBtn.addEventListener('click', async () => {
  unlockAudio(popupSfxEnabled());
  const res = await send<{ ok: boolean; tabSoundRunning?: boolean }>({ type: 'TRIGGER_OVERLAY_ACTION', action: 'highfive' });
  if (!res?.tabSoundRunning) playFallbackPopupSound('highfive');
  showHomeFeedback('Tap the raised paw on your active tab!');
  await refresh();
});

playPeekabooBtn.addEventListener('click', async () => {
  unlockAudio(popupSfxEnabled());
  const res = await send<{ ok: boolean; tabSoundRunning?: boolean }>({ type: 'TRIGGER_OVERLAY_ACTION', action: 'peekaboo' });
  if (!res?.tabSoundRunning) playFallbackPopupSound('peekaboo');
  showHomeFeedback('Peekaboo started on your active tab.');
  await refresh();
});

playBubblesBtn.addEventListener('click', async () => {
  unlockAudio(popupSfxEnabled());
  const res = await send<{ ok: boolean; tabSoundRunning?: boolean }>({ type: 'TRIGGER_OVERLAY_ACTION', action: 'bubbles' });
  if (!res?.tabSoundRunning) playFallbackPopupSound('bubbles');
  showHomeFeedback('Pop the floating bubbles on your active tab.');
  await refresh();
});

for (const btn of feelingBtns) {
  btn.addEventListener('click', async () => {
    const feeling = btn.dataset.feeling as UserFeeling;
    await send({ type: 'SET_FEELING', feeling });
    showHomeFeedback(getFeelingLine(feeling, snapshot?.settings.companionLang ?? 'en'));
    await refresh();
  });
}

winToggleBtn.addEventListener('click', () => {
  editingWinIndex = null;
  winInput.value = '';
  winForm.classList.toggle('hidden');
  if (!winForm.classList.contains('hidden')) winInput.focus();
});

winForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = winInput.value.trim();
  if (!text) return;
  if (editingWinIndex !== null) {
    await send({ type: 'UPDATE_SMALL_WIN', index: editingWinIndex, text });
    showHomeFeedback('Updated your small win.');
  } else {
    await send({ type: 'ADD_SMALL_WIN', text });
    showHomeFeedback('Saved to your win jar (+2 bond XP).');
  }
  editingWinIndex = null;
  winInput.value = '';
  winForm.classList.add('hidden');
  await refresh();
});

winDrawBtn.addEventListener('click', async () => {
  const res = await send<{ ok: boolean; win?: string | null }>({ type: 'DRAW_SMALL_WIN' });
  if (!res?.win) {
    showHomeFeedback('Add a small win first whenever something goes well.');
    return;
  }
  showHomeFeedback(`Past win: "${res.win}"`);
});

for (const btn of [...toyBtns, ...playToyBtns]) {
  btn.addEventListener('click', async () => {
    const toy = (btn.dataset.toy as ToyType) || 'yarn';
    selectedToy = toy;
    await send({ type: 'SET_TOY', toy });
    await refresh();
  });
}

popupPartnerToggle.addEventListener('change', async () => {
  await send({ type: 'UPDATE_SETTINGS', patch: { partnerCatEnabled: popupPartnerToggle.checked } });
  await refresh();
});

async function setShowRoomOnPages(enabled: boolean): Promise<void> {
  if (snapshot) snapshot.settings.showRoomOnPages = enabled;
  roomToggle.checked = enabled;
  popupRoomToggle.checked = enabled;
  await send({ type: 'UPDATE_SETTINGS', patch: { showRoomOnPages: enabled } });
  showHomeFeedback(enabled ? 'Mini room shown on web pages.' : 'Mini room hidden on web pages.');
}

popupRoomToggle.addEventListener('change', () => {
  void setShowRoomOnPages(popupRoomToggle.checked);
});

homeQuickFocusBtn.addEventListener('click', async () => {
  await send({
    type: 'START_SESSION',
    goal: '',
    durationMinutes: snapshot?.settings.defaultDurationMinutes ?? 25,
    breakMinutes: snapshot?.settings.defaultBreakMinutes ?? 5
  });
  await refresh();
  switchTab('focus');
});

homeOpenFocusBtn.addEventListener('click', () => switchTab('focus'));

jumpCompanionBtn.addEventListener('click', () => switchTab('companion'));
openWardrobeLink.addEventListener('click', () => chrome.runtime.openOptionsPage());
openFocusTabBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/newtab.html') });
});
openOptionsBtn.addEventListener('click', () => chrome.runtime.openOptionsPage());

for (const btn of presetBtns) {
  btn.addEventListener('click', () => {
    durationInput.value = btn.dataset.dur || '50';
    breakInput.value = btn.dataset.brk || '10';
    renderPresets();
  });
}

durationInput.addEventListener('input', renderPresets);

suggestGoalBtn.addEventListener('click', () => {
  if (!snapshot?.suggestedGoal) return;
  goalInput.value = snapshot.suggestedGoal;
  suggestGoalBtn.classList.add('hidden');
});

for (const btn of strictnessBtns) {
  btn.addEventListener('click', async () => {
    const level = (btn.dataset.level as StrictnessLevel) || 'balanced';
    selectedStrictness = level;
    renderStrictness();
    await send({ type: 'UPDATE_SETTINGS', patch: { strictness: level } });
  });
}

for (const btn of interventionBtns) {
  btn.addEventListener('click', async () => {
    selectedIntervention = (btn.dataset.style as InterventionStyle) === 'gentle' ? 'gentle' : 'swat';
    if (snapshot) snapshot.settings.interventionStyle = selectedIntervention;
    renderStrictness();
    await send({ type: 'UPDATE_SETTINGS', patch: { interventionStyle: selectedIntervention } });
  });
}

for (const btn of breedBtns) {
  btn.addEventListener('click', async () => {
    selectedBreed = (btn.dataset.breed as CatBreed) || 'calico';
    renderCatViews();
    await send({ type: 'UPDATE_SETTINGS', patch: { catBreed: selectedBreed } });
  });
}

for (const btn of personaBtns) {
  btn.addEventListener('click', async () => {
    selectedPersona = (btn.dataset.persona as CatPersona) || 'female';
    renderCatViews();
    await send({ type: 'UPDATE_SETTINGS', patch: { catPersona: selectedPersona } });
  });
}

for (const btn of langBtns) {
  btn.addEventListener('click', async () => {
    const lang = (btn.dataset.lang as CompanionLang) || 'en';
    if (snapshot) snapshot.settings.companionLang = lang;
    renderCatViews();
    await send({ type: 'UPDATE_SETTINGS', patch: { companionLang: lang } });
  });
}

popupCatName.addEventListener('change', async () => {
  const clean = popupCatName.value.trim().slice(0, 24);
  if (snapshot) snapshot.settings.catName = clean;
  renderCatViews();
  await send({ type: 'UPDATE_SETTINGS', patch: { catName: clean } });
});



startBtn.addEventListener('click', async () => {
  const goal = goalInput.value.trim();
  const durationMinutes = Number(durationInput.value) || 50;
  const breakMinutes = Number(breakInput.value) || 10;
  await send({ type: 'START_SESSION', goal, durationMinutes, breakMinutes });
  await refresh();
});

pauseBtn.addEventListener('click', async () => {
  if (!snapshot) return;
  await send({ type: snapshot.session.pausedRemainingMs !== null ? 'RESUME_SESSION' : 'PAUSE_SESSION' });
  await refresh();
});

stopBtn.addEventListener('click', async () => {
  if (!snapshot) return;
  const policy = getEarlyExitPolicy(
    snapshot.session.phase,
    snapshot.settings.strictness,
    snapshot.session.goal
  );

  if (!policy.requireConfirm) {
    await send({ type: 'STOP_SESSION' });
    resetExitGuard();
    await refresh();
    return;
  }

  // Show strictness-based early-exit guard with disappointed cat
  activeBtnRow.classList.add('hidden');
  exitGuard.classList.remove('hidden');
  exitCatPreview.innerHTML = buildCatSvg(selectedBreed, selectedPersona, {
    width: 46,
    height: 42,
    interactive: false,
    accessory: selectedAccessory
  });

  const remMs =
    snapshot.session.pausedRemainingMs !== null
      ? snapshot.session.pausedRemainingMs
      : snapshot.session.endsAt !== null
        ? snapshot.session.endsAt - Date.now()
        : 0;
  const remMin = Math.max(1, Math.ceil(remMs / 60000));
  exitMessage.textContent = `${remMin}m left. You lose 10 treats if you quit early.`;

  exitRequireTyping = policy.requireTyping;
  exitExpectedPhrase = policy.expectedPhrase;
  exitRemainingSec = policy.cooldownSeconds;

  if (exitRequireTyping) {
    exitConfirmInput.classList.remove('hidden');
    exitConfirmInput.placeholder = `Type "${exitExpectedPhrase}" to confirm`;
    exitConfirmInput.value = '';
    exitConfirmInput.focus();
  } else {
    exitConfirmInput.classList.add('hidden');
  }

  syncExitButtonState();
  if (exitCooldownTimer !== null) clearInterval(exitCooldownTimer);
  exitCooldownTimer = window.setInterval(() => {
    exitRemainingSec = Math.max(0, exitRemainingSec - 1);
    syncExitButtonState();
    if (exitRemainingSec === 0 && exitCooldownTimer !== null) {
      clearInterval(exitCooldownTimer);
      exitCooldownTimer = null;
    }
  }, 1000);
});

exitKeepBtn.addEventListener('click', resetExitGuard);
exitConfirmInput.addEventListener('input', syncExitButtonState);

exitConfirmBtn.addEventListener('click', async () => {
  if (exitConfirmBtn.disabled) return;
  await send({ type: 'STOP_SESSION' });
  resetExitGuard();
  await refresh();
});

openAllParkedBtn.addEventListener('click', async () => {
  await send({ type: 'OPEN_ALL_PARKED_TABS' });
  await refresh();
});

clearParkedBtn.addEventListener('click', async () => {
  await send({ type: 'CLEAR_PARKED_TABS' });
  await refresh();
});

soundToggle.addEventListener('change', async () => {
  await send({ type: 'UPDATE_SETTINGS', patch: { soundEnabled: soundToggle.checked } });
});

quietToggle.addEventListener('change', async () => {
  await send({ type: 'UPDATE_SETTINGS', patch: { quietMode: quietToggle.checked } });
  showHomeFeedback(quietToggle.checked ? 'Quiet mode on (all audio muted).' : 'Quiet mode off.');
});

lensToggle.addEventListener('change', async () => {
  await send({ type: 'UPDATE_SETTINGS', patch: { focusLensEnabled: lensToggle.checked } });
});

roomToggle.addEventListener('change', () => {
  void setShowRoomOnPages(roomToggle.checked);
});

pauseCompanionBtn.addEventListener('click', async () => {
  if (!snapshot) return;
  const nextPaused = !snapshot.settings.companionPaused;
  await send({ type: 'UPDATE_SETTINGS', patch: { companionPaused: nextPaused } });
  await refresh();
  showHomeFeedback(nextPaused ? 'PurrBap snoozed (hidden & muted).' : 'PurrBap is back.');
});

refresh();
