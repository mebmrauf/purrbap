import { earlyExitPhraseMatches, getEarlyExitPolicy } from '../background/state-machine';
import { CAT_BREEDS, CAT_PERSONAS, buildCatSvg } from '../shared/cat-profiles';
import { getBondInfo, getCareMoodLabel, getDayGreeting, pickCompanionLine } from '../shared/companion';
import { ACCESSORY_COSTS } from '../shared/constants';
import type {
  CatAccessory,
  CatBreed,
  CatPersona,
  CompanionLang,
  PurrBapSnapshot,
  RuntimeRequest,
  SoundscapeType,
  StrictnessLevel
} from '../shared/types';

function send<T = unknown>(msg: RuntimeRequest): Promise<T> {
  return chrome.runtime.sendMessage(msg) as Promise<T>;
}

function formatClock(ms: number): string {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const STRICTNESS_HINTS: Record<StrictnessLevel, string> = {
  chill: 'Gentle 9s warning',
  balanced: 'Warn first, bap on repeat',
  strict: 'Instant bap on distractions'
};

const RING_CIRCUMFERENCE = 2 * Math.PI * 43;
const ACCESSORY_LIST: CatAccessory[] = ['none', 'scarf', 'headphones', 'beret', 'sunglasses', 'gradcap'];

const headerStatus = document.getElementById('header-status')!;
const treatCount = document.getElementById('treat-count')!;
const openFocusTabBtn = document.getElementById('open-focus-tab')!;
const openOptionsBtn = document.getElementById('open-options')!;
const openWardrobeLink = document.getElementById('open-wardrobe-link')!;
const jumpCompanionBtn = document.getElementById('jump-companion')!;

const navTabs = Array.from(document.querySelectorAll('.nav-tab')) as HTMLButtonElement[];
const panelHome = document.getElementById('panel-home')!;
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
const homeYarnBtn = document.getElementById('home-yarn-btn')!;
const homeCheerBtn = document.getElementById('home-cheer-btn')!;
const homeFeedback = document.getElementById('home-feedback')!;
const homeFocusTitle = document.getElementById('home-focus-title')!;
const homeFocusSub = document.getElementById('home-focus-sub')!;
const homeQuickFocusBtn = document.getElementById('home-quick-focus-btn')!;
const homeOpenFocusBtn = document.getElementById('home-open-focus-btn')!;
const homeStatStreak = document.getElementById('home-stat-streak')!;
const homeStatBond = document.getElementById('home-stat-bond')!;
const homeStatFocus = document.getElementById('home-stat-focus')!;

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

const soundSelect = document.getElementById('soundscape-select') as HTMLSelectElement;
const soundVol = document.getElementById('sound-vol') as HTMLInputElement;
const openSoundSettingsBtn = document.getElementById('open-sound-settings')!;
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
const popupCatName = document.getElementById('popup-cat-name') as HTMLInputElement;
const popupBondLabel = document.getElementById('popup-bond-label')!;
const accRow = document.getElementById('popup-acc-row')!;

const soundToggle = document.getElementById('sound-toggle') as HTMLInputElement;
const lensToggle = document.getElementById('lens-toggle') as HTMLInputElement;
const aiPill = document.getElementById('ai-pill')!;
const aiPillText = document.getElementById('ai-pill-text')!;

let snapshot: PurrBapSnapshot | null = null;
let selectedStrictness: StrictnessLevel = 'balanced';
let selectedBreed: CatBreed = 'calico';
let selectedPersona: CatPersona = 'female';
let selectedAccessory: CatAccessory = 'none';
let selectedSound: SoundscapeType = 'off';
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

function switchTab(tab: 'home' | 'focus' | 'companion'): void {
  for (const btn of navTabs) {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  }
  panelHome.classList.toggle('hidden', tab !== 'home');
  panelFocus.classList.toggle('hidden', tab !== 'focus');
  panelCompanion.classList.toggle('hidden', tab !== 'companion');
}

let homeFeedbackTimer: number | null = null;
function showHomeFeedback(text: string): void {
  homeFeedback.textContent = text;
  homeFeedback.classList.remove('hidden');
  if (homeFeedbackTimer !== null) clearTimeout(homeFeedbackTimer);
  homeFeedbackTimer = window.setTimeout(() => homeFeedback.classList.add('hidden'), 2400);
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
  homeStatStreak.textContent = `${streak}d`;
  homeStatBond.textContent = `Lv ${bond.level}`;
  homeStatFocus.textContent = `${snapshot?.stats.focusMinutes ?? 0}m`;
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
  for (const btn of langBtns) btn.classList.toggle('active', btn.dataset.lang === activeLang);

  miniCatPreview.innerHTML = buildCatSvg(selectedBreed, selectedPersona, {
    width: 48,
    height: 44,
    interactive: false,
    accessory: selectedAccessory
  });
  miniCatName.textContent = title;
  miniCatSub.textContent = breed.vibe;

  for (const btn of breedBtns) btn.classList.toggle('active', btn.dataset.breed === selectedBreed);
  for (const btn of personaBtns) btn.classList.toggle('active', btn.dataset.persona === selectedPersona);

  catPreview.innerHTML = buildCatSvg(selectedBreed, selectedPersona, {
    width: 92,
    height: 84,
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
    const shortName = ACCESSORY_COSTS[id].label.replace('Study ', '').replace('Cozy ', '').replace('Scholar ', '').replace('Cool ', '');
    return `<button type="button" class="${active}${locked}" data-acc="${id}" title="${escapeHtml(isUnlocked ? ACCESSORY_COSTS[id].label : `${ACCESSORY_COSTS[id].cost} treats`)}">${escapeHtml(shortName)}</button>`;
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

function renderStrictness(): void {
  for (const btn of strictnessBtns) btn.classList.toggle('active', btn.dataset.level === selectedStrictness);
  strictnessHint.textContent = STRICTNESS_HINTS[selectedStrictness];
}

function renderSoundscape(): void {
  soundSelect.value = selectedSound;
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
  selectedBreed = settings.catBreed;
  selectedPersona = settings.catPersona;
  selectedAccessory = settings.catAccessory;
  selectedSound = settings.soundscape;

  treatCount.textContent = String(habit.treats);
  statBaps.textContent = String(stats.tabsBapped);
  statFocus.textContent = `${stats.focusMinutes}m`;
  statPasses.textContent = String(stats.excusesGranted);

  soundToggle.checked = settings.soundEnabled;
  lensToggle.checked = settings.focusLensEnabled;
  soundVol.value = String(settings.soundscapeVolume);

  renderStrictness();
  renderCatViews();
  renderSoundscape();
  renderQueue();

  if (snapshot.geminiNanoAvailable && settings.geminiNanoEnabled) {
    aiPillText.textContent = 'Gemini Nano ready';
    aiPill.classList.add('ready');
  } else if (settings.semanticAi.downloaded && settings.semanticAi.enabled) {
    aiPillText.textContent = settings.semanticAi.status === 'ready' ? 'Local AI ready' : 'Local AI standby';
    aiPill.classList.add('ready');
  } else {
    aiPillText.textContent = 'Local rules';
    aiPill.classList.remove('ready');
  }

  if (session.phase === 'idle') {
    resetExitGuard();
    headerStatus.textContent = settings.showWhenIdle ? 'Hanging out' : 'Companion paused';
    homeFocusTitle.textContent = 'Need Focus Mode?';
    homeFocusSub.textContent = 'Optional timer and distraction swatting.';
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

  headerStatus.textContent =
    session.phase === 'break'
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
  snapshot = await send<PurrBapSnapshot>({ type: 'GET_SNAPSHOT' });
  render();
}

for (const btn of navTabs) {
  btn.addEventListener('click', () => switchTab((btn.dataset.tab as 'home' | 'focus' | 'companion') || 'home'));
}

homePetBtn.addEventListener('click', async () => {
  const res = await send<{ ok: boolean; earnedTreat?: boolean }>({ type: 'TRIGGER_OVERLAY_ACTION', action: 'pet' });
  const line = pickCompanionLine('petted', snapshot?.settings.companionLang ?? 'en', snapshot?.settings.catName ?? '');
  showHomeFeedback(res?.earnedTreat ? `${line} (+1 treat)` : line);
  await refresh();
});

homeFeedBtn.addEventListener('click', async () => {
  const res = await send<{ ok: boolean; gourmet?: boolean }>({ type: 'TRIGGER_OVERLAY_ACTION', action: 'feed' });
  const line = pickCompanionLine('fed', snapshot?.settings.companionLang ?? 'en', snapshot?.settings.catName ?? '');
  showHomeFeedback(res?.gourmet ? `${line} (+6 bond XP)` : `${line} (+2 bond XP)`);
  await refresh();
});

homeYarnBtn.addEventListener('click', async () => {
  const res = await send<{ ok: boolean; earnedTreat?: boolean }>({ type: 'TRIGGER_OVERLAY_ACTION', action: 'yarn' });
  const line = pickCompanionLine('hangout', snapshot?.settings.companionLang ?? 'en', snapshot?.settings.catName ?? '');
  showHomeFeedback(res?.earnedTreat ? `${line} (+1 treat)` : line);
  await refresh();
});

homeCheerBtn.addEventListener('click', async () => {
  await send({ type: 'TRIGGER_OVERLAY_ACTION', action: 'cheer' });
  showHomeFeedback(pickCompanionLine('cheers', snapshot?.settings.companionLang ?? 'en', snapshot?.settings.catName ?? ''));
});

homeQuickFocusBtn.addEventListener('click', async () => {
  await send({
    type: 'START_SESSION',
    goal: '',
    durationMinutes: 25,
    breakMinutes: 5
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

openSoundSettingsBtn.addEventListener('click', () => chrome.runtime.openOptionsPage());

soundSelect.addEventListener('change', async () => {
  selectedSound = (soundSelect.value as SoundscapeType) || 'off';
  renderSoundscape();
  await send({
    type: 'SET_SOUNDSCAPE',
    soundscape: selectedSound,
    volume: Number(soundVol.value)
  });
});

soundVol.addEventListener('input', () => {
  if (selectedSound === 'off') return;
  void send({
    type: 'SET_SOUNDSCAPE',
    soundscape: selectedSound,
    volume: Number(soundVol.value)
  });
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

lensToggle.addEventListener('change', async () => {
  await send({ type: 'UPDATE_SETTINGS', patch: { focusLensEnabled: lensToggle.checked } });
});

refresh();
