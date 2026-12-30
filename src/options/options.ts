import { BREED_LIST, CAT_BREEDS, CAT_PERSONAS, PERSONA_LIST, buildCatSvg } from '../shared/cat-profiles';
import { getBondInfo } from '../shared/companion';
import { ACCESSORY_COSTS } from '../shared/constants';
import type { CatAccessory, CatBreed, CatPersona, CompanionLang, HabitData, PurrBapSnapshot, RuntimeRequest, Settings } from '../shared/types';

function send<T = unknown>(msg: RuntimeRequest): Promise<T> {
  return chrome.runtime.sendMessage(msg) as Promise<T>;
}

const savedPill = document.getElementById('saved-pill')!;
const allowHosts = document.getElementById('allow-hosts') as HTMLTextAreaElement;
const blockHosts = document.getElementById('block-hosts') as HTMLTextAreaElement;
const defaultDuration = document.getElementById('default-duration') as HTMLInputElement;
const defaultBreak = document.getElementById('default-break') as HTMLInputElement;
const excuseMinutes = document.getElementById('excuse-minutes') as HTMLInputElement;
const soundEnabled = document.getElementById('sound-enabled') as HTMLInputElement;
const respectPinned = document.getElementById('respect-pinned') as HTMLInputElement;
const showIdle = document.getElementById('show-idle') as HTMLInputElement;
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
const optionsTreats = document.getElementById('options-treats')!;
const wardrobeMsg = document.getElementById('wardrobe-msg')!;
const nanoStatusText = document.getElementById('nano-status-text')!;
const geminiNanoToggle = document.getElementById('gemini-nano-toggle') as HTMLInputElement;
const focusLensToggle = document.getElementById('focus-lens-toggle') as HTMLInputElement;
const driftHeatmap = document.getElementById('drift-heatmap')!;
const heatmapInsight = document.getElementById('heatmap-insight')!;
const openFocusTabBtn = document.getElementById('open-focus-tab-btn')!;
const copyFocusTabBtn = document.getElementById('copy-focus-tab-btn')!;
const focusTabMsg = document.getElementById('focus-tab-msg')!;

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ACCESSORY_LIST: CatAccessory[] = ['none', 'scarf', 'headphones', 'beret', 'sunglasses', 'gradcap'];

let currentSettings: Settings | null = null;
let currentHabit: HabitData | null = null;
let pollTimer: number | null = null;

const CHECK_ICON = `<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="3.5 8.5 6.5 11.5 12.5 5"/></svg>`;
const LOCK_ICON = `<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7" width="9" height="6.5" rx="1.6"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>`;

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
      flashSaved();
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

  driftHeatmap.innerHTML = DAY_LABELS.map((label, d) => {
    const cells = Array.from({ length: 24 }, (_, h) => {
      const v = habit.hourlyDrifts[d]?.[h] ?? 0;
      const ratio = maxVal > 0 ? v / maxVal : 0;
      const lvl = v === 0 ? '' : ratio > 0.75 ? ' l4' : ratio > 0.5 ? ' l3' : ratio > 0.25 ? ' l2' : ' l1';
      return `<div class="heat-cell${lvl}" title="${label} ${String(h).padStart(2, '0')}:00 - ${v} drifts"></div>`;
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
      currentSettings.catPersona = persona;
      renderCatStudio(currentSettings);
      await send({ type: 'UPDATE_SETTINGS', patch: { catPersona: persona } });
      flashSaved();
    });
  });

  breedPicker.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!currentSettings) return;
      const breed = (btn as HTMLButtonElement).dataset.breed as CatBreed;
      currentSettings.catBreed = breed;
      renderCatStudio(currentSettings);
      await send({ type: 'UPDATE_SETTINGS', patch: { catBreed: breed } });
      flashSaved();
    });
  });
}

const navMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
if (typeof navMem === 'number' && navMem <= 2) {
  lowMemWarning.classList.remove('hidden');
}

function flashSaved(): void {
  savedPill.classList.remove('hidden');
  setTimeout(() => savedPill.classList.add('hidden'), 1800);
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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderStats(snap: PurrBapSnapshot): void {
  const entries = Object.entries(snap.stats.bapsByHost).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) {
    topHosts.textContent = 'No tabs bapped yet today.';
    return;
  }
  topHosts.innerHTML = `<div class="host-list">${entries
    .map(([host, count]) => `<div class="host-item"><span>${escapeHtml(host)}</span><strong>${count}</strong></div>`)
    .join('')}</div>`;
}

async function loadAll(): Promise<void> {
  const snap = await send<PurrBapSnapshot>({ type: 'GET_SNAPSHOT' });
  currentSettings = snap.settings;
  currentHabit = snap.habit;
  allowHosts.value = snap.settings.customAllowHosts.join('\n');
  blockHosts.value = snap.settings.customBlockHosts.join('\n');
  defaultDuration.value = String(snap.settings.defaultDurationMinutes);
  defaultBreak.value = String(snap.settings.defaultBreakMinutes);
  excuseMinutes.value = String(snap.settings.excusePassMinutes);
  soundEnabled.checked = snap.settings.soundEnabled;
  respectPinned.checked = snap.settings.respectPinnedTabs;
  showIdle.checked = snap.settings.showWhenIdle;
  autoPauseBlur.checked = snap.settings.autoPauseOnBlur;
  catNameInput.value = snap.settings.catName;
  companionLangSelect.value = snap.settings.companionLang;
  geminiNanoToggle.checked = snap.settings.geminiNanoEnabled;
  focusLensToggle.checked = snap.settings.focusLensEnabled;
  nanoStatusText.textContent = snap.geminiNanoAvailable
    ? 'Chrome built-in AI (Gemini Nano) is available on this device.'
    : 'Gemini Nano is not available on this browser or device. Using fast local heuristics and optional fallback model.';
  renderCatStudio(snap.settings);
  renderWardrobe(snap.settings, snap.habit);
  renderAi(snap.settings);
  renderStats(snap);
  renderHeatmap(snap.habit);
}

saveBtn.addEventListener('click', async () => {
  const parseList = (raw: string) =>
    raw
      .split('\n')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

  await send({
    type: 'UPDATE_SETTINGS',
    patch: {
      customAllowHosts: parseList(allowHosts.value),
      customBlockHosts: parseList(blockHosts.value),
      defaultDurationMinutes: Math.max(1, Math.min(180, Number(defaultDuration.value) || 50)),
      defaultBreakMinutes: Math.max(1, Math.min(60, Number(defaultBreak.value) || 10)),
      excusePassMinutes: Math.max(1, Math.min(15, Number(excuseMinutes.value) || 2)),
      soundEnabled: soundEnabled.checked,
      respectPinnedTabs: respectPinned.checked,
      showWhenIdle: showIdle.checked,
      autoPauseOnBlur: autoPauseBlur.checked,
      catName: catNameInput.value.trim().slice(0, 24),
      companionLang: (companionLangSelect.value as CompanionLang) || 'en',
      geminiNanoEnabled: geminiNanoToggle.checked,
      focusLensEnabled: focusLensToggle.checked
    }
  });
  flashSaved();
});

resetStatsBtn.addEventListener('click', async () => {
  await send({ type: 'RESET_STATS' });
  await loadAll();
  flashSaved();
});

downloadAiBtn.addEventListener('click', async () => {
  if (currentSettings) {
    currentSettings.semanticAi.status = 'downloading';
    currentSettings.semanticAi.progress = 5;
    renderAi(currentSettings);
  }
  if (pollTimer === null) {
    pollTimer = window.setInterval(loadAll, 700);
  }
  const res = await send<{ ok: boolean; settings?: Settings }>({ type: 'SEMANTIC_DOWNLOAD' });
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  if (res.settings) {
    currentSettings = res.settings;
    renderAi(res.settings);
  } else {
    await loadAll();
  }
});

deleteAiBtn.addEventListener('click', async () => {
  const res = await send<{ ok: boolean; settings?: Settings }>({ type: 'SEMANTIC_DELETE' });
  if (res.settings) {
    currentSettings = res.settings;
    renderAi(res.settings);
  } else {
    await loadAll();
  }
  flashSaved();
});

enableAiToggle.addEventListener('change', async () => {
  if (!currentSettings) return;
  const res = await send<{ ok: boolean; settings: Settings }>({
    type: 'UPDATE_SETTINGS',
    patch: {
      semanticAi: {
        ...currentSettings.semanticAi,
        enabled: enableAiToggle.checked
      }
    }
  });
  if (res.settings) {
    currentSettings = res.settings;
    renderAi(res.settings);
  }
  flashSaved();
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

loadAll();
