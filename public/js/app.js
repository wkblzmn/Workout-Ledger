import { api, setUnauthorizedHandler } from './api.js';
import { EXERCISE_LIBRARY, ROUTINE_PRESETS } from './presets.js';
import {
  DAY_NAMES_FULL,
  findLastExercisePerformance,
  sessionsToCsv,
  shiftMonthKey,
  toLocalIsoDate
} from './stats.js';
import {
  audioEngine,
  formatClock,
  parseTargetDurationRange,
  TimerController,
  wakeLock
} from './timers.js';
import {
  closeModal,
  escapeHtml,
  openModal,
  showToast
} from './ui-helpers.js';
import {
  celebrateWorkoutSaved,
  syncTabAndFaviconTimer,
  updateDesktopNavGlider
} from './spells.js';
import { renderTodayView } from './views-today.js';
import {
  buildTemplateEditorModalHtml,
  buildTemplateExerciseRowHtml,
  renderRoutinesView
} from './views-routines.js';
import {
  buildSessionInspectorModalHtml,
  renderHistoryView
} from './views-history.js';
import {
  buildCheckinModalHtml,
  renderProgressView
} from './views-progress.js';

const DRAFT_STORAGE_KEY = 'workout-ledger-active-draft-v1';

const state = {
  authenticated: false,
  activeTab: 'today',
  templates: [],
  sessions: [],
  checkins: [],
  settings: {
    weightUnit: 'kg',
    weekStartDay: 6,
    weeklyGoalDays: 7,
    defaultRestSec: 90,
    timerSound: true,
    timerVibrate: true,
    keepScreenAwake: true,
    activePlanName: 'Floor-Only Room Workout Plan',
    weeklySchedule: {},
    benchmarks: [],
    progressionRules: []
  },
  activeWorkout: null,
  historyMonth: toLocalIsoDate().slice(0, 7),
  historyScope: 'month',
  historySearch: '',
  historyCategory: 'All',
  historySort: 'date-desc',
  selectedProgressExercise: '',
  syncStatus: 'connecting',
  timerStudioOpen: false,
  timerStudioTab: 'rest',
  timerDockCompact: false,
  discardArmed: false,
  deferredInstallPrompt: null
};

let discardArmTimeout = null;
let lastDockLayoutKey = '';
let lastTempoStepKey = '';

const timer = new TimerController(
  () => ({
    timerSound: state.settings.timerSound,
    timerVibrate: state.settings.timerVibrate
  }),
  () => {
    renderFloatingTimerDock();
    if (state.timerStudioOpen) {
      updateTimerStudioLiveDisplay();
    }
    syncWakeLockState();
  }
);

wakeLock.onStatusChange = () => {
  const pill = document.querySelector('[data-wake-status]');
  if (pill) pill.textContent = wakeLock.isActive() ? 'Screen Awake' : 'Screen Normal';
};

function syncWakeLockState() {
  const shouldKeepAwake =
    Boolean(state.settings.keepScreenAwake) &&
    (Boolean(state.activeWorkout) || timer.hasActiveTimer());
  wakeLock.setDesired(shouldKeepAwake);
}

// --- Draft Persistence ---
function saveWorkoutDraft() {
  try {
    if (state.activeWorkout) {
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(state.activeWorkout));
    } else {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota issues
  }
}

function loadWorkoutDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.exercises)) {
      return parsed;
    }
  } catch {
    // Ignore malformed draft
  }
  return null;
}

// --- Theme ---
function applyThemeIcons() {
  const isDark = document.documentElement.classList.contains('dark');
  document.getElementById('sunIcon')?.classList.toggle('hidden', !isDark);
  document.getElementById('moonIcon')?.classList.toggle('hidden', isDark);
}

function toggleTheme() {
  const isDark = document.documentElement.classList.toggle('dark');
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  try {
    localStorage.setItem('workout-ledger-theme', isDark ? 'dark' : 'light');
  } catch {}
  applyThemeIcons();
}

// --- Sync Status Indicator ---
function setSyncStatus(status, label) {
  state.syncStatus = status;
  const dot = document.getElementById('syncDot');
  const mobileDot = document.getElementById('mobileSyncDot');
  const text = document.getElementById('syncText');
  if (!dot || !text) return;

  const colorMap = {
    synced: 'bg-emerald-500',
    syncing: 'bg-amber-400',
    error: 'bg-red-500',
    connecting: 'bg-amber-500'
  };
  const cls = colorMap[status] || 'bg-amber-500';
  dot.className = `inline-flex rounded-full h-2 w-2 ${cls}`;
  if (mobileDot) mobileDot.className = `lg:hidden w-2 h-2 rounded-full shrink-0 ${cls}`;
  text.textContent = label || (status === 'synced' ? 'Synced' : status === 'syncing' ? 'Saving...' : 'Sync Issue');
}

// --- Auth & Screens ---
function showBoot() {
  document.getElementById('bootScreen').classList.remove('hidden');
  document.getElementById('lockScreen').classList.add('hidden');
  document.getElementById('appShell').classList.add('hidden');
}

function showLock(errorMessage = '') {
  state.authenticated = false;
  document.getElementById('bootScreen').classList.add('hidden');
  document.getElementById('lockScreen').classList.remove('hidden');
  document.getElementById('appShell').classList.add('hidden');

  const errEl = document.getElementById('lockError');
  if (errorMessage) {
    errEl.textContent = errorMessage;
    errEl.classList.remove('hidden');
  } else {
    errEl.classList.add('hidden');
  }
  setTimeout(() => document.getElementById('passcodeInput')?.focus(), 50);
}

function showApp() {
  state.authenticated = true;
  document.getElementById('bootScreen').classList.add('hidden');
  document.getElementById('lockScreen').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
  renderAll();
}

async function loadBootstrapData() {
  setSyncStatus('connecting', 'Syncing Neon...');
  try {
    const data = await api.bootstrap();
    state.templates = data.templates || [];
    state.sessions = data.sessions || [];
    state.checkins = data.checkins || [];
    state.settings = { ...state.settings, ...(data.settings || {}) };

    // Restore unsaved local workout draft if present
    if (!state.activeWorkout) {
      const draft = loadWorkoutDraft();
      if (draft) {
        state.activeWorkout = draft;
        showToast('Restored your in-progress workout draft.', 'info');
      }
    }

    const subtitle = document.getElementById('headerPlanSubtitle');
    if (subtitle) {
      subtitle.textContent = state.settings.activePlanName || 'Training Recordbook';
    }

    setSyncStatus('synced', 'Neon Synced');
    syncWakeLockState();
    renderAll();
  } catch (err) {
    setSyncStatus('error', 'Sync Failed');
    showToast(err.message || 'Could not load data from Neon.', 'error');
  }
}

// --- Navigation & View Rendering ---
function setActiveTab(tab) {
  if (!['today', 'routines', 'history', 'progress'].includes(tab)) return;
  state.activeTab = tab;

  for (const t of ['today', 'routines', 'history', 'progress']) {
    document.getElementById(`view-${t}`)?.classList.toggle('hidden', t !== tab);
  }

  document.querySelectorAll('.nav-tab-btn').forEach((btn) => {
    const active = btn.dataset.navTab === tab;
    btn.className = `nav-tab-btn relative z-10 px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors ${
      active
        ? 'text-white'
        : 'text-slateink hover:text-ink'
    }`;
  });

  document.querySelectorAll('.mobile-tab-btn').forEach((btn) => {
    const active = btn.dataset.navTab === tab;
    btn.className = `mobile-tab-btn min-h-[48px] flex flex-col items-center justify-center rounded-lg text-[11px] font-semibold transition-colors ${
      active
        ? 'text-pine dark:text-[#6EC9A4] bg-pine-soft'
        : 'text-slateink hover:text-ink'
    }`;
  });

  renderCurrentView();
  requestAnimationFrame(() => updateDesktopNavGlider(tab));
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function renderCurrentView() {
  if (!state.authenticated) return;
  if (state.activeTab === 'today') {
    document.getElementById('view-today').innerHTML = renderTodayView(state, {
      wakeLockActive: wakeLock.isActive()
    });
  } else if (state.activeTab === 'routines') {
    document.getElementById('view-routines').innerHTML = renderRoutinesView(state);
  } else if (state.activeTab === 'history') {
    document.getElementById('view-history').innerHTML = renderHistoryView(state);
    bindHistorySparkHover();
  } else if (state.activeTab === 'progress') {
    document.getElementById('view-progress').innerHTML = renderProgressView(state);
  }
}

function renderAll() {
  setActiveTab(state.activeTab);
  renderFloatingTimerDock();
}

function bindHistorySparkHover() {
  const container = document.getElementById('historySparkContainer');
  const readout = document.getElementById('historySparkReadout');
  if (!container || !readout) return;

  container.querySelectorAll('[data-spark-day]').forEach((el) => {
    const show = () => {
      const iso = el.dataset.sparkDay;
      const sets = Number(el.dataset.sparkSets || 0);
      const mins = Number(el.dataset.sparkMin || 0);
      const count = Number(el.dataset.sparkCount || 0);
      const title = el.dataset.sparkTitle;
      if (count === 0) {
        readout.textContent = `${iso}: No session logged`;
      } else {
        readout.textContent = `${iso}: ${title} (${sets} sets · ${mins} min)`;
      }
    };
    el.addEventListener('mouseenter', show);
    el.addEventListener('click', show);
  });
}

// --- Zero-Thrash Dynamic Timer Pill (Rest Countdown & Inline Hold Stopwatch) ---
const DOCK_RING_R = 16;
const DOCK_RING_CIRC = 2 * Math.PI * DOCK_RING_R;

function renderFloatingTimerDock() {
  const dock = document.getElementById('floatingTimerDock');
  if (!dock) return;

  if (!timer.mode) {
    if (lastDockLayoutKey !== '') {
      lastDockLayoutKey = '';
      state.timerDockCompact = false;
      dock.classList.add('hidden');
      dock.innerHTML = '';
    }
    syncTabAndFaviconTimer({ mode: null });
    return;
  }

  dock.classList.remove('hidden');

  if (timer.mode === 'rest') {
    const secLeft = Math.ceil(timer.restRemainingMs / 1000);
    const pct = timer.restTotalSec > 0 ? Math.max(0, Math.min(100, (timer.restRemainingMs / (timer.restTotalSec * 1000)) * 100)) : 0;
    const clockText = timer.restDone ? '00:00' : formatClock(secLeft);
    const offset = DOCK_RING_CIRC * (1 - pct / 100);
    const isUrgent = !timer.restDone && !timer.restPaused && secLeft > 0 && secLeft <= 3;

    syncTabAndFaviconTimer({ mode: 'rest', clockText, progressPct: pct, isDone: timer.restDone });

    const layoutKey = `rest|${state.timerDockCompact ? 1 : 0}|${timer.restDone ? 1 : 0}|${timer.restPaused ? 1 : 0}|${timer.restLabel}`;
    if (layoutKey !== lastDockLayoutKey) {
      lastDockLayoutKey = layoutKey;
      const compact = state.timerDockCompact && !timer.restDone;

      if (compact) {
        dock.innerHTML = `
          <div class="timer-dock-enter ml-auto max-w-[240px] rounded-full shadow-xl border bg-[#10241D] border-[#254539] text-[#F3F6F4] px-3 py-2 flex items-center justify-between gap-2.5">
            <button type="button" data-action="timer-toggle-compact" class="flex items-center gap-2.5 min-w-0 text-left" title="Expand rest controls">
              <svg width="36" height="36" viewBox="0 0 40 40" class="shrink-0">
                <circle cx="20" cy="20" r="${DOCK_RING_R}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="3" />
                <circle id="dockRingArc" cx="20" cy="20" r="${DOCK_RING_R}" fill="none" stroke="#DFB468" stroke-width="3" stroke-linecap="round"
                  stroke-dasharray="${DOCK_RING_CIRC.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 20 20)" class="timer-ring-arc" />
              </svg>
              <div class="min-w-0">
                <div class="text-[10px] font-medium text-[#DFB468] truncate">Rest</div>
                <div id="dockClockText" class="font-mono tabular-nums text-base font-bold leading-tight">${clockText}</div>
              </div>
            </button>
            <button type="button" data-action="timer-dismiss" class="min-h-[34px] px-2.5 rounded-full bg-[#DFB468] text-[#10241D] text-xs font-bold shrink-0">Skip</button>
          </div>
        `;
      } else {
        dock.innerHTML = `
          <div class="timer-dock-enter rounded-xl overflow-hidden shadow-xl border ${
            timer.restDone ? 'bg-[#154A38] border-[#6EC9A4] text-white' : 'bg-[#10241D] border-[#254539] text-[#F3F6F4]'
          }">
            <div class="h-1 bg-white/10 w-full">
              <div id="dockLinearBar" class="h-full bg-[#DFB468]" style="width: ${pct.toFixed(1)}%"></div>
            </div>
            <div class="px-3.5 py-3 flex items-center justify-between gap-2.5">
              <button type="button" data-action="timer-toggle-compact" class="flex items-center gap-3 min-w-0 text-left" title="Collapse timer pill">
                <div id="dockUrgentWrap" class="relative shrink-0 ${isUrgent ? 'timer-urgent' : ''}">
                  <svg width="42" height="42" viewBox="0 0 40 40">
                    <circle cx="20" cy="20" r="${DOCK_RING_R}" fill="none" stroke="rgba(255,255,255,0.15)" stroke-width="3" />
                    <circle id="dockRingArc" cx="20" cy="20" r="${DOCK_RING_R}" fill="none" stroke="${timer.restDone ? '#6EC9A4' : '#DFB468'}" stroke-width="3" stroke-linecap="round"
                      stroke-dasharray="${DOCK_RING_CIRC.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 20 20)" class="timer-ring-arc" />
                  </svg>
                </div>
                <div class="min-w-0">
                  <div class="text-xs font-medium text-[#DFB468] truncate">
                    ${timer.restDone ? 'Rest complete — next set' : `Rest · ${escapeHtml(timer.restLabel)}`}
                  </div>
                  <div id="dockClockText" class="font-mono tabular-nums text-2xl font-bold leading-tight mt-0.5">
                    ${clockText}
                  </div>
                </div>
              </button>

              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" data-action="timer-adjust" data-delta="-15" class="min-h-[40px] px-2 rounded-lg bg-white/10 hover:bg-white/20 font-mono text-xs font-semibold">-15</button>
                <button type="button" data-action="timer-adjust" data-delta="15" class="min-h-[40px] px-2 rounded-lg bg-white/10 hover:bg-white/20 font-mono text-xs font-semibold">+15</button>
                ${
                  !timer.restDone
                    ? `<button type="button" data-action="timer-toggle-pause" class="min-h-[40px] px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold">${timer.restPaused ? 'Resume' : 'Pause'}</button>`
                    : ''
                }
                <button type="button" data-action="timer-dismiss" class="min-h-[40px] px-3 rounded-lg bg-[#DFB468] text-[#10241D] hover:bg-[#E9C682] text-xs font-bold">
                  ${timer.restDone ? 'Go' : 'Skip'}
                </button>
              </div>
            </div>
          </div>
        `;
      }
      return;
    }

    // Fast in-place DOM updates (zero innerHTML churn!)
    const clockEl = document.getElementById('dockClockText');
    if (clockEl && clockEl.textContent !== clockText) clockEl.textContent = clockText;
    const arcEl = document.getElementById('dockRingArc');
    if (arcEl) arcEl.style.strokeDashoffset = offset.toFixed(2);
    const barEl = document.getElementById('dockLinearBar');
    if (barEl) barEl.style.width = `${pct.toFixed(1)}%`;
    const urgEl = document.getElementById('dockUrgentWrap');
    if (urgEl) urgEl.classList.toggle('timer-urgent', isUrgent);
    return;
  }

  if (timer.mode === 'hold') {
    const elapsedSec = timer.getHoldElapsedSec();
    const clockText = formatClock(elapsedSec);
    const ctx = timer.holdContext;
    const targetGoal = ctx?.maxSec || ctx?.minSec || 60;
    const pct = Math.min(100, (timer.getHoldElapsedMs() / (targetGoal * 1000)) * 100);
    const offset = DOCK_RING_CIRC * (1 - pct / 100);

    syncTabAndFaviconTimer({ mode: 'hold', clockText, progressPct: pct, isDone: timer.holdHitMax });

    const layoutKey = `hold|${timer.holdPaused ? 1 : 0}|${timer.holdHitMin ? 1 : 0}|${timer.holdHitMax ? 1 : 0}|${timer.holdLabel}`;
    if (layoutKey !== lastDockLayoutKey) {
      lastDockLayoutKey = layoutKey;
      let targetBadge = '';
      if (ctx?.minSec) {
        const targetStr = ctx.maxSec ? `${ctx.minSec}–${ctx.maxSec}s` : `${ctx.minSec}s`;
        const hitColor = timer.holdHitMax
          ? 'text-[#6EC9A4]'
          : timer.holdHitMin
            ? 'text-[#DFB468]'
            : 'text-white/70';
        targetBadge = `<span class="ml-1.5 font-mono text-[11px] ${hitColor}">${targetStr}</span>`;
      }

      dock.innerHTML = `
        <div class="timer-dock-enter rounded-xl overflow-hidden shadow-xl border bg-[#10241D] border-[#DFB468]/60 text-[#F3F6F4]">
          <div class="px-3.5 py-3 flex items-center justify-between gap-2.5">
            <div class="flex items-center gap-3 min-w-0">
              <svg width="42" height="42" viewBox="0 0 40 40" class="shrink-0">
                <circle cx="20" cy="20" r="${DOCK_RING_R}" fill="none" stroke="rgba(255,255,255,0.15)" stroke-width="3" />
                <circle id="dockRingArc" cx="20" cy="20" r="${DOCK_RING_R}" fill="none" stroke="${timer.holdHitMin ? '#6EC9A4' : '#DFB468'}" stroke-width="3" stroke-linecap="round"
                  stroke-dasharray="${DOCK_RING_CIRC.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" transform="rotate(-90 20 20)" class="timer-ring-arc" />
              </svg>
              <div class="min-w-0">
                <div class="text-xs font-medium text-[#DFB468] truncate">
                  Hold · ${escapeHtml(timer.holdLabel)}${targetBadge}
                </div>
                <div id="dockClockText" class="font-mono tabular-nums text-2xl font-bold leading-tight mt-0.5">
                  ${clockText}
                </div>
              </div>
            </div>

            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" data-action="hold-toggle-pause" class="min-h-[40px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold">
                ${timer.holdPaused ? 'Resume' : 'Pause'}
              </button>
              <button type="button" data-action="hold-reset" aria-label="Reset hold timer" class="min-h-[40px] px-2.5 rounded-lg bg-white/10 hover:bg-white/20 font-mono text-xs font-semibold">
                0
              </button>
              <button type="button" data-action="hold-save-set" class="min-h-[40px] px-3 rounded-lg bg-[#1E6B51] hover:bg-[#247E60] text-white text-xs font-semibold">
                Save <span id="dockSaveSec">${elapsedSec}</span>s
              </button>
              <button type="button" data-action="timer-dismiss" aria-label="Close timer" class="min-h-[40px] w-9 rounded-lg bg-white/10 hover:bg-white/20 text-xs">✕</button>
            </div>
          </div>
        </div>
      `;
      return;
    }

    const clockEl = document.getElementById('dockClockText');
    if (clockEl && clockEl.textContent !== clockText) clockEl.textContent = clockText;
    const arcEl = document.getElementById('dockRingArc');
    if (arcEl) arcEl.style.strokeDashoffset = offset.toFixed(2);
    const saveSecEl = document.getElementById('dockSaveSec');
    if (saveSecEl && saveSecEl.textContent !== String(elapsedSec)) saveSecEl.textContent = String(elapsedSec);
  }
}

// --- Workout Runner Actions ---
function makeSetsFromTemplateExercise(ex) {
  const count = Math.max(1, Number(ex.targetSets || 3));
  const sets = [];
  for (let i = 0; i < count; i++) {
    sets.push({
      reps: null,
      weight: null,
      durationSec: null,
      distance: null,
      tag: '',
      note: '',
      done: false
    });
  }
  return sets;
}

function startWorkoutFromTemplate(templateId, customDate = toLocalIsoDate()) {
  const tpl = state.templates.find((t) => t.id === templateId);
  if (!tpl) {
    showToast('Routine template not found.', 'error');
    return;
  }
  if (state.activeWorkout && !confirm('Replace your currently active workout draft?')) {
    return;
  }

  state.activeWorkout = {
    editingSessionId: null,
    templateId: tpl.id,
    date: customDate,
    title: tpl.name,
    category: tpl.category || 'Bodyweight',
    status: 'completed',
    startedAtMs: Date.now(),
    manualDurationMin: null,
    energyRating: null,
    warmupDone: (tpl.warmup || []).map((w) => ({ id: w.id, text: w.text, done: false })),
    cooldownDone: (tpl.cooldown || []).map((c) => ({ id: c.id, text: c.text, done: false })),
    exercises: (tpl.exercises || []).map((ex) => ({
      ...ex,
      notes: '',
      _showCues: false,
      sets: makeSetsFromTemplateExercise(ex)
    })),
    notes: '',
    _uiWarmupOpen: (tpl.warmup || []).length > 0,
    _uiCooldownOpen: false,
    _syncBackToTemplate: false
  };

  saveWorkoutDraft();
  syncWakeLockState();
  setActiveTab('today');
  showToast(`Started ${tpl.name}`, 'success');
}

function startFreestyleWorkout(customDate = toLocalIsoDate()) {
  if (state.activeWorkout && !confirm('Replace your currently active workout draft?')) {
    return;
  }

  state.activeWorkout = {
    editingSessionId: null,
    templateId: null,
    date: customDate,
    title: 'Freestyle Workout',
    category: 'Bodyweight',
    status: 'completed',
    startedAtMs: Date.now(),
    manualDurationMin: null,
    energyRating: null,
    warmupDone: [],
    cooldownDone: [],
    exercises: [],
    notes: '',
    _uiWarmupOpen: false,
    _uiCooldownOpen: false,
    _syncBackToTemplate: false
  };

  saveWorkoutDraft();
  syncWakeLockState();
  setActiveTab('today');
  openAddExerciseModal();
}

function editExistingSession(sessionId) {
  const s = state.sessions.find((x) => x.id === sessionId);
  if (!s) return;
  closeModal();

  state.activeWorkout = {
    editingSessionId: s.id,
    templateId: s.templateId || null,
    date: s.date,
    title: s.title,
    category: s.category || 'Bodyweight',
    status: s.status || 'completed',
    startedAtMs: null,
    manualDurationMin: s.durationMin || 0,
    energyRating: s.energyRating ?? null,
    warmupDone: (s.warmupDone || []).map((w) => ({ ...w })),
    cooldownDone: (s.cooldownDone || []).map((c) => ({ ...c })),
    exercises: (s.exercises || []).map((ex) => ({
      ...ex,
      _showCues: false,
      sets: (ex.sets || []).map((st) => ({ ...st }))
    })),
    notes: s.notes || '',
    _uiWarmupOpen: false,
    _uiCooldownOpen: false,
    _syncBackToTemplate: false
  };

  saveWorkoutDraft();
  setActiveTab('today');
  showToast('Editing saved workout session.', 'info');
}

function repeatSessionToday(sessionId) {
  const s = state.sessions.find((x) => x.id === sessionId);
  if (!s) return;
  closeModal();

  state.activeWorkout = {
    editingSessionId: null,
    templateId: s.templateId || null,
    date: toLocalIsoDate(),
    title: s.title,
    category: s.category || 'Bodyweight',
    status: 'completed',
    startedAtMs: Date.now(),
    manualDurationMin: null,
    energyRating: null,
    warmupDone: (s.warmupDone || []).map((w) => ({ ...w, done: false })),
    cooldownDone: (s.cooldownDone || []).map((c) => ({ ...c, done: false })),
    exercises: (s.exercises || []).map((ex) => ({
      ...ex,
      notes: '',
      _showCues: false,
      sets: (ex.sets || []).map((st) => ({
        reps: st.reps,
        weight: st.weight,
        durationSec: st.durationSec,
        distance: st.distance,
        tag: '',
        note: '',
        done: false
      }))
    })),
    notes: '',
    _uiWarmupOpen: false,
    _uiCooldownOpen: false,
    _syncBackToTemplate: false
  };

  saveWorkoutDraft();
  syncWakeLockState();
  setActiveTab('today');
  showToast(`Loaded "${s.title}" for today!`, 'success');
}

async function logRestDay(dateIso = toLocalIsoDate()) {
  const note = prompt('Optional note for your rest/recovery day (e.g., walking, stretching, sleep):', '');
  if (note === null) return;

  setSyncStatus('syncing', 'Saving rest day...');
  try {
    const res = await api.createSession({
      date: dateIso,
      title: 'Rest & Recovery Day',
      templateId: null,
      status: 'rest',
      category: 'Recovery',
      durationMin: 0,
      energyRating: null,
      warmupDone: [],
      exercises: [],
      cooldownDone: [],
      notes: note.trim()
    });
    state.sessions.unshift(res.session);
    state.sessions.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    setSyncStatus('synced', 'Neon Synced');
    showToast('Rest day logged.', 'success');
    renderCurrentView();
  } catch (err) {
    setSyncStatus('error', 'Save Failed');
    showToast(err.message, 'error');
  }
}

async function finishActiveWorkout() {
  const w = state.activeWorkout;
  if (!w) return;

  const btn = document.getElementById('finishWorkoutBtn');
  if (btn) btn.disabled = true;

  const title = (document.getElementById('activeWorkoutTitleInput')?.value || w.title || '').trim() || 'Workout Session';
  const date = document.getElementById('activeWorkoutDateInput')?.value || w.date || toLocalIsoDate();
  const category = document.getElementById('activeWorkoutCategoryInput')?.value || w.category || 'Bodyweight';
  const durationInputVal = Number(document.getElementById('activeWorkoutDurationInput')?.value);
  const autoMin = w.startedAtMs ? Math.max(1, Math.round((Date.now() - w.startedAtMs) / 60000)) : 0;
  const durationMin = Number.isFinite(durationInputVal) && durationInputVal >= 0 ? Math.round(durationInputVal) : autoMin;
  const notes = (document.getElementById('activeWorkoutNotesInput')?.value ?? w.notes ?? '').trim();
  const syncBack = Boolean(document.getElementById('syncTemplateCheckbox')?.checked);

  // Clean payload
  const cleanExercises = (w.exercises || []).map((ex) => ({
    id: ex.id,
    name: ex.name,
    section: ex.section || 'main',
    trackingType: ex.trackingType || 'reps',
    perSide: Boolean(ex.perSide),
    targetSets: ex.sets?.length || ex.targetSets || 3,
    targetReps: ex.targetReps || '',
    restSeconds: ex.restSeconds ?? 90,
    tempo: ex.tempo || '',
    muscleGroup: ex.muscleGroup || 'General',
    formCues: ex.formCues || '',
    notes: ex.notes || '',
    sets: (ex.sets || []).map((st) => ({
      reps: st.reps,
      weight: st.weight,
      durationSec: st.durationSec,
      distance: st.distance,
      tag: st.tag || '',
      note: st.note || '',
      done: Boolean(st.done)
    }))
  }));

  const payload = {
    date,
    title,
    templateId: w.templateId || null,
    status: w.status === 'rest' ? 'rest' : 'completed',
    category,
    durationMin,
    energyRating: w.energyRating ?? null,
    warmupDone: w.warmupDone || [],
    exercises: cleanExercises,
    cooldownDone: w.cooldownDone || [],
    notes
  };

  setSyncStatus('syncing', 'Saving to Neon...');
  try {
    let saved;
    if (w.editingSessionId) {
      const res = await api.updateSession(w.editingSessionId, payload);
      saved = res.session;
      const idx = state.sessions.findIndex((s) => s.id === saved.id);
      if (idx >= 0) state.sessions[idx] = saved;
      else state.sessions.unshift(saved);
    } else {
      const res = await api.createSession(payload);
      saved = res.session;
      state.sessions.unshift(saved);
    }
    state.sessions.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);

    // Optional: sync changes back into the routine template
    if (syncBack && w.templateId) {
      const tpl = state.templates.find((t) => t.id === w.templateId);
      if (tpl) {
        const updatedTpl = await api.updateTemplate(tpl.id, {
          name: tpl.name,
          shortCode: tpl.shortCode,
          category,
          description: tpl.description,
          targetDurationMin: tpl.targetDurationMin,
          warmup: (w.warmupDone || []).map((x) => ({ id: x.id, text: x.text })),
          cooldown: (w.cooldownDone || []).map((x) => ({ id: x.id, text: x.text })),
          exercises: cleanExercises.map((ex) => ({
            id: ex.id,
            name: ex.name,
            section: ex.section,
            trackingType: ex.trackingType,
            perSide: ex.perSide,
            targetSets: ex.sets.length || ex.targetSets,
            targetReps: ex.targetReps,
            restSeconds: ex.restSeconds,
            tempo: ex.tempo,
            muscleGroup: ex.muscleGroup,
            formCues: ex.formCues
          })),
          archived: tpl.archived,
          sortOrder: tpl.sortOrder
        });
        const tIdx = state.templates.findIndex((t) => t.id === tpl.id);
        if (tIdx >= 0) state.templates[tIdx] = updatedTpl.template;
      }
    }

    state.activeWorkout = null;
    state.discardArmed = false;
    saveWorkoutDraft();
    timer.dismissDock();
    syncWakeLockState();
    setSyncStatus('synced', 'Synced');
    showToast(w.editingSessionId ? 'Session updated.' : 'Workout saved!', 'success');
    if (!w.editingSessionId) celebrateWorkoutSaved();
    renderCurrentView();
  } catch (err) {
    if (btn) btn.disabled = false;
    setSyncStatus('error', 'Save Failed');
    showToast(err.message || 'Failed to save workout.', 'error');
  }
}

// --- Add Exercise Modal (for Active Workout) ---
function openAddExerciseModal() {
  const knownNames = new Map();
  for (const lib of EXERCISE_LIBRARY) {
    knownNames.set(lib.name.toLowerCase(), lib);
  }
  for (const tpl of state.templates) {
    for (const ex of tpl.exercises || []) {
      if (!knownNames.has(ex.name.toLowerCase())) {
        knownNames.set(ex.name.toLowerCase(), ex);
      }
    }
  }
  const allOptions = [...knownNames.values()];

  const renderList = (query = '') => {
    const q = query.trim().toLowerCase();
    const matches = allOptions.filter(
      (ex) =>
        !q ||
        ex.name.toLowerCase().includes(q) ||
        (ex.muscleGroup || '').toLowerCase().includes(q)
    );
    return matches
      .slice(0, 30)
      .map(
        (ex) => `
        <button
          type="button"
          data-action="pick-library-exercise"
          data-ex-json="${escapeHtml(JSON.stringify(ex))}"
          class="w-full text-left py-3 px-3.5 hover:bg-elevated flex items-center justify-between gap-3 transition-colors"
        >
          <div class="min-w-0">
            <div class="font-semibold text-sm text-ink truncate">${escapeHtml(ex.name)}</div>
            <div class="text-xs text-slateink">${escapeHtml(ex.muscleGroup || 'General')} · ${ex.trackingType === 'weight_reps' ? 'Weighted' : ex.trackingType === 'time' ? 'Timed Hold' : ex.trackingType === 'distance_time' ? 'Cardio' : 'Bodyweight / Reps'}</div>
          </div>
          <span class="text-xs font-semibold text-pine dark:text-[#6EC9A4] shrink-0">+ Add</span>
        </button>
      `
      )
      .join('');
  };

  openModal(
    `
      <div class="px-5 py-4 border-b border-borderline flex items-center justify-between gap-3 shrink-0">
        <h3 class="font-display text-lg font-semibold text-ink">Add Exercise</h3>
        <button type="button" data-action="close-modal" aria-label="Close dialog" class="h-9 w-9 rounded-lg text-slateink hover:text-ink hover:bg-elevated flex items-center justify-center">✕</button>
      </div>

      <div class="p-5 overflow-y-auto space-y-4 flex-1">
        <form id="customExerciseQuickForm" class="p-3.5 rounded-lg bg-pine-soft/55 border border-pine/25 space-y-2.5">
          <div class="text-xs font-semibold text-pine dark:text-[#6EC9A4]">Create custom exercise</div>
          <div class="flex flex-col sm:flex-row gap-2">
            <input id="customExNameInput" type="text" required placeholder="Exercise name (e.g., Incline Push-Ups, Cable Row)..." class="flex-1 min-h-[40px] px-3 text-base sm:text-sm bg-surface border border-borderline rounded-lg text-ink" />
            <select id="customExModeSelect" aria-label="Tracking mode" class="min-h-[40px] px-3 text-base sm:text-xs font-semibold bg-surface border border-borderline rounded-lg text-ink">
              <option value="reps">Bodyweight / Reps</option>
              <option value="weight_reps">Weighted (${state.settings.weightUnit})</option>
              <option value="time">Timed Hold (sec)</option>
              <option value="distance_time">Cardio (Dist+Min)</option>
            </select>
            <button type="submit" class="btn-primary btn-compact whitespace-nowrap">Add Custom</button>
          </div>
        </form>

        <div class="space-y-2.5">
          <input id="librarySearchInput" type="text" aria-label="Search exercise library" placeholder="Search floor, calisthenics, gym, or cardio library..." class="w-full min-h-[42px] px-3.5 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink" />
          <div id="libraryResultsList" class="divide-y divide-borderline border border-borderline rounded-lg max-h-72 overflow-y-auto no-scrollbar">
            ${renderList('')}
          </div>
        </div>
      </div>
    `,
    { maxWidthClass: 'sm:max-w-xl' }
  );

  const searchInput = document.getElementById('librarySearchInput');
  const resultsEl = document.getElementById('libraryResultsList');
  searchInput?.addEventListener('input', () => {
    resultsEl.innerHTML = renderList(searchInput.value) || `<p class="text-xs text-slateink text-center py-4">No library matches — add it above as a custom exercise!</p>`;
  });

  document.getElementById('customExerciseQuickForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('customExNameInput').value.trim();
    const trackingType = document.getElementById('customExModeSelect').value;
    if (!name || !state.activeWorkout) return;
    addExerciseToActiveWorkout({
      name,
      section: 'main',
      trackingType,
      perSide: false,
      targetSets: trackingType === 'distance_time' ? 1 : 3,
      targetReps: trackingType === 'time' ? '30–45 sec' : trackingType === 'distance_time' ? '20 min' : '8–12',
      restSeconds: state.settings.defaultRestSec || 90,
      muscleGroup: 'Custom',
      formCues: ''
    });
    closeModal();
  });

  setTimeout(() => searchInput?.focus(), 40);
}

function addExerciseToActiveWorkout(ex) {
  if (!state.activeWorkout) return;
  state.activeWorkout.exercises.push({
    id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: ex.name,
    section: ex.section || 'main',
    trackingType: ex.trackingType || 'reps',
    perSide: Boolean(ex.perSide),
    targetSets: ex.targetSets || 3,
    targetReps: ex.targetReps || '8–12',
    restSeconds: ex.restSeconds ?? state.settings.defaultRestSec ?? 90,
    tempo: ex.tempo || '',
    muscleGroup: ex.muscleGroup || 'General',
    formCues: ex.formCues || '',
    notes: '',
    _showCues: false,
    sets: makeSetsFromTemplateExercise(ex)
  });
  saveWorkoutDraft();
  renderCurrentView();
  showToast(`Added ${ex.name}`, 'success');
}

// --- Timer Studio Modal (Countdown / Stopwatch / Tempo Pacer) ---
function openTimerStudioModal(initialTab = state.timerStudioTab || 'rest') {
  state.timerStudioOpen = true;
  state.timerStudioTab = initialTab;

  openModal(
    `
      <div class="px-5 py-4 border-b border-borderline flex items-center justify-between gap-3 shrink-0">
        <h3 class="font-display text-lg font-semibold text-ink">Timer & Tempo Pacer</h3>
        <button type="button" data-action="close-modal" aria-label="Close dialog" class="h-9 w-9 rounded-lg text-slateink hover:text-ink hover:bg-elevated flex items-center justify-center">✕</button>
      </div>

      <div class="p-5 overflow-y-auto space-y-5 flex-1">
        <div class="grid grid-cols-3 gap-1 p-1 rounded-lg bg-elevated border border-borderline">
          <button type="button" data-action="studio-tab" data-tab="rest" class="studio-tab-btn py-2 rounded-md text-xs font-semibold">Countdown</button>
          <button type="button" data-action="studio-tab" data-tab="stopwatch" class="studio-tab-btn py-2 rounded-md text-xs font-semibold">Stopwatch</button>
          <button type="button" data-action="studio-tab" data-tab="tempo" class="studio-tab-btn py-2 rounded-md text-xs font-semibold">Tempo Pacer</button>
        </div>

        <div id="timerStudioBody"></div>
      </div>
    `,
    { maxWidthClass: 'sm:max-w-lg' }
  );

  renderTimerStudioTab();
}

function renderTimerStudioTab() {
  const tab = state.timerStudioTab;
  document.querySelectorAll('.studio-tab-btn').forEach((b) => {
    const active = b.dataset.tab === tab;
    b.className = `studio-tab-btn py-2 rounded-lg text-xs font-semibold transition-colors ${
      active ? 'bg-pine text-white shadow-sm' : 'text-slateink hover:text-ink'
    }`;
  });

  const body = document.getElementById('timerStudioBody');
  if (!body) return;

  if (tab === 'rest') {
    const presets = [
      { label: '30s', sec: 30 },
      { label: '45s', sec: 45 },
      { label: '60s', sec: 60 },
      { label: '90s', sec: 90 },
      { label: '2 min', sec: 120 },
      { label: '3 min', sec: 180 },
      { label: '15 min', sec: 900 },
      { label: '20 min', sec: 1200 }
    ];

    body.innerHTML = `
      <div class="space-y-4">
        <p class="text-xs text-slateink">Start a rest or conditioning countdown (runs in the floating dock while you keep logging sets).</p>
        <div class="grid grid-cols-4 gap-2">
          ${presets
            .map(
              (p) => `
              <button type="button" data-action="studio-start-rest" data-sec="${p.sec}" data-label="${p.label} Timer" class="py-3 rounded-xl bg-elevated hover:bg-pine-soft border border-borderline hover:border-pine/50 font-mono text-xs font-bold text-ink transition-colors">
                ${p.label}
              </button>
            `
            )
            .join('')}
        </div>

        <form id="customRestForm" class="flex items-center gap-2 pt-2">
          <input id="customRestMin" type="number" inputmode="numeric" min="0" max="120" value="1" class="w-20 px-3 py-2 text-base sm:text-sm font-mono bg-elevated border border-borderline rounded-xl text-ink text-center" />
          <span class="text-xs text-slateink">min</span>
          <input id="customRestSec" type="number" inputmode="numeric" min="0" max="59" value="30" class="w-20 px-3 py-2 text-base sm:text-sm font-mono bg-elevated border border-borderline rounded-xl text-ink text-center" />
          <span class="text-xs text-slateink">sec</span>
          <button type="submit" class="flex-1 py-2.5 px-4 rounded-xl bg-pine hover:bg-pine-hover text-white text-xs font-semibold">Start Custom</button>
        </form>
      </div>
    `;

    document.getElementById('customRestForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const m = Number(document.getElementById('customRestMin').value || 0);
      const s = Number(document.getElementById('customRestSec').value || 0);
      const total = m * 60 + s;
      if (total < 5) {
        showToast('Enter at least 5 seconds.', 'error');
        return;
      }
      timer.startRest(total, 'Custom Timer');
      closeModal();
    });
    return;
  }

  if (tab === 'stopwatch') {
    body.innerHTML = `
      <div class="text-center space-y-5 py-3">
        <div id="studioStopwatchReadout" class="font-mono tabular-nums text-5xl font-bold text-ink">
          ${formatClock(timer.getStudioStopwatchSec())}
        </div>
        <div class="flex items-center justify-center gap-3">
          <button type="button" data-action="studio-sw-toggle" id="studioSwToggleBtn" class="px-6 py-3 rounded-xl bg-pine hover:bg-pine-hover text-white text-sm font-semibold min-w-[120px]">
            ${timer.studioSwRunning ? 'Pause' : 'Start'}
          </button>
          <button type="button" data-action="studio-sw-reset" class="px-5 py-3 rounded-xl bg-elevated border border-borderline text-sm font-semibold text-ink">
            Reset
          </button>
        </div>
      </div>
    `;
    return;
  }

  // Tempo Pacer Tab
  body.innerHTML = `
    <div class="space-y-4">
      <p class="text-xs text-slateink">Audio metronome for controlled eccentric reps (distinct tone for Lower · Pause · Push).</p>

      <div class="grid grid-cols-3 gap-2">
        <button type="button" data-action="tempo-preset" data-l="3" data-p="1" data-u="1" class="py-2 px-2 rounded-xl bg-elevated border border-borderline hover:border-pine/50 text-xs font-semibold text-ink">
          3-1-1 <span class="block text-[10px] font-normal text-slateink">Tempo Push-Ups</span>
        </button>
        <button type="button" data-action="tempo-preset" data-l="4" data-p="1" data-u="1" class="py-2 px-2 rounded-xl bg-elevated border border-borderline hover:border-pine/50 text-xs font-semibold text-ink">
          4-1-1 <span class="block text-[10px] font-normal text-slateink">4s Progression</span>
        </button>
        <button type="button" data-action="tempo-preset" data-l="3" data-p="0" data-u="3" class="py-2 px-2 rounded-xl bg-elevated border border-borderline hover:border-pine/50 text-xs font-semibold text-ink">
          3-0-3 <span class="block text-[10px] font-normal text-slateink">Isometric Curls</span>
        </button>
      </div>

      <div class="grid grid-cols-3 gap-2.5 text-center">
        <div>
          <label class="block text-[10px] font-bold uppercase text-slateink mb-1">Lower (s)</label>
          <input id="tempoLowerInput" type="number" min="1" max="8" value="${timer.tempoLowerSec}" class="w-full py-2 text-base sm:text-sm font-mono font-bold text-center bg-elevated border border-borderline rounded-xl text-ink" />
        </div>
        <div>
          <label class="block text-[10px] font-bold uppercase text-slateink mb-1">Pause (s)</label>
          <input id="tempoPauseInput" type="number" min="0" max="5" value="${timer.tempoPauseSec}" class="w-full py-2 text-base sm:text-sm font-mono font-bold text-center bg-elevated border border-borderline rounded-xl text-ink" />
        </div>
        <div>
          <label class="block text-[10px] font-bold uppercase text-slateink mb-1">Push (s)</label>
          <input id="tempoPushInput" type="number" min="1" max="6" value="${timer.tempoPushSec}" class="w-full py-2 text-base sm:text-sm font-mono font-bold text-center bg-elevated border border-borderline rounded-xl text-ink" />
        </div>
      </div>

      <div id="tempoLiveBox" class="rounded-xl py-5 px-4 text-center border border-borderline bg-elevated/60 flex flex-col items-center justify-center relative overflow-hidden">
        <div class="relative w-36 h-36 flex items-center justify-center mb-1">
          <svg viewBox="0 0 120 120" class="absolute inset-0 w-full h-full">
            <circle cx="60" cy="60" r="52" fill="none" stroke="var(--border-subtle)" stroke-width="2" stroke-dasharray="4 4" />
            <circle id="tempoOrb" cx="60" cy="60" r="46" fill="var(--pine-soft)" stroke="var(--pine-bright)" stroke-width="3" class="tempo-orb" />
          </svg>
          <div class="relative z-10 text-center">
            <div id="tempoPhaseLabel" class="text-[11px] font-bold uppercase tracking-[0.16em] text-slateink">Ready</div>
            <div id="tempoCountBig" class="font-mono tabular-nums text-4xl font-bold text-ink leading-tight mt-0.5">${timer.tempoLowerSec}-${timer.tempoPauseSec}-${timer.tempoPushSec}</div>
          </div>
        </div>
        <div id="tempoRepLabel" class="text-xs font-mono text-slateink">Tap start to pace your reps</div>
      </div>

      <button type="button" data-action="tempo-toggle" id="tempoToggleBtn" class="btn-primary w-full">
        ${timer.tempoRunning ? 'Stop Tempo Pacer' : 'Start Tempo Pacer'}
      </button>
    </div>
  `;

  ['tempoLowerInput', 'tempoPauseInput', 'tempoPushInput'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      timer.configureTempo(
        document.getElementById('tempoLowerInput').value,
        document.getElementById('tempoPauseInput').value,
        document.getElementById('tempoPushInput').value
      );
    });
  });

  updateTimerStudioLiveDisplay();
}

function updateTimerStudioLiveDisplay() {
  const swEl = document.getElementById('studioStopwatchReadout');
  if (swEl) {
    swEl.textContent = formatClock(timer.getStudioStopwatchSec());
    const btn = document.getElementById('studioSwToggleBtn');
    if (btn) btn.textContent = timer.studioSwRunning ? 'Pause' : 'Start';
  }

  const phaseEl = document.getElementById('tempoPhaseLabel');
  const countEl = document.getElementById('tempoCountBig');
  const repEl = document.getElementById('tempoRepLabel');
  const orbEl = document.getElementById('tempoOrb');
  const toggleBtn = document.getElementById('tempoToggleBtn');
  if (phaseEl && countEl && repEl) {
    if (timer.tempoRunning) {
      const phaseNames = { lower: 'LOWER', pause: 'PAUSE', push: 'PUSH', top: 'TOP' };
      const phaseColors = {
        lower: 'text-[#8C611D] dark:text-[#DFB468]',
        pause: 'text-ink',
        push: 'text-pine dark:text-[#6EC9A4]'
      };
      phaseEl.textContent = phaseNames[timer.tempoPhase] || 'PACE';
      phaseEl.className = `text-[11px] font-bold uppercase tracking-[0.16em] ${phaseColors[timer.tempoPhase] || 'text-ink'}`;
      countEl.textContent = String(timer.tempoPhaseSecLeft);
      repEl.textContent = `Rep #${timer.tempoRepCount}`;
      if (toggleBtn) toggleBtn.textContent = 'Stop Tempo Pacer';

      // Kinetic concentric orb: contracts smoothly during Lower, holds on Pause, springs open on Push
      const stepKey = `${timer.tempoRepCount}-${timer.tempoPhase}-${timer.tempoPhaseSecLeft}`;
      if (orbEl && stepKey !== lastTempoStepKey) {
        lastTempoStepKey = stepKey;
        if (timer.tempoPhase === 'lower' && timer.tempoPhaseSecLeft === timer.tempoLowerSec) {
          orbEl.style.transition = `transform ${timer.tempoLowerSec * 0.92}s cubic-bezier(0.4, 0, 0.2, 1), stroke 0.2s ease`;
          orbEl.style.stroke = '#C28E3B';
          orbEl.style.transform = 'scale(0.56)';
        } else if (timer.tempoPhase === 'pause') {
          orbEl.style.transition = 'transform 0.2s ease, stroke 0.2s ease';
          orbEl.style.stroke = '#DFB468';
          orbEl.style.transform = 'scale(0.56)';
        } else if (timer.tempoPhase === 'push') {
          orbEl.style.transition = `transform ${Math.max(0.35, timer.tempoPushSec * 0.65)}s cubic-bezier(0.34, 1.45, 0.64, 1), stroke 0.2s ease`;
          orbEl.style.stroke = 'var(--pine-bright)';
          orbEl.style.transform = 'scale(1.04)';
        }
      }
    } else {
      lastTempoStepKey = '';
      phaseEl.textContent = 'Ready';
      phaseEl.className = 'text-[11px] font-bold uppercase tracking-[0.16em] text-slateink';
      countEl.textContent = `${timer.tempoLowerSec}-${timer.tempoPauseSec}-${timer.tempoPushSec}`;
      repEl.textContent = 'Tap start to pace your reps';
      if (toggleBtn) toggleBtn.textContent = 'Start Tempo Pacer';
      if (orbEl) {
        orbEl.style.transition = 'transform 0.3s ease, stroke 0.2s ease';
        orbEl.style.stroke = 'var(--pine-bright)';
        orbEl.style.transform = 'scale(0.86)';
      }
    }
  }
}

// --- Settings & Vault Modal ---
function openVaultSettingsModal() {
  const s = state.settings;
  openModal(
    `
      <div class="px-5 py-4 border-b border-borderline flex items-center justify-between gap-3 shrink-0">
        <h3 class="font-display text-lg font-semibold text-ink">Settings & Cloud Sync</h3>
        <button type="button" data-action="close-modal" aria-label="Close dialog" class="h-9 w-9 rounded-lg text-slateink hover:text-ink hover:bg-elevated flex items-center justify-center">✕</button>
      </div>

      <form id="settingsForm" class="p-5 overflow-y-auto space-y-4 flex-1">
        <div>
          <label class="block text-xs font-semibold text-ink mb-1">Active Plan Name</label>
          <input name="activePlanName" type="text" required value="${escapeHtml(s.activePlanName)}" class="w-full min-h-[42px] px-3 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink" />
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label class="block text-xs font-semibold text-ink mb-1">Weight Unit</label>
            <select name="weightUnit" class="w-full min-h-[42px] px-3 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink">
              <option value="kg" ${s.weightUnit === 'kg' ? 'selected' : ''}>Kilograms (kg)</option>
              <option value="lb" ${s.weightUnit === 'lb' ? 'selected' : ''}>Pounds (lb)</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-ink mb-1">Week Starts On</label>
            <select name="weekStartDay" class="w-full min-h-[42px] px-3 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink">
              ${DAY_NAMES_FULL.map((name, idx) => `<option value="${idx}" ${Number(s.weekStartDay) === idx ? 'selected' : ''}>${name}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-ink mb-1">Weekly Goal Days</label>
            <input name="weeklyGoalDays" type="number" min="1" max="7" value="${s.weeklyGoalDays}" class="w-full min-h-[42px] px-3 text-base sm:text-sm font-mono bg-elevated border border-borderline rounded-lg text-ink" />
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-semibold text-ink mb-1">Default Rest Timer (sec)</label>
            <input name="defaultRestSec" type="number" min="15" max="600" value="${s.defaultRestSec}" class="w-full min-h-[42px] px-3 text-base sm:text-sm font-mono bg-elevated border border-borderline rounded-lg text-ink" />
          </div>
          <div class="space-y-2.5 pt-1">
            <label class="flex items-center gap-2.5 text-xs text-ink cursor-pointer">
              <input name="timerSound" type="checkbox" ${s.timerSound ? 'checked' : ''} class="w-4 h-4 rounded accent-[#154A38]" />
              <span>Play chime when rest or hold completes</span>
            </label>
            <label class="flex items-center gap-2.5 text-xs text-ink cursor-pointer">
              <input name="timerVibrate" type="checkbox" ${s.timerVibrate ? 'checked' : ''} class="w-4 h-4 rounded accent-[#154A38]" />
              <span>Vibrate phone on timer cues (Android)</span>
            </label>
            <label class="flex items-center gap-2.5 text-xs text-ink cursor-pointer">
              <input name="keepScreenAwake" type="checkbox" ${s.keepScreenAwake ? 'checked' : ''} class="w-4 h-4 rounded accent-[#154A38]" />
              <span>Keep screen awake during workouts</span>
            </label>
          </div>
        </div>

        <div class="pt-4 border-t border-borderline flex flex-wrap items-center justify-between gap-3">
          <div class="text-xs">
            <div class="font-semibold text-ink">Neon PostgreSQL Sync</div>
            <div id="vaultHealthDetail" class="text-slateink mt-0.5">Checking connection...</div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" data-action="export-json" class="btn-secondary btn-compact">Backup JSON</button>
            <button type="button" data-action="lock-vault" class="btn-secondary btn-compact text-red-600 dark:text-red-400">Lock Ledger</button>
          </div>
        </div>
      </form>

      <div class="px-5 py-3.5 border-t border-borderline flex items-center justify-end gap-2 shrink-0">
        <button type="button" data-action="close-modal" class="btn-secondary btn-compact">Cancel</button>
        <button type="submit" form="settingsForm" class="btn-primary btn-compact">Save Settings</button>
      </div>
    `,
    { maxWidthClass: 'sm:max-w-xl' }
  );

  api.getHealth().then((h) => {
    const el = document.getElementById('vaultHealthDetail');
    if (el) {
      el.textContent = h.database === 'connected' ? 'Connected to Neon PostgreSQL · Passcode Vault Active' : h.hint || 'Check Neon connection';
    }
  }).catch(() => {});

  document.getElementById('settingsForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const payload = {
      activePlanName: String(fd.get('activePlanName') || '').trim(),
      weightUnit: String(fd.get('weightUnit') || 'kg'),
      weekStartDay: Number(fd.get('weekStartDay')),
      weeklyGoalDays: Number(fd.get('weeklyGoalDays')),
      defaultRestSec: Number(fd.get('defaultRestSec')),
      timerSound: fd.get('timerSound') === 'on',
      timerVibrate: fd.get('timerVibrate') === 'on',
      keepScreenAwake: fd.get('keepScreenAwake') === 'on'
    };
    setSyncStatus('syncing', 'Saving settings...');
    try {
      const updated = await api.updateSettings(payload);
      state.settings = { ...state.settings, ...updated };
      document.getElementById('headerPlanSubtitle').textContent = state.settings.activePlanName;
      setSyncStatus('synced', 'Neon Synced');
      syncWakeLockState();
      closeModal();
      renderCurrentView();
      showToast('Settings saved.', 'success');
    } catch (err) {
      setSyncStatus('error', 'Save Failed');
      showToast(err.message, 'error');
    }
  });
}

// --- Benchmarks & Progression Rules Modals ---
function openManageBenchmarksModal() {
  const benchmarks = state.settings.benchmarks || [];
  const rowHtml = (b = {}) => `
    <div class="bench-row grid grid-cols-12 gap-2 items-center">
      <input data-b-field="id" type="hidden" value="${escapeHtml(b.id || '')}" />
      <input data-b-field="name" type="text" required value="${escapeHtml(b.name || '')}" placeholder="Benchmark (e.g., Bench Press 1RM)" class="col-span-6 px-2.5 py-2 text-base sm:text-xs bg-elevated border border-borderline rounded-lg text-ink" />
      <input data-b-field="unit" type="text" value="${escapeHtml(b.unit || '')}" placeholder="kg / reps / sec" class="col-span-3 px-2.5 py-2 text-base sm:text-xs font-mono bg-elevated border border-borderline rounded-lg text-ink" />
      <input data-b-field="placeholder" type="text" value="${escapeHtml(b.placeholder || '')}" placeholder="Hint" class="col-span-2 px-2 py-2 text-base sm:text-xs bg-elevated border border-borderline rounded-lg text-ink" />
      <button type="button" data-action="remove-bench-row" class="col-span-1 py-2 text-slateink hover:text-red-500 text-xs">✕</button>
    </div>
  `;

  openModal(
    `
      <div class="px-5 py-4 border-b border-borderline flex items-center justify-between shrink-0">
        <h3 class="font-display text-lg font-semibold text-ink">Edit Benchmark Columns</h3>
        <button type="button" data-action="close-modal" aria-label="Close dialog" class="h-9 w-9 rounded-lg text-slateink hover:text-ink hover:bg-elevated flex items-center justify-center">✕</button>
      </div>
      <form id="benchmarksForm" class="p-5 overflow-y-auto space-y-3 flex-1">
        <p class="text-xs text-slateink">Define any metrics you want in your Weekly Check-In table (push-ups max, hollow hold, bench press, pull-ups, etc.).</p>
        <div id="benchmarksRows" class="space-y-2">${benchmarks.map(rowHtml).join('')}</div>
        <button type="button" id="addBenchmarkRowBtn" class="text-xs font-semibold text-pine dark:text-[#6EC9A4] hover:underline">+ Add Column</button>
      </form>
      <div class="px-5 py-3.5 border-t border-borderline flex justify-end gap-2 shrink-0">
        <button type="button" data-action="close-modal" class="btn-secondary btn-compact">Cancel</button>
        <button type="submit" form="benchmarksForm" class="btn-primary btn-compact">Save Columns</button>
      </div>
    `,
    { maxWidthClass: 'sm:max-w-xl' }
  );

  document.getElementById('addBenchmarkRowBtn')?.addEventListener('click', () => {
    document.getElementById('benchmarksRows').insertAdjacentHTML('beforeend', rowHtml({}));
  });

  document.getElementById('benchmarksForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const list = [];
    document.querySelectorAll('#benchmarksRows .bench-row').forEach((row) => {
      const name = row.querySelector('[data-b-field="name"]').value.trim();
      if (!name) return;
      list.push({
        id: row.querySelector('[data-b-field="id"]').value.trim() || undefined,
        name,
        unit: row.querySelector('[data-b-field="unit"]').value.trim(),
        placeholder: row.querySelector('[data-b-field="placeholder"]').value.trim()
      });
    });
    try {
      const updated = await api.updateSettings({ benchmarks: list });
      state.settings = { ...state.settings, ...updated };
      closeModal();
      renderCurrentView();
      showToast('Benchmarks updated.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

function openProgressionRulesModal() {
  const rulesText = (state.settings.progressionRules || []).join('\n');
  openModal(
    `
      <div class="px-5 py-4 border-b border-borderline flex items-center justify-between shrink-0">
        <h3 class="font-display text-lg font-semibold text-ink">Edit Progression Rules</h3>
        <button type="button" data-action="close-modal" aria-label="Close dialog" class="h-9 w-9 rounded-lg text-slateink hover:text-ink hover:bg-elevated flex items-center justify-center">✕</button>
      </div>
      <form id="rulesForm" class="p-5 space-y-3">
        <label class="block text-xs text-slateink">Enter one progression rule per line:</label>
        <textarea name="rules" rows="6" class="w-full px-3 py-2.5 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink">${escapeHtml(rulesText)}</textarea>
      </form>
      <div class="px-5 py-3.5 border-t border-borderline flex justify-end gap-2">
        <button type="button" data-action="close-modal" class="btn-secondary btn-compact">Cancel</button>
        <button type="submit" form="rulesForm" class="btn-primary btn-compact">Save Rules</button>
      </div>
    `,
    { maxWidthClass: 'sm:max-w-lg' }
  );

  document.getElementById('rulesForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const lines = String(new FormData(e.target).get('rules') || '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const updated = await api.updateSettings({ progressionRules: lines });
      state.settings = { ...state.settings, ...updated };
      closeModal();
      renderCurrentView();
      showToast('Progression rules updated.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// --- Template Editor Modal Bindings ---
function openTemplateEditor(tpl = null) {
  openModal(buildTemplateEditorModalHtml(tpl), { maxWidthClass: 'sm:max-w-2xl' });

  document.getElementById('addTplExerciseRowBtn')?.addEventListener('click', () => {
    const container = document.getElementById('tplExerciseRows');
    container.insertAdjacentHTML('beforeend', buildTemplateExerciseRowHtml({}, container.children.length));
  });

  document.getElementById('templateEditorForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const tplId = form.dataset.templateId;
    const fd = new FormData(form);

    const exercises = [];
    form.querySelectorAll('.tpl-ex-row').forEach((row) => {
      const name = row.querySelector('[data-tpl-field="name"]').value.trim();
      if (!name) return;
      exercises.push({
        name,
        section: row.querySelector('[data-tpl-field="section"]').value,
        trackingType: row.querySelector('[data-tpl-field="trackingType"]').value,
        targetSets: Number(row.querySelector('[data-tpl-field="targetSets"]').value || 3),
        targetReps: row.querySelector('[data-tpl-field="targetReps"]').value.trim() || '8–12',
        restSeconds: Number(row.querySelector('[data-tpl-field="restSeconds"]').value || 90),
        muscleGroup: row.querySelector('[data-tpl-field="muscleGroup"]').value.trim() || 'General',
        formCues: row.querySelector('[data-tpl-field="formCues"]').value.trim(),
        perSide: row.querySelector('[data-tpl-field="perSide"]').checked
      });
    });

    const parseLines = (raw) =>
      String(raw || '')
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((text) => ({ text }));

    const payload = {
      name: String(fd.get('name') || '').trim(),
      shortCode: String(fd.get('shortCode') || '').trim(),
      category: String(fd.get('category') || 'Bodyweight'),
      description: String(fd.get('description') || '').trim(),
      targetDurationMin: Number(fd.get('targetDurationMin') || 60),
      warmup: parseLines(fd.get('warmup')),
      cooldown: parseLines(fd.get('cooldown')),
      exercises
    };

    setSyncStatus('syncing', 'Saving routine...');
    try {
      if (tplId) {
        const res = await api.updateTemplate(tplId, payload);
        const idx = state.templates.findIndex((t) => t.id === tplId);
        if (idx >= 0) state.templates[idx] = res.template;
      } else {
        const res = await api.createTemplate(payload);
        state.templates.push(res.template);
      }
      setSyncStatus('synced', 'Neon Synced');
      closeModal();
      renderCurrentView();
      showToast(tplId ? 'Routine updated.' : 'Routine created!', 'success');
    } catch (err) {
      setSyncStatus('error', 'Save Failed');
      showToast(err.message, 'error');
    }
  });
}

// --- Check-In Modal Bindings ---
function openCheckinModal(existing = null) {
  openModal(buildCheckinModalHtml(state, existing), { maxWidthClass: 'sm:max-w-xl' });

  document.getElementById('checkinForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const id = form.dataset.checkinId;
    const fd = new FormData(form);
    const metrics = {};
    form.querySelectorAll('[data-bench-id]').forEach((input) => {
      const val = input.value.trim();
      if (val !== '') metrics[input.dataset.benchId] = val;
    });

    const bwRaw = String(fd.get('bodyWeight') || '').trim();
    const payload = {
      label: String(fd.get('label') || '').trim(),
      weekStart: String(fd.get('weekStart') || '').trim(),
      daysCompleted: Number(fd.get('daysCompleted') || 0),
      daysTarget: Number(fd.get('daysTarget') || 7),
      bodyWeight: bwRaw === '' ? null : Number(bwRaw),
      metrics,
      notes: String(fd.get('notes') || '').trim()
    };

    setSyncStatus('syncing', 'Saving check-in...');
    try {
      if (id) {
        const res = await api.updateCheckin(id, payload);
        const idx = state.checkins.findIndex((c) => c.id === id);
        if (idx >= 0) state.checkins[idx] = res.checkin;
      } else {
        const res = await api.createCheckin(payload);
        state.checkins.unshift(res.checkin);
      }
      state.checkins.sort((a, b) => b.weekStart.localeCompare(a.weekStart));
      setSyncStatus('synced', 'Neon Synced');
      closeModal();
      renderCurrentView();
      showToast(id ? 'Check-in updated.' : 'Weekly check-in saved!', 'success');
    } catch (err) {
      setSyncStatus('error', 'Save Failed');
      showToast(err.message, 'error');
    }
  });
}

// --- Exports ---
function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// --- Global Delegated Click / Change / Input Handlers ---
document.addEventListener('click', async (e) => {
  const navBtn = e.target.closest('[data-nav-tab]');
  if (navBtn) {
    setActiveTab(navBtn.dataset.navTab);
    return;
  }

  const el = e.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;

  if (action === 'close-modal') {
    state.timerStudioOpen = false;
    closeModal();
    return;
  }

  // Today / Runner Actions
  if (action === 'start-template') {
    startWorkoutFromTemplate(el.dataset.id);
    return;
  }
  if (action === 'start-freestyle') {
    startFreestyleWorkout();
    return;
  }
  if (action === 'log-rest-day') {
    await logRestDay();
    return;
  }
  if (action === 'inspect-day') {
    const iso = el.dataset.date;
    const logs = state.sessions.filter((s) => s.date === iso);
    if (logs.length > 0) {
      openModal(buildSessionInspectorModalHtml(logs[0], state.settings.weightUnit), { maxWidthClass: 'sm:max-w-xl' });
    } else if (iso === toLocalIsoDate()) {
      showToast('No workout logged yet today — tap Start below!', 'info');
    } else {
      showToast(`No session logged on ${iso}.`, 'info');
    }
    return;
  }

  if (action === 'toggle-runner-section' && state.activeWorkout) {
    if (el.dataset.section === 'warmup') state.activeWorkout._uiWarmupOpen = !state.activeWorkout._uiWarmupOpen;
    if (el.dataset.section === 'cooldown') state.activeWorkout._uiCooldownOpen = !state.activeWorkout._uiCooldownOpen;
    saveWorkoutDraft();
    renderCurrentView();
    return;
  }
  if (action === 'check-all-warmup' && state.activeWorkout) {
    state.activeWorkout.warmupDone.forEach((x) => (x.done = true));
    saveWorkoutDraft();
    renderCurrentView();
    return;
  }
  if (action === 'add-warmup-item' && state.activeWorkout) {
    const text = prompt('Add warm-up item:');
    if (text && text.trim()) {
      state.activeWorkout.warmupDone.push({ id: `wu-${Date.now()}`, text: text.trim(), done: false });
      saveWorkoutDraft();
      renderCurrentView();
    }
    return;
  }
  if (action === 'check-all-cooldown' && state.activeWorkout) {
    state.activeWorkout.cooldownDone.forEach((x) => (x.done = true));
    saveWorkoutDraft();
    renderCurrentView();
    return;
  }
  if (action === 'set-energy' && state.activeWorkout) {
    const val = Number(el.dataset.val);
    state.activeWorkout.energyRating = state.activeWorkout.energyRating === val ? null : val;
    saveWorkoutDraft();
    renderCurrentView();
    return;
  }

  if (action === 'toggle-set-done' && state.activeWorkout) {
    const exIdx = Number(el.dataset.ex);
    const setIdx = Number(el.dataset.set);
    const ex = state.activeWorkout.exercises[exIdx];
    const st = ex?.sets?.[setIdx];
    if (!st) return;

    st.done = !st.done;
    if (st.done) {
      audioEngine.playSetCheck(state.settings.timerSound, state.settings.timerVibrate);
      const restSec = ex.restSeconds ?? state.settings.defaultRestSec ?? 90;
      if (restSec > 0) {
        timer.startRest(restSec, ex.name);
      }
    }
    saveWorkoutDraft();
    renderCurrentView();
    return;
  }

  if (action === 'add-set' && state.activeWorkout) {
    const ex = state.activeWorkout.exercises[Number(el.dataset.ex)];
    if (!ex) return;
    const prev = ex.sets[ex.sets.length - 1];
    ex.sets.push({
      reps: prev?.reps ?? null,
      weight: prev?.weight ?? null,
      durationSec: prev?.durationSec ?? null,
      distance: prev?.distance ?? null,
      tag: '',
      note: '',
      done: false
    });
    saveWorkoutDraft();
    renderCurrentView();
    return;
  }

  if (action === 'remove-set' && state.activeWorkout) {
    const ex = state.activeWorkout.exercises[Number(el.dataset.ex)];
    const setIdx = Number(el.dataset.set);
    if (!ex || ex.sets.length <= 1) {
      showToast('Keep at least 1 set or remove the exercise.', 'info');
      return;
    }
    ex.sets.splice(setIdx, 1);
    saveWorkoutDraft();
    renderCurrentView();
    return;
  }

  if (action === 'toggle-ex-cues' && state.activeWorkout) {
    const ex = state.activeWorkout.exercises[Number(el.dataset.ex)];
    if (!ex) return;
    ex._showCues = !ex._showCues;
    renderCurrentView();
    return;
  }

  if (action === 'fill-last-ex' && state.activeWorkout) {
    const ex = state.activeWorkout.exercises[Number(el.dataset.ex)];
    if (!ex) return;
    const last = findLastExercisePerformance(state.sessions, ex.name, state.activeWorkout.editingSessionId);
    if (!last?.sets?.length) return;
    ex.sets = last.sets.map((st) => ({
      reps: st.reps,
      weight: st.weight,
      durationSec: st.durationSec,
      distance: st.distance,
      tag: '',
      note: '',
      done: false
    }));
    saveWorkoutDraft();
    renderCurrentView();
    showToast(`Pre-filled sets from ${last.date}`, 'info');
    return;
  }

  if (action === 'move-ex' && state.activeWorkout) {
    const idx = Number(el.dataset.ex);
    const dir = Number(el.dataset.dir);
    const target = idx + dir;
    const arr = state.activeWorkout.exercises;
    if (target < 0 || target >= arr.length) return;
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
    saveWorkoutDraft();
    renderCurrentView();
    return;
  }

  if (action === 'remove-ex' && state.activeWorkout) {
    const idx = Number(el.dataset.ex);
    const name = state.activeWorkout.exercises[idx]?.name || 'exercise';
    if (!confirm(`Remove "${name}" from this workout?`)) return;
    state.activeWorkout.exercises.splice(idx, 1);
    saveWorkoutDraft();
    renderCurrentView();
    return;
  }

  if (action === 'open-add-exercise-modal') {
    openAddExerciseModal();
    return;
  }

  if (action === 'pick-library-exercise') {
    try {
      const ex = JSON.parse(el.dataset.exJson);
      addExerciseToActiveWorkout(ex);
      closeModal();
    } catch {}
    return;
  }

  if (action === 'discard-workout' && state.activeWorkout) {
    if (!state.discardArmed) {
      state.discardArmed = true;
      clearTimeout(discardArmTimeout);
      discardArmTimeout = setTimeout(() => {
        if (state.discardArmed) {
          state.discardArmed = false;
          renderCurrentView();
        }
      }, 3500);
      renderCurrentView();
      return;
    }
    clearTimeout(discardArmTimeout);
    state.discardArmed = false;
    state.activeWorkout = null;
    saveWorkoutDraft();
    timer.dismissDock();
    syncWakeLockState();
    renderCurrentView();
    showToast('Draft discarded.', 'info');
    return;
  }

  if (action === 'finish-workout') {
    await finishActiveWorkout();
    return;
  }

  // Timers Actions
  if (action === 'open-timer-studio') {
    openTimerStudioModal();
    return;
  }
  if (action === 'start-manual-rest') {
    timer.startRest(Number(el.dataset.sec || 90), el.dataset.label || 'Rest');
    return;
  }
  if (action === 'start-set-hold' && state.activeWorkout) {
    const exIdx = Number(el.dataset.ex);
    const setIdx = Number(el.dataset.set);
    const ex = state.activeWorkout.exercises[exIdx];
    if (!ex) return;
    const { minSec, maxSec } = parseTargetDurationRange(ex.targetReps);
    timer.startHold(`${ex.name} #${setIdx + 1}`, {
      exIdx,
      setIdx,
      minSec,
      maxSec,
      restAfterSec: ex.restSeconds ?? 60
    });
    return;
  }
  if (action === 'timer-toggle-compact') {
    state.timerDockCompact = !state.timerDockCompact;
    renderFloatingTimerDock();
    return;
  }
  if (action === 'timer-adjust') {
    timer.adjustRest(Number(el.dataset.delta || 0));
    return;
  }
  if (action === 'timer-toggle-pause') {
    timer.toggleRestPause();
    return;
  }
  if (action === 'timer-dismiss') {
    timer.dismissDock();
    return;
  }
  if (action === 'hold-toggle-pause') {
    timer.toggleHoldPause();
    return;
  }
  if (action === 'hold-reset') {
    timer.resetHold();
    return;
  }
  if (action === 'hold-save-set') {
    const sec = Math.max(1, timer.getHoldElapsedSec());
    const ctx = timer.holdContext;
    if (ctx && state.activeWorkout) {
      const ex = state.activeWorkout.exercises[ctx.exIdx];
      const st = ex?.sets?.[ctx.setIdx];
      if (st) {
        st.durationSec = sec;
        st.done = true;
        saveWorkoutDraft();
        renderCurrentView();
      }
      audioEngine.playSetCheck(state.settings.timerSound, state.settings.timerVibrate);
      if (ctx.restAfterSec > 0) {
        timer.startRest(ctx.restAfterSec, ex?.name || 'Rest');
      } else {
        timer.dismissDock();
      }
      showToast(`Recorded ${sec}s hold!`, 'success');
    } else {
      timer.dismissDock();
    }
    return;
  }

  // Timer Studio Actions
  if (action === 'studio-tab') {
    state.timerStudioTab = el.dataset.tab;
    renderTimerStudioTab();
    return;
  }
  if (action === 'studio-start-rest') {
    timer.startRest(Number(el.dataset.sec || 90), el.dataset.label || 'Timer');
    state.timerStudioOpen = false;
    closeModal();
    return;
  }
  if (action === 'studio-sw-toggle') {
    timer.toggleStudioStopwatch();
    return;
  }
  if (action === 'studio-sw-reset') {
    timer.resetStudioStopwatch();
    return;
  }
  if (action === 'tempo-preset') {
    const l = Number(el.dataset.l);
    const p = Number(el.dataset.p);
    const u = Number(el.dataset.u);
    timer.configureTempo(l, p, u);
    const lIn = document.getElementById('tempoLowerInput');
    const pIn = document.getElementById('tempoPauseInput');
    const uIn = document.getElementById('tempoPushInput');
    if (lIn) lIn.value = l;
    if (pIn) pIn.value = p;
    if (uIn) uIn.value = u;
    return;
  }
  if (action === 'tempo-toggle') {
    if (timer.tempoRunning) timer.stopTempo();
    else timer.startTempo();
    return;
  }

  // Routines Actions
  if (action === 'new-template') {
    openTemplateEditor(null);
    return;
  }
  if (action === 'edit-template') {
    const tpl = state.templates.find((t) => t.id === el.dataset.id);
    if (tpl) openTemplateEditor(tpl);
    return;
  }
  if (action === 'duplicate-template') {
    const tpl = state.templates.find((t) => t.id === el.dataset.id);
    if (!tpl) return;
    try {
      const res = await api.createTemplate({
        ...tpl,
        name: `${tpl.name} (Copy)`,
        sortOrder: state.templates.length
      });
      state.templates.push(res.template);
      renderCurrentView();
      showToast('Routine duplicated.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }
  if (action === 'delete-template') {
    const tpl = state.templates.find((t) => t.id === el.dataset.id);
    if (!tpl || !confirm(`Delete routine "${tpl.name}"? Past logged workouts will stay untouched.`)) return;
    try {
      await api.deleteTemplate(tpl.id);
      state.templates = state.templates.filter((t) => t.id !== tpl.id);
      const sched = { ...(state.settings.weeklySchedule || {}) };
      let schedChanged = false;
      for (const [k, v] of Object.entries(sched)) {
        if (v?.templateId === tpl.id) {
          sched[k] = { templateId: null, label: 'Rest Day' };
          schedChanged = true;
        }
      }
      if (schedChanged) {
        const updated = await api.updateSettings({ weeklySchedule: sched });
        state.settings = { ...state.settings, ...updated };
      }
      renderCurrentView();
      showToast('Routine deleted.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }
  if (action === 'remove-tpl-ex-row') {
    el.closest('.tpl-ex-row')?.remove();
    return;
  }
  if (action === 'add-preset-template') {
    const preset = ROUTINE_PRESETS.find((p) => p.id === el.dataset.presetId);
    if (!preset) return;
    setSyncStatus('syncing', 'Adding preset...');
    try {
      const res = await api.createTemplate({
        name: preset.name,
        shortCode: preset.shortCode,
        category: preset.category,
        description: preset.description,
        targetDurationMin: preset.targetDurationMin,
        warmup: preset.warmup,
        exercises: preset.exercises,
        cooldown: preset.cooldown,
        sortOrder: state.templates.length
      });
      state.templates.push(res.template);
      setSyncStatus('synced', 'Neon Synced');
      renderCurrentView();
      showToast(`Added "${preset.name}" to your routines!`, 'success');
    } catch (err) {
      setSyncStatus('error', 'Failed');
      showToast(err.message, 'error');
    }
    return;
  }
  if (action === 'edit-progression-rules') {
    openProgressionRulesModal();
    return;
  }

  // History Actions
  if (action === 'shift-history-month') {
    state.historyScope = 'month';
    state.historyMonth = shiftMonthKey(state.historyMonth, Number(el.dataset.delta || 0));
    renderCurrentView();
    return;
  }
  if (action === 'reset-history-month') {
    state.historyScope = 'month';
    state.historyMonth = toLocalIsoDate().slice(0, 7);
    renderCurrentView();
    return;
  }
  if (action === 'toggle-history-scope') {
    state.historyScope = state.historyScope === 'all' ? 'month' : 'all';
    renderCurrentView();
    return;
  }
  if (action === 'filter-history-cat') {
    state.historyCategory = el.dataset.cat || 'All';
    renderCurrentView();
    return;
  }
  if (action === 'view-session') {
    const s = state.sessions.find((x) => x.id === el.dataset.id);
    if (s) openModal(buildSessionInspectorModalHtml(s, state.settings.weightUnit), { maxWidthClass: 'sm:max-w-xl' });
    return;
  }
  if (action === 'edit-session') {
    editExistingSession(el.dataset.id);
    return;
  }
  if (action === 'repeat-session-today') {
    repeatSessionToday(el.dataset.id);
    return;
  }
  if (action === 'delete-session') {
    const s = state.sessions.find((x) => x.id === el.dataset.id);
    if (!s || !confirm(`Delete workout "${s.title}" on ${s.date}?`)) return;
    try {
      await api.deleteSession(s.id);
      state.sessions = state.sessions.filter((x) => x.id !== s.id);
      closeModal();
      renderCurrentView();
      showToast('Workout deleted.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }
  if (action === 'export-csv') {
    const csv = sessionsToCsv(state.sessions, state.settings.weightUnit);
    triggerDownload(`workout-ledger-${toLocalIsoDate()}.csv`, csv, 'text/csv;charset=utf-8');
    showToast('Exported CSV recordbook.', 'success');
    return;
  }
  if (action === 'export-json') {
    const backup = {
      exportedAt: new Date().toISOString(),
      settings: state.settings,
      templates: state.templates,
      sessions: state.sessions,
      checkins: state.checkins
    };
    triggerDownload(`workout-ledger-backup-${toLocalIsoDate()}.json`, JSON.stringify(backup, null, 2), 'application/json');
    showToast('Downloaded full JSON backup.', 'success');
    return;
  }

  // Progress / Check-in Actions
  if (action === 'new-checkin') {
    openCheckinModal(null);
    return;
  }
  if (action === 'edit-checkin') {
    const c = state.checkins.find((x) => x.id === el.dataset.id);
    if (c) openCheckinModal(c);
    return;
  }
  if (action === 'delete-checkin') {
    const c = state.checkins.find((x) => x.id === el.dataset.id);
    if (!c || !confirm(`Delete weekly check-in "${c.label}"?`)) return;
    try {
      await api.deleteCheckin(c.id);
      state.checkins = state.checkins.filter((x) => x.id !== c.id);
      renderCurrentView();
      showToast('Check-in deleted.', 'info');
    } catch (err) {
      showToast(err.message, 'error');
    }
    return;
  }
  if (action === 'manage-benchmarks') {
    openManageBenchmarksModal();
    return;
  }
  if (action === 'remove-bench-row') {
    el.closest('.bench-row')?.remove();
    return;
  }

  // Vault Lock
  if (action === 'lock-vault') {
    try {
      await api.lock();
    } catch {}
    closeModal();
    timer.dismissDock();
    timer.stopTempo(true);
    wakeLock.release();
    showLock();
    showToast('Vault locked.', 'info');
  }
});

// Delegated Change Events (selects, checkboxes)
document.addEventListener('change', async (e) => {
  const target = e.target;

  // Warmup / Cooldown checkboxes
  if (target.dataset.action === 'toggle-warmup' && state.activeWorkout) {
    const item = state.activeWorkout.warmupDone[Number(target.dataset.idx)];
    if (item) {
      item.done = target.checked;
      saveWorkoutDraft();
      renderCurrentView();
    }
    return;
  }
  if (target.dataset.action === 'toggle-cooldown' && state.activeWorkout) {
    const item = state.activeWorkout.cooldownDone[Number(target.dataset.idx)];
    if (item) {
      item.done = target.checked;
      saveWorkoutDraft();
      renderCurrentView();
    }
    return;
  }

  // Change exercise tracking mode mid-workout
  if (target.dataset.action === 'change-ex-mode' && state.activeWorkout) {
    const ex = state.activeWorkout.exercises[Number(target.dataset.ex)];
    if (ex) {
      ex.trackingType = target.value;
      saveWorkoutDraft();
      renderCurrentView();
    }
    return;
  }

  // Assign weekday in Routines schedule
  if (target.dataset.action === 'assign-schedule-day') {
    const dow = String(target.dataset.dow);
    const tplId = target.value || null;
    const tpl = tplId ? state.templates.find((t) => t.id === tplId) : null;
    const nextSchedule = {
      ...(state.settings.weeklySchedule || {}),
      [dow]: { templateId: tplId, label: tpl ? tpl.name : 'Rest Day' }
    };
    setSyncStatus('syncing', 'Updating schedule...');
    try {
      const updated = await api.updateSettings({ weeklySchedule: nextSchedule });
      state.settings = { ...state.settings, ...updated };
      setSyncStatus('synced', 'Neon Synced');
      showToast('Weekly schedule updated.', 'success');
    } catch (err) {
      setSyncStatus('error', 'Update Failed');
      showToast(err.message, 'error');
    }
    return;
  }

  // History sort
  if (target.id === 'historySortSelect') {
    state.historySort = target.value;
    renderCurrentView();
    return;
  }

  // Progress exercise selector
  if (target.id === 'progressExerciseSelect') {
    state.selectedProgressExercise = target.value;
    renderCurrentView();
    return;
  }

  // Set tag select inside runner
  if (target.dataset.setField === 'tag' && state.activeWorkout) {
    const st = state.activeWorkout.exercises[Number(target.dataset.ex)]?.sets?.[Number(target.dataset.set)];
    if (st) {
      st.tag = target.value;
      saveWorkoutDraft();
    }
    return;
  }

  if (target.id === 'activeWorkoutDateInput' && state.activeWorkout) {
    state.activeWorkout.date = target.value;
    saveWorkoutDraft();
  }
  if (target.id === 'activeWorkoutCategoryInput' && state.activeWorkout) {
    state.activeWorkout.category = target.value;
    saveWorkoutDraft();
  }
  if (target.id === 'syncTemplateCheckbox' && state.activeWorkout) {
    state.activeWorkout._syncBackToTemplate = target.checked;
    saveWorkoutDraft();
  }
});

// Delegated Input Events (live typing without losing focus!)
document.addEventListener('input', (e) => {
  const target = e.target;

  // Set numeric / text inputs in Active Workout Runner
  if (target.dataset.setField && state.activeWorkout) {
    const field = target.dataset.setField;
    const ex = state.activeWorkout.exercises[Number(target.dataset.ex)];
    const st = ex?.sets?.[Number(target.dataset.set)];
    if (!st) return;

    if (field === 'durationMin') {
      const mins = target.value === '' ? null : Number(target.value);
      st.durationSec = mins !== null && Number.isFinite(mins) ? Math.round(mins * 60) : null;
    } else if (['reps', 'weight', 'durationSec', 'distance'].includes(field)) {
      st[field] = target.value === '' ? null : Number(target.value);
    } else {
      st[field] = target.value;
    }
    saveWorkoutDraft();
    return;
  }

  if (target.dataset.exNote !== undefined && state.activeWorkout) {
    const ex = state.activeWorkout.exercises[Number(target.dataset.exNote)];
    if (ex) {
      ex.notes = target.value;
      saveWorkoutDraft();
    }
    return;
  }

  if (target.id === 'activeWorkoutTitleInput' && state.activeWorkout) {
    state.activeWorkout.title = target.value;
    saveWorkoutDraft();
    return;
  }

  if (target.id === 'activeWorkoutDurationInput' && state.activeWorkout) {
    state.activeWorkout.manualDurationMin = target.value === '' ? null : Number(target.value);
    saveWorkoutDraft();
    return;
  }

  if (target.id === 'activeWorkoutNotesInput' && state.activeWorkout) {
    state.activeWorkout.notes = target.value;
    saveWorkoutDraft();
    return;
  }

  if (target.id === 'historySearchInput') {
    state.historySearch = target.value;
    const cursorPos = target.selectionStart;
    renderCurrentView();
    const fresh = document.getElementById('historySearchInput');
    if (fresh) {
      fresh.focus();
      fresh.setSelectionRange(cursorPos, cursorPos);
    }
  }
});

// Live 1-second session elapsed clock updater (no full re-render!)
setInterval(() => {
  if (!state.activeWorkout || !state.activeWorkout.startedAtMs) return;
  const clockEl = document.getElementById('liveSessionClock');
  if (clockEl) {
    const sec = Math.max(0, Math.floor((Date.now() - state.activeWorkout.startedAtMs) / 1000));
    clockEl.textContent = formatClock(sec);
  }
}, 1000);

// Backdrop click & keyboard shortcuts
document.getElementById('modalBackdrop')?.addEventListener('click', (e) => {
  if (e.target.id === 'modalBackdrop') {
    state.timerStudioOpen = false;
    closeModal();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    state.timerStudioOpen = false;
    closeModal();
    return;
  }
  if (!state.authenticated) return;
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (e.key === '1') setActiveTab('today');
  else if (e.key === '2') setActiveTab('routines');
  else if (e.key === '3') setActiveTab('history');
  else if (e.key === '4') setActiveTab('progress');
  else if (e.key.toLowerCase() === 't') openTimerStudioModal();
});

// Header Controls
document.getElementById('themeToggleBtn')?.addEventListener('click', toggleTheme);
document.getElementById('openTimerStudioBtn')?.addEventListener('click', () => openTimerStudioModal());
document.getElementById('syncBadge')?.addEventListener('click', openVaultSettingsModal);
document.getElementById('vaultBtn')?.addEventListener('click', openVaultSettingsModal);

// Lock Screen Form
document.getElementById('togglePasscodeBtn')?.addEventListener('click', () => {
  const input = document.getElementById('passcodeInput');
  const btn = document.getElementById('togglePasscodeBtn');
  if (!input || !btn) return;
  const hidden = input.type === 'password';
  input.type = hidden ? 'text' : 'password';
  btn.textContent = hidden ? 'Hide' : 'Show';
});

document.getElementById('unlockForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = document.getElementById('passcodeInput');
  const submitBtn = document.getElementById('unlockSubmitBtn');
  const errEl = document.getElementById('lockError');
  const lockCard = document.getElementById('lockCard');

  submitBtn.disabled = true;
  errEl.classList.add('hidden');
  try {
    await api.unlock(input.value);
    input.value = '';
    showApp();
    await loadBootstrapData();
  } catch (err) {
    errEl.textContent = err.message || 'Incorrect passcode.';
    errEl.classList.remove('hidden');
    lockCard.classList.remove('animate-shake');
    void lockCard.offsetWidth;
    lockCard.classList.add('animate-shake');
    input.select();
  } finally {
    submitBtn.disabled = false;
  }
});

// PWA Install Prompt & Service Worker
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  state.deferredInstallPrompt = e;
  const btn = document.getElementById('installPwaBtn');
  if (btn) {
    btn.classList.remove('hidden');
    btn.classList.add('inline-flex');
  }
});

document.getElementById('installPwaBtn')?.addEventListener('click', async () => {
  if (!state.deferredInstallPrompt) return;
  state.deferredInstallPrompt.prompt();
  await state.deferredInstallPrompt.userChoice;
  state.deferredInstallPrompt = null;
  document.getElementById('installPwaBtn')?.classList.add('hidden');
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

window.addEventListener('resize', () => {
  if (state.authenticated) updateDesktopNavGlider(state.activeTab);
});

// Unauthorized interceptor
setUnauthorizedHandler(() => {
  showLock('Your session expired or was locked. Enter your passcode to continue.');
});

// Boot sequence
async function boot() {
  applyThemeIcons();
  showBoot();
  try {
    const auth = await api.getAuthStatus();
    if (!auth.configured) {
      showLock('LEDGER_PASSCODE is not configured on the server yet. Add it to .env.local or Vercel Environment Variables.');
      return;
    }
    if (auth.authenticated) {
      showApp();
      await loadBootstrapData();
    } else {
      showLock();
    }
  } catch (err) {
    showLock(err.message || 'Unable to reach Workout Ledger API.');
  }
}

boot();
