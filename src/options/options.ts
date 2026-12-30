import { playKeyTap } from '../content/sound';
import { BREED_LIST, CAT_BREEDS, CAT_PERSONAS, PERSONA_LIST, buildCatSvg } from '../shared/cat-profiles';
import { buildWhiskerLetter, getBondInfo } from '../shared/companion';
import { ACCESSORY_COSTS } from '../shared/constants';
import { escapeHtml } from '../shared/format';
import { normalizeHost } from '../shared/hash';
import { ROOM_PROPS, ROOM_PROP_LIST, ROOM_THEMES, ROOM_THEME_LIST, buildRoomDioramaSvg } from '../shared/room-themes';
import { buildStickerSvg, getStickerStatuses } from '../shared/stickers';
import type { CatAccessory, CatBreed, CatPersona, CompanionLang, HabitData, InterventionStyle, PurrBapSnapshot, RoomProp, RoomTheme, RuntimeRequest, SearchEngine, Settings, SoundscapeType, TypingSoundStyle } from '../shared/types';

function send<T = unknown>(msg: RuntimeRequest): Promise<T> {
  return chrome.runtime.sendMessage(msg) as Promise<T>;
}

const savedPill = document.getElementById('saved-pill')!;
const toastEl = document.getElementById('toast')!;
const allowHosts = document.getElementById('allow-hosts') as HTMLTextAreaElement;
const blockHosts = document.getElementById('block-hosts') as HTMLTextAreaElement;
const defaultDuration = document.getElementById('default-duration') as HTMLInputElement;
const defaultBreak = document.getElementById('default-break') as HTMLInputElement;
const excuseMinutes = document.getElementById('excuse-minutes') as HTMLInputElement;
const searchEngineSelect = document.getElementById('search-engine-select') as HTMLSelectElement;
const interventionStyleSelect = document.getElementById('intervention-style-select') as HTMLSelectElement;
const soundEnabled = document.getElementById('sound-enabled') as HTMLInputElement;
const quietMode = document.getElementById('quiet-mode') as HTMLInputElement;
const sfxVol = document.getElementById('sfx-vol') as HTMLInputElement;
const typingSoundSelect = document.getElementById('typing-sound-select') as HTMLSelectElement;
const previewTypingBtn = document.getElementById('preview-typing-btn')!;
const soundscapeSelect = document.getElementById('soundscape-select') as HTMLSelectElement;
const soundscapeVol = document.getElementById('soundscape-vol') as HTMLInputElement;
const respectPinned = document.getElementById('respect-pinned') as HTMLInputElement;
const showIdle = document.getElementById('show-idle') as HTMLInputElement;
const wellnessNudges = document.getElementById('wellness-nudges') as HTMLInputElement;
const partnerCat = document.getElementById('partner-cat') as HTMLInputElement;
const roamingCat = document.getElementById('roaming-cat') as HTMLInputElement;
const autoPauseBlur = document.getElementById('auto-pause-blur') as HTMLInputElement;
const catNameInput = document.getElementById('cat-name-input') as HTMLInputElement;
const companionLangSelect = document.getElementById('companion-lang-select') as HTMLSelectElement;
const saveBtn = document.getElementById('save-btn')!;
const resetStatsBtn = document.getElementById('reset-stats-btn')!;
const topHosts = document.getElementById('top-hosts')!;

const lowMemWarning = document.getElementById('low-mem-warning')!;
const aiStatusBadge = document.getElementById('ai-status-badge')!;
const aiStatusDetail = document.getElementById('ai-status-detail')!;
const progressTrack = document.getElementById('progress-track')!;
const progressBar = document.getElementById('progress-bar')!;
const downloadAiBtn = document.getElementById('download-ai-btn') as HTMLButtonElement;
const deleteAiBtn = document.getElementById('delete-ai-btn')!;
const enableAiWrap = document.getElementById('enable-ai-wrap')!;
const enableAiToggle = document.getElementById('enable-ai-toggle') as HTMLInputElement;
const aiTestBox = document.getElementById('ai-test-box')!;
const testGoal = document.getElementById('test-goal') as HTMLInputElement;
const testTitle = document.getElementById('test-title') as HTMLInputElement;
const testAiBtn = document.getElementById('test-ai-btn')!;
const testResult = document.getElementById('test-result')!;
const personaPicker = document.getElementById('persona-picker')!;
const breedPicker = document.getElementById('breed-picker')!;
const wardrobePicker = document.getElementById('wardrobe-picker')!;
const roomPreviewBox = document.getElementById('room-preview-box')!;
const roomThemePicker = document.getElementById('room-theme-picker')!;
const roomPropsPicker = document.getElementById('room-props-picker')!;
const showRoomOnPages = document.getElementById('show-room-on-pages') as HTMLInputElement;
const optionsTreats = document.getElementById('options-treats')!;
const optionsStickerCount = document.getElementById('options-sticker-count')!;
const optionsStickerGrid = document.getElementById('options-sticker-grid')!;
const wardrobeMsg = document.getElementById('wardrobe-msg')!;
const nanoStatusText = document.getElementById('nano-status-text')!;
const geminiNanoToggle = document.getElementById('gemini-nano-toggle') as HTMLInputElement;
const focusLensToggle = document.getElementById('focus-lens-toggle') as HTMLInputElement;
const driftHeatmap = document.getElementById('drift-heatmap')!;
const heatmapInsight = document.getElementById('heatmap-insight')!;
const whiskerLetterText = document.getElementById('whisker-letter-text')!;
const askGiftBtn = document.getElementById('ask-gift-btn')!;
const openFocusTabBtn = document.getElementById('open-focus-tab-btn')!;
const copyFocusTabBtn = document.getElementById('copy-focus-tab-btn')!;
const exportBackupBtn = document.getElementById('export-backup-btn')!;
const importBackupBtn = document.getElementById('import-backup-btn')!;
const importBackupFile = document.getElementById('import-backup-file') as HTMLInputElement;
const focusTabMsg = document.getElementById('focus-tab-msg')!;

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ACCESSORY_LIST: CatAccessory[] = ['none', 'scarf', 'headphones', 'beret', 'sunglasses', 'gradcap'];

let currentSettings: Settings | null = null;
let currentHabit: HabitData | null = null;
let pollTimer: number | null = null;

const CHECK_ICON = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="3.5 8.5 6.5 11.5 12.5 5"/></svg>`;
const LOCK_ICON = `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7" width="9" height="6.5" rx="1.6"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>`;

function renderRoomStudio(settings: Settings): void {
  const theme = settings.roomTheme ?? 'study';
  const props = settings.roomProps ?? ['window', 'plant', 'lamp', 'rug'];
  const prof = ROOM_THEMES[theme] ?? ROOM_THEMES.study;
  roomPreviewBox.style.background = `radial-gradient(circle at 50% 35%, ${prof.bgTop}, ${prof.bgBottom})`;
  roomPreviewBox.innerHTML = buildRoomDioramaSvg(theme, props);

  roomThemePicker.innerHTML = ROOM_THEME_LIST.map((id) => {
    const t = ROOM_THEMES[id];
    const active = id === theme;
    return `<button type="button" class="room-theme-btn${active ? ' active' : ''}" aria-pressed="${active}" data-room-theme="${id}">
      <span class="room-swatch" style="background:${t.wallColor};border-color:${t.accent};"></span>
      <span>${escapeHtml(t.name)}</span>
    </button>`;
  }).join('');

  roomThemePicker.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!currentSettings) return;
      const nextTheme = (btn as HTMLButtonElement).dataset.roomTheme as RoomTheme;
      currentSettings.roomTheme = nextTheme;
      renderRoomStudio(currentSettings);
      await patchSettings({ roomTheme: nextTheme }, `Room theme: ${ROOM_THEMES[nextTheme].name}`);
    });
  });

  roomPropsPicker.innerHTML = ROOM_PROP_LIST.map((id) => {
    const checked = props.includes(id) ? ' checked' : '';
    return `<label class="toggle"><input type="checkbox" data-room-prop="${id}"${checked}/><span>${escapeHtml(ROOM_PROPS[id].label)}</span></label>`;
  }).join('');

  roomPropsPicker.querySelectorAll('input[type="checkbox"]').forEach((input) => {
    input.addEventListener('change', async () => {
      if (!currentSettings) return;
      const propId = (input as HTMLInputElement).dataset.roomProp as RoomProp;
      const nextSet = new Set<RoomProp>(currentSettings.roomProps ?? ['window', 'plant', 'lamp', 'rug']);
      if ((input as HTMLInputElement).checked) nextSet.add(propId);
      else nextSet.delete(propId);
      const nextProps = Array.from(nextSet);
      currentSettings.roomProps = nextProps;
      renderRoomStudio(currentSettings);
      await patchSettings({ roomProps: nextProps }, 'Room props updated');
    });
  });
}

function renderWardrobe(settings: Settings, habit: HabitData): void {
  const bond = getBondInfo(habit.bondXp);
  optionsTreats.textContent = `${habit.treats} treats | Lv ${bond.level} ${bond.title}`;
  wardrobePicker.innerHTML = ACCESSORY_LIST.map((id) => {
    const spec = ACCESSORY_COSTS[id];
    const unlocked = habit.unlockedAccessories.includes(id);
    const active = settings.catAccessory === id;
    const classes = `wardrobe-btn${active ? ' active' : ''}${unlocked ? '' : ' locked'}`;
    const badge = active ? CHECK_ICON : unlocked ? '' : LOCK_ICON;
    const meta = active ? 'Equipped' : unlocked ? spec.desc : `${spec.cost} treats`;
    return `
      <button type="button" class="${classes}" data-acc="${id}">
        <span class="wardrobe-top">
          <span class="wardrobe-name">${escapeHtml(spec.label)}</span>
          ${badge ? `<span class="card-badge">${badge}</span>` : ''}
        </span>
        <span class="wardrobe-meta">${escapeHtml(meta)}</span>
      </button>
    `;
  }).join('');

  wardrobePicker.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const accessory = (btn as HTMLButtonElement).dataset.acc as CatAccessory;
      const res = await send<{ ok: boolean; error?: string; habit?: HabitData; settings?: Settings }>({
        type: 'UNLOCK_ACCESSORY',
        accessory
      });
      if (!res.ok) {
        wardrobeMsg.textContent = res.error || 'Not enough treats yet.';
        return;
      }
      if (res.habit) currentHabit = res.habit;
      if (res.settings) currentSettings = res.settings;
      if (currentSettings && currentHabit) {
        renderCatStudio(currentSettings);
        renderWardrobe(currentSettings, currentHabit);
      }
      wardrobeMsg.textContent = `Updated accessory to ${ACCESSORY_COSTS[accessory].label}.`;
      flashSaved(`Accessory: ${ACCESSORY_COSTS[accessory].label}`);
    });
  });
}

function renderHeatmap(habit: HabitData): void {
  let maxVal = 0;
  let peakDay = -1;
  let peakHour = -1;
  for (let d = 0; d < 7; d++) {
    for (let h = 0; h < 24; h++) {
      const v = habit.hourlyDrifts[d]?.[h] ?? 0;
      if (v > maxVal) {
        maxVal = v;
        peakDay = d;
        peakHour = h;
      }
    }
  }

  if (maxVal === 0) {
    heatmapInsight.textContent = 'No distraction drifts logged yet. PurrBap will highlight peak hours here.';
  } else {
    const hourStr = `${String(peakHour).padStart(2, '0')}:00`;
    heatmapInsight.textContent = `Peak distraction window: ${DAY_LABELS[peakDay]} around ${hourStr} (${maxVal} drifts).`;
  }

  const headerRow = `<div class="heatmap-row" aria-hidden="true"><span class="heatmap-lbl"></span>${Array.from(
    { length: 24 },
    (_, h) => `<span class="heatmap-hour">${h % 3 === 0 ? String(h).padStart(2, '0') : ''}</span>`
  ).join('')}</div>`;
  driftHeatmap.innerHTML = headerRow + DAY_LABELS.map((label, d) => {
    const cells = Array.from({ length: 24 }, (_, h) => {
      const v = Number(habit.hourlyDrifts[d]?.[h] ?? 0) || 0;
      const ratio = maxVal > 0 ? v / maxVal : 0;
      const lvl = v === 0 ? '' : ratio > 0.75 ? ' l4' : ratio > 0.5 ? ' l3' : ratio > 0.25 ? ' l2' : ' l1';
      const tip = `${label} ${String(h).padStart(2, '0')}:00 - ${v} drifts`;
      return `<div class="heat-cell${lvl}" role="img" aria-label="${escapeHtml(tip)}" title="${escapeHtml(tip)}"></div>`;
    }).join('');
    return `<div class="heatmap-row"><span class="heatmap-lbl">${label}</span>${cells}</div>`;
  }).join('');
}

function renderCatStudio(settings: Settings): void {
  personaPicker.innerHTML = PERSONA_LIST.map((id) => {
    const p = CAT_PERSONAS[id];
    const isActive = settings.catPersona === id;
    return `
      <button type="button" class="persona-card${isActive ? ' active' : ''}" data-persona="${id}">
        <span class="persona-top">
          <span class="persona-title-wrap">
            <span class="persona-dot" style="background:${p.neckColor};"></span>
            <span class="persona-name">${escapeHtml(p.name)}</span>
          </span>
          ${isActive ? `<span class="card-badge">${CHECK_ICON}</span>` : ''}
        </span>
        <span class="persona-desc">${escapeHtml(p.vibe)}</span>
      </button>
    `;
  }).join('');

  breedPicker.innerHTML = BREED_LIST.map((id) => {
    const b = CAT_BREEDS[id];
    const isActive = settings.catBreed === id;
    return `
      <button type="button" class="breed-card${isActive ? ' active' : ''}" data-breed="${id}">
        ${isActive ? `<span class="breed-check">${CHECK_ICON}</span>` : ''}
        <span class="breed-stage">
          ${buildCatSvg(id, settings.catPersona, { width: 92, height: 82, interactive: false, accessory: settings.catAccessory })}
        </span>
        <span class="breed-name">${escapeHtml(b.name)}</span>
        <span class="breed-vibe">${escapeHtml(b.vibe)}</span>
      </button>
    `;
  }).join('');

  personaPicker.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!currentSettings) return;
      const persona = (btn as HTMLButtonElement).dataset.persona as CatPersona;
      const prev = currentSettings.catPersona;
      currentSettings.catPersona = persona;
      renderCatStudio(currentSettings);
      const ok = await patchSettings({ catPersona: persona }, 'Cat vibe saved');
      if (!ok && currentSettings) {
        currentSettings.catPersona = prev;
        renderCatStudio(currentSettings);
      }
    });
  });

  breedPicker.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!currentSettings) return;
      const breed = (btn as HTMLButtonElement).dataset.breed as CatBreed;
      const prev = currentSettings.catBreed;
      currentSettings.catBreed = breed;
      renderCatStudio(currentSettings);
      const ok = await patchSettings({ catBreed: breed }, 'Cat breed saved');
      if (!ok && currentSettings) {
        currentSettings.catBreed = prev;
        renderCatStudio(currentSettings);
      }
    });
  });
}

const navMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
if (typeof navMem === 'number' && navMem <= 2) {
  lowMemWarning.classList.remove('hidden');
}

let toastTimer: number | null = null;
let savedBtnTimer: number | null = null;
let formDirty = false;

function markFormDirty(dirty: boolean): void {
  formDirty = dirty;
  saveBtn.classList.toggle('is-dirty', dirty);
  if (dirty) {
    saveBtn.classList.remove('is-saved');
    saveBtn.textContent = 'Save changes';
  } else if (!saveBtn.classList.contains('is-saved')) {
    saveBtn.textContent = 'Save settings';
  }
}

function flashSaved(message = 'Updated', isError = false): void {
  if (isError) {
    savedPill.textContent = 'Save failed';
    savedPill.classList.add('err');
    savedPill.classList.remove('hidden');
  } else {
    savedPill.classList.add('hidden');
  }

  toastEl.textContent = message;
  toastEl.className = `toast ${isError ? 'err' : 'ok'}`;

  if (toastTimer !== null) clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.add('hidden');
    if (!isError) savedPill.classList.add('hidden');
  }, isError ? 3400 : 1900);
}

async function patchSettings(patch: Partial<Settings>, message = 'Settings saved'): Promise<boolean> {
  try {
    const res = await send<{ ok: boolean; error?: string; settings?: Settings }>({
      type: 'UPDATE_SETTINGS',
      patch
    });
    if (!res?.ok) {
      flashSaved(res?.error || 'Could not save settings. Please try again.', true);
      return false;
    }
    if (res.settings) currentSettings = res.settings;
    flashSaved(message);
    return true;
  } catch {
    flashSaved('Extension disconnected. Reload the page and try again.', true);
    return false;
  }
}

function renderAi(settings: Settings): void {
  const ai = settings.semanticAi;
  aiStatusBadge.className = 'status-badge';

  if (ai.status === 'downloading') {
    aiStatusBadge.textContent = 'Downloading';
    aiStatusDetail.textContent = `${ai.progress}% cached locally`;
    progressTrack.classList.remove('hidden');
    progressBar.style.width = `${Math.max(4, ai.progress)}%`;
    downloadAiBtn.disabled = true;
    downloadAiBtn.textContent = 'Downloading...';
    deleteAiBtn.classList.add('hidden');
    enableAiWrap.classList.add('hidden');
    aiTestBox.classList.add('hidden');
    return;
  }

  progressTrack.classList.add('hidden');
  downloadAiBtn.disabled = false;

  if (ai.downloaded) {
    downloadAiBtn.classList.add('hidden');
    deleteAiBtn.classList.remove('hidden');
    enableAiWrap.classList.remove('hidden');
    enableAiToggle.checked = ai.enabled;
    aiTestBox.classList.remove('hidden');

    if (ai.status === 'ready' && ai.enabled) {
      aiStatusBadge.textContent = 'Ready';
      aiStatusBadge.classList.add('ready');
      aiStatusDetail.textContent = 'Loaded in shared sandbox (auto-unloads after 5 min idle).';
    } else if (ai.status === 'unloaded' && ai.enabled) {
      aiStatusBadge.textContent = 'Standby (0 MB RAM)';
      aiStatusBadge.classList.add('ready');
      aiStatusDetail.textContent = 'Model is cached on disk and wakes only on ambiguous pages.';
    } else {
      aiStatusBadge.textContent = 'Paused';
      aiStatusDetail.textContent = 'Model is cached on disk but turned off.';
    }
    return;
  }

  downloadAiBtn.classList.remove('hidden');
  downloadAiBtn.textContent = 'Download & Enable (~23 MB)';
  deleteAiBtn.classList.add('hidden');
  enableAiWrap.classList.add('hidden');
  aiTestBox.classList.add('hidden');

  if (ai.status === 'error') {
    aiStatusBadge.textContent = 'Error';
    aiStatusBadge.classList.add('error');
    aiStatusDetail.textContent = ai.lastError || 'Download failed.';
  } else {
    aiStatusBadge.textContent = 'Disabled';
    aiStatusDetail.textContent = 'No model downloaded. Using fast local heuristics.';
  }
}

function renderStats(snap: PurrBapSnapshot): void {
  const entries = Object.entries(snap.stats.bapsByHost).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) {
    topHosts.textContent = 'No tabs bapped yet today.';
    return;
  }
  topHosts.innerHTML = `<div class="host-list">${entries
    .map(([host, count]) => `<div class="host-item"><span>${escapeHtml(host)}</span><strong>${Number(count) || 0}</strong></div>`)
    .join('')}</div>`;
}

async function loadAll(): Promise<void> {
  let snap: PurrBapSnapshot;
  try {
    snap = await send<PurrBapSnapshot>({ type: 'GET_SNAPSHOT' });
  } catch {
    flashSaved('Could not load settings. Reload this page to retry.', true);
    return;
  }
  currentSettings = snap.settings;
  currentHabit = snap.habit;
  allowHosts.value = snap.settings.customAllowHosts.join('\n');
  blockHosts.value = snap.settings.customBlockHosts.join('\n');
  defaultDuration.value = String(snap.settings.defaultDurationMinutes);
  defaultBreak.value = String(snap.settings.defaultBreakMinutes);
  excuseMinutes.value = String(snap.settings.excusePassMinutes);
  searchEngineSelect.value = snap.settings.searchEngine ?? 'duckduckgo';
  interventionStyleSelect.value = snap.settings.interventionStyle ?? 'swat';
  soundEnabled.checked = snap.settings.soundEnabled;
  quietMode.checked = Boolean(snap.settings.quietMode);
  sfxVol.value = String(snap.settings.sfxVolume ?? 0.85);
  typingSoundSelect.value = snap.settings.typingSound;
  soundscapeSelect.value = snap.settings.soundscape;
  soundscapeVol.value = String(snap.settings.soundscapeVolume);
  respectPinned.checked = snap.settings.respectPinnedTabs;
  showIdle.checked = snap.settings.showWhenIdle;
  wellnessNudges.checked = snap.settings.wellnessNudgesEnabled;
  partnerCat.checked = snap.settings.partnerCatEnabled;
  roamingCat.checked = snap.settings.roamingEnabled;
  showRoomOnPages.checked = snap.settings.showRoomOnPages !== false;
  autoPauseBlur.checked = snap.settings.autoPauseOnBlur;
  catNameInput.value = snap.settings.catName;
  companionLangSelect.value = snap.settings.companionLang;
  geminiNanoToggle.checked = snap.settings.geminiNanoEnabled;
  focusLensToggle.checked = snap.settings.focusLensEnabled;
  nanoStatusText.textContent = snap.geminiNanoAvailable
    ? 'Built-in browser AI is available on this device.'
    : 'Built-in browser AI is not available on this browser or device. Using fast local heuristics and optional fallback model.';
  renderCatStudio(snap.settings);
  renderWardrobe(snap.settings, snap.habit);
  renderRoomStudio(snap.settings);
  renderAi(snap.settings);
  renderStats(snap);
  renderHeatmap(snap.habit);
  const stickerStatuses = getStickerStatuses(snap.habit, snap.stats);
  optionsStickerCount.textContent = `${stickerStatuses.filter((s) => s.earned).length} / ${stickerStatuses.length} earned`;
  optionsStickerGrid.innerHTML = stickerStatuses
    .map(
      (s) => `
      <div class="options-sticker-card${s.earned ? ' earned' : ' locked'}">
        ${buildStickerSvg(s.id, s.earned)}
        <div class="options-sticker-copy">
          <strong>${escapeHtml(s.title)}</strong>
          <span>${escapeHtml(s.earned ? 'Earned' : s.desc)}</span>
        </div>
      </div>`
    )
    .join('');
  whiskerLetterText.textContent = buildWhiskerLetter(
    snap.habit,
    snap.stats,
    snap.settings.catName,
    snap.settings.companionLang
  );
}

function collectFormPatch(): Partial<Settings> {
  const parseHosts = (raw: string) =>
    Array.from(
      new Set(
        raw
          .split('\n')
          .map((s) => normalizeHost(s))
          .filter(Boolean)
      )
    );

  const allowList = parseHosts(allowHosts.value);
  const blockList = parseHosts(blockHosts.value);
  const duration = Math.max(1, Math.min(180, Math.round(Number(defaultDuration.value) || 50)));
  const brk = Math.max(1, Math.min(60, Math.round(Number(defaultBreak.value) || 10)));
  const excuse = Math.max(1, Math.min(15, Math.round(Number(excuseMinutes.value) || 2)));

  // Reflect normalized/clamped values directly in the UI so what you see matches storage
  allowHosts.value = allowList.join('\n');
  blockHosts.value = blockList.join('\n');
  defaultDuration.value = String(duration);
  defaultBreak.value = String(brk);
  excuseMinutes.value = String(excuse);

  return {
    customAllowHosts: allowList,
    customBlockHosts: blockList,
    defaultDurationMinutes: duration,
    defaultBreakMinutes: brk,
    excusePassMinutes: excuse,
    searchEngine: (searchEngineSelect.value as SearchEngine) || 'duckduckgo',
    interventionStyle: (interventionStyleSelect.value as InterventionStyle) || 'swat',
    soundEnabled: soundEnabled.checked,
    typingSound: (typingSoundSelect.value as TypingSoundStyle) || 'thock',
    respectPinnedTabs: respectPinned.checked,
    showWhenIdle: showIdle.checked,
    wellnessNudgesEnabled: wellnessNudges.checked,
    partnerCatEnabled: partnerCat.checked,
    roamingEnabled: roamingCat.checked,
    autoPauseOnBlur: autoPauseBlur.checked,
    catName: catNameInput.value.trim().slice(0, 24),
    companionLang: (companionLangSelect.value as CompanionLang) || 'en',
    geminiNanoEnabled: geminiNanoToggle.checked,
    focusLensEnabled: focusLensToggle.checked
  };
}

for (const field of [allowHosts, blockHosts, defaultDuration, defaultBreak, excuseMinutes]) {
  field.addEventListener('input', () => markFormDirty(true));
}

saveBtn.addEventListener('click', async () => {
  const ok = await patchSettings(collectFormPatch(), 'Settings saved');
  if (!ok) return;
  markFormDirty(false);
  saveBtn.textContent = 'Saved';
  saveBtn.classList.add('is-saved');
  if (savedBtnTimer !== null) clearTimeout(savedBtnTimer);
  savedBtnTimer = window.setTimeout(() => {
    if (!formDirty) saveBtn.textContent = 'Save settings';
    saveBtn.classList.remove('is-saved');
  }, 1500);
});

// Auto-save every toggle, select, and cat-name edit immediately for consistent UX
catNameInput.addEventListener('change', () => {
  void patchSettings({ catName: catNameInput.value.trim().slice(0, 24) }, 'Cat name saved');
});
companionLangSelect.addEventListener('change', () => {
  void patchSettings({ companionLang: (companionLangSelect.value as CompanionLang) || 'en' }, 'Language updated');
});
searchEngineSelect.addEventListener('change', () => {
  void patchSettings({ searchEngine: (searchEngineSelect.value as SearchEngine) || 'duckduckgo' }, 'Search engine updated');
});
interventionStyleSelect.addEventListener('change', () => {
  const style = (interventionStyleSelect.value as InterventionStyle) || 'swat';
  void patchSettings(
    { interventionStyle: style },
    style === 'gentle' ? 'Focus style set to Gentle Nudge' : 'Focus style set to Classic Swat'
  );
});
geminiNanoToggle.addEventListener('change', () => {
  void patchSettings({ geminiNanoEnabled: geminiNanoToggle.checked }, 'Built-in AI setting saved');
});
focusLensToggle.addEventListener('change', () => {
  void patchSettings({ focusLensEnabled: focusLensToggle.checked }, 'Focus Lens updated');
});
soundEnabled.addEventListener('change', () => {
  void patchSettings({ soundEnabled: soundEnabled.checked }, 'Sound setting saved');
});
quietMode.addEventListener('change', () => {
  void patchSettings({ quietMode: quietMode.checked }, quietMode.checked ? 'Quiet mode enabled' : 'Quiet mode disabled');
});
sfxVol.addEventListener('input', () => {
  void send({ type: 'UPDATE_SETTINGS', patch: { sfxVolume: Number(sfxVol.value) } });
});
typingSoundSelect.addEventListener('change', () => {
  const style = (typingSoundSelect.value as TypingSoundStyle) || 'thock';
  void patchSettings({ typingSound: style }, 'Typing sound updated');
  if (style !== 'off') playKeyTap(true, style);
});
previewTypingBtn.addEventListener('click', () => {
  const style = (typingSoundSelect.value as TypingSoundStyle) || 'thock';
  if (style === 'off') {
    flashSaved('Typing sound is set to Silent');
    return;
  }
  playKeyTap(true, style);
  window.setTimeout(() => playKeyTap(true, style), 140);
  window.setTimeout(() => playKeyTap(true, style), 290);
});
soundscapeSelect.addEventListener('change', async () => {
  const soundscape = (soundscapeSelect.value as SoundscapeType) || 'off';
  try {
    const res = await send<{ ok: boolean; settings?: Settings }>({
      type: 'SET_SOUNDSCAPE',
      soundscape,
      volume: Number(soundscapeVol.value)
    });
    if (res?.settings) currentSettings = res.settings;
    flashSaved(soundscape === 'off' ? 'Background sound turned off' : 'Background sound updated');
  } catch {
    flashSaved('Could not update background sound.', true);
  }
});
soundscapeVol.addEventListener('input', () => {
  const soundscape = (soundscapeSelect.value as SoundscapeType) || 'off';
  if (soundscape === 'off') return;
  void send({
    type: 'SET_SOUNDSCAPE',
    soundscape,
    volume: Number(soundscapeVol.value)
  });
});
respectPinned.addEventListener('change', () => {
  void patchSettings({ respectPinnedTabs: respectPinned.checked }, 'Pinned tab rule saved');
});
showIdle.addEventListener('change', () => {
  void patchSettings({ showWhenIdle: showIdle.checked }, 'Visibility updated');
});
wellnessNudges.addEventListener('change', () => {
  void patchSettings({ wellnessNudgesEnabled: wellnessNudges.checked }, 'Wellness reminders updated');
});
partnerCat.addEventListener('change', () => {
  void patchSettings({ partnerCatEnabled: partnerCat.checked }, 'Partner cat updated');
});
roamingCat.addEventListener('change', () => {
  void patchSettings({ roamingEnabled: roamingCat.checked }, 'Roaming motion updated');
});
showRoomOnPages.addEventListener('change', () => {
  void patchSettings({ showRoomOnPages: showRoomOnPages.checked }, showRoomOnPages.checked ? 'Mini room shown on web pages' : 'Mini room hidden on web pages');
});
autoPauseBlur.addEventListener('change', () => {
  void patchSettings({ autoPauseOnBlur: autoPauseBlur.checked }, 'Auto-pause updated');
});

resetStatsBtn.addEventListener('click', async () => {
  try {
    const res = await send<{ ok: boolean; error?: string }>({ type: 'RESET_STATS' });
    if (!res?.ok) {
      flashSaved(res?.error || 'Could not reset stats.', true);
      return;
    }
    const snap = await send<PurrBapSnapshot>({ type: 'GET_SNAPSHOT' });
    renderStats(snap);
    flashSaved("Today's stats reset");
  } catch {
    flashSaved('Extension disconnected. Reload the page and try again.', true);
  }
});

downloadAiBtn.addEventListener('click', async () => {
  if (currentSettings) {
    currentSettings.semanticAi.status = 'downloading';
    currentSettings.semanticAi.progress = 5;
    renderAi(currentSettings);
  }
  if (pollTimer === null) {
    pollTimer = window.setInterval(async () => {
      try {
        const snap = await send<PurrBapSnapshot>({ type: 'GET_SNAPSHOT' });
        currentSettings = snap.settings;
        renderAi(snap.settings);
      } catch {
        // Ignore transient polling errors while downloading
      }
    }, 700);
  }
  const res = await send<{ ok: boolean; error?: string; settings?: Settings }>({ type: 'SEMANTIC_DOWNLOAD' });
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (res.settings) {
    currentSettings = res.settings;
    renderAi(res.settings);
  }
  if (res?.ok) {
    flashSaved('Embedding model downloaded and enabled');
  } else {
    flashSaved(res?.error || 'Model download failed.', true);
  }
});

deleteAiBtn.addEventListener('click', async () => {
  try {
    const res = await send<{ ok: boolean; error?: string; settings?: Settings }>({ type: 'SEMANTIC_DELETE' });
    if (!res?.ok) {
      flashSaved(res?.error || 'Could not delete model.', true);
      return;
    }
    if (res.settings) {
      currentSettings = res.settings;
      renderAi(res.settings);
    }
    flashSaved('Embedding model deleted');
  } catch {
    flashSaved('Extension disconnected. Reload the page and try again.', true);
  }
});

enableAiToggle.addEventListener('change', async () => {
  if (!currentSettings) return;
  const ok = await patchSettings(
    {
      semanticAi: {
        ...currentSettings.semanticAi,
        enabled: enableAiToggle.checked
      }
    },
    enableAiToggle.checked ? 'Embedding model enabled' : 'Embedding model paused'
  );
  if (currentSettings) {
    if (!ok) enableAiToggle.checked = currentSettings.semanticAi.enabled;
    renderAi(currentSettings);
  }
});

testAiBtn.addEventListener('click', async () => {
  testResult.textContent = 'Scoring...';
  const res = await send<{
    ok: boolean;
    error?: string;
    result?: { studySimilarity: number; distractionSimilarity: number; margin: number; latencyMs: number };
  }>({
    type: 'SEMANTIC_TEST',
    goal: testGoal.value,
    sampleTitle: testTitle.value
  });

  if (!res.ok || !res.result) {
    testResult.textContent = res.error || 'Failed to score.';
    return;
  }
  const r = res.result;
  const verdict = r.margin >= 0.04 ? 'Study match' : 'Off-task';
  testResult.textContent = `${verdict} (study ${r.studySimilarity.toFixed(2)}, noise ${r.distractionSimilarity.toFixed(2)}, ${r.latencyMs} ms)`;
});

askGiftBtn.addEventListener('click', async () => {
  const res = await send<{ ok: boolean; text?: string }>({ type: 'TRIGGER_OVERLAY_ACTION', action: 'gift' });
  if (res?.text) flashSaved(res.text);
  await loadAll();
});

openFocusTabBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('pages/newtab.html') });
});

copyFocusTabBtn.addEventListener('click', async () => {
  const url = chrome.runtime.getURL('pages/newtab.html');
  try {
    await navigator.clipboard.writeText(url);
    focusTabMsg.textContent = 'Copied to clipboard.';
  } catch {
    focusTabMsg.textContent = url;
  }
});

exportBackupBtn.addEventListener('click', async () => {
  try {
    const res = await send<{ ok: boolean; backup?: unknown }>({ type: 'EXPORT_BACKUP' });
    if (!res?.ok || !res.backup) {
      flashSaved('Could not export backup.', true);
      return;
    }
    const blob = new Blob([JSON.stringify(res.backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `purrbap-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashSaved('Backup exported');
  } catch {
    flashSaved('Could not export backup.', true);
  }
});

importBackupBtn.addEventListener('click', () => {
  importBackupFile.value = '';
  importBackupFile.click();
});

importBackupFile.addEventListener('change', async () => {
  const file = importBackupFile.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text()) as unknown;
    const res = await send<{ ok: boolean; error?: string }>({ type: 'IMPORT_BACKUP', payload: parsed });
    if (!res?.ok) {
      flashSaved(res?.error || 'Invalid backup file.', true);
      return;
    }
    await loadAll();
    flashSaved('Backup imported');
  } catch {
    flashSaved('Could not read backup JSON file.', true);
  }
});

loadAll();
