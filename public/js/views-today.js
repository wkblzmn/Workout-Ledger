import { escapeHtml, formatRestBadge, getCategoryStyle } from './ui-helpers.js';
import {
  computeStreak,
  countActiveDaysInWeek,
  countSessionSets,
  findLastExercisePerformance,
  formatNiceDate,
  formatPerformanceSummary,
  getWeekDates,
  getWeekStartIso,
  toLocalIsoDate
} from './stats.js';
import { QUICK_SET_TAGS } from './presets.js';
import { formatClock } from './timers.js';
import { isSetPersonalRecord, renderMiniProgressRing } from './spells.js';

export function renderTodayView(state, { wakeLockActive }) {
  const todayIso = toLocalIsoDate();
  const weekDays = getWeekDates(todayIso, state.settings.weekStartDay);
  const weekStartIso = getWeekStartIso(todayIso, state.settings.weekStartDay);
  const activeWeekDays = countActiveDaysInWeek(state.sessions, weekStartIso);
  const streak = computeStreak(state.sessions, todayIso);

  const weekEndIso = weekDays[6].iso;
  const weekSessions = state.sessions.filter(
    (s) => s.status !== 'rest' && s.date >= weekStartIso && s.date <= weekEndIso
  );
  const weekSetsDone = weekSessions.reduce((sum, s) => sum + countSessionSets(s).done, 0);

  const currentMonth = todayIso.slice(0, 7);
  const monthSessions = state.sessions.filter(
    (s) => s.status !== 'rest' && s.date.startsWith(currentMonth)
  );
  const monthMinutes = monthSessions.reduce((sum, s) => sum + (s.durationMin || 0), 0);

  const sessionsByDate = new Map();
  for (const s of state.sessions) {
    if (!sessionsByDate.has(s.date)) sessionsByDate.set(s.date, []);
    sessionsByDate.get(s.date).push(s);
  }

  const todayDow = new Date().getDay();
  const scheduledEntry = state.settings.weeklySchedule?.[String(todayDow)] || null;
  const scheduledTemplate = scheduledEntry?.templateId
    ? state.templates.find((t) => t.id === scheduledEntry.templateId && !t.archived)
    : null;
  const todaySessions = sessionsByDate.get(todayIso) || [];
  const activeTemplates = state.templates.filter((t) => !t.archived);

  // 7-day ribbon (Sat–Fri or configured start day)
  const weekRibbonHtml = weekDays
    .map((d) => {
      const dayLogs = sessionsByDate.get(d.iso) || [];
      const hasWorkout = dayLogs.some((l) => l.status !== 'rest');
      const hasRest = !hasWorkout && dayLogs.some((l) => l.status === 'rest');
      const isToday = d.iso === todayIso;
      const sched = state.settings.weeklySchedule?.[String(d.dow)];
      const schedTpl = sched?.templateId ? state.templates.find((t) => t.id === sched.templateId) : null;
      const shortLabel = schedTpl?.shortCode || (sched?.label && sched.label !== 'Rest Day' ? sched.label.slice(0, 7) : 'Rest');

      let tileClass = 'bg-white/[0.04] border-white/10 text-[#C9D6CF] hover:bg-white/[0.09]';
      let dotHtml = `<span class="w-1.5 h-1.5 rounded-full bg-white/20"></span>`;
      if (hasWorkout) {
        tileClass = 'bg-[#1E6B51]/45 border-[#56B892]/45 text-white hover:bg-[#1E6B51]/60';
        dotHtml = `<span class="w-1.5 h-1.5 rounded-full bg-[#6EC9A4]"></span>`;
      } else if (hasRest) {
        tileClass = 'bg-white/10 border-white/25 text-[#E5EAE7] hover:bg-white/15';
        dotHtml = `<span class="w-1.5 h-1.5 rounded-full bg-[#DFB468]"></span>`;
      }
      if (isToday) {
        tileClass += ' ring-1 ring-[#DFB468] border-[#DFB468]';
      }

      return `
        <button
          type="button"
          data-action="inspect-day"
          data-date="${d.iso}"
          class="min-h-[58px] flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-lg border transition-colors ${tileClass}"
          title="${escapeHtml(d.fullName)} (${d.iso}) — ${escapeHtml(schedTpl?.name || sched?.label || 'Open Day')}"
        >
          <span class="text-[10px] font-semibold uppercase tracking-wider opacity-75">${d.shortName}</span>
          <span class="font-mono tabular-nums text-xs sm:text-sm font-semibold">${d.dayNum}</span>
          ${dotHtml}
          <span class="text-[10px] truncate max-w-full opacity-70 hidden sm:block">${escapeHtml(shortLabel)}</span>
        </button>
      `;
    })
    .join('');

  // Clean flat dark-pine hero panel with hairline stat strip (no nested glass boxes)
  const heroHtml = `
    <section class="ledger-hero text-[#F3F6F4] overflow-hidden view-enter">
      <div class="p-4 sm:p-6 space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p class="text-xs font-medium text-[#DFB468]">${escapeHtml(state.settings.activePlanName || 'Personal Training Plan')}</p>
            <h2 class="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white mt-0.5">
              ${formatNiceDate(todayIso, true)}
            </h2>
          </div>

          <div class="flex items-center gap-3 text-xs font-mono tabular-nums text-[#C9D6CF]">
            <span>Week <strong class="text-white">${activeWeekDays}/${state.settings.weeklyGoalDays}</strong></span>
            <span class="text-white/20">|</span>
            <span>Streak <strong class="text-[#6EC9A4]">${streak}d</strong></span>
          </div>
        </div>

        <div class="grid grid-cols-7 gap-1.5 sm:gap-2">
          ${weekRibbonHtml}
        </div>
      </div>

      <!-- Hairline-divided stat strip (1 level deep, zero nested glass cards) -->
      <div class="grid grid-cols-2 sm:grid-cols-4 border-t border-white/10 divide-y sm:divide-y-0 divide-x divide-white/10 bg-black/15">
        <div class="px-4 py-3 sm:px-5">
          <div class="text-[11px] text-[#9EB2A7]">Scheduled</div>
          <div class="text-sm font-semibold text-white mt-0.5 truncate">
            ${escapeHtml(scheduledTemplate?.shortCode || scheduledTemplate?.name || 'Flexible Day')}
          </div>
        </div>
        <div class="px-4 py-3 sm:px-5">
          <div class="text-[11px] text-[#9EB2A7]">Sets this week</div>
          <div class="font-mono tabular-nums text-sm sm:text-base font-semibold text-white mt-0.5">${weekSetsDone}</div>
        </div>
        <div class="px-4 py-3 sm:px-5">
          <div class="text-[11px] text-[#9EB2A7]">Month training</div>
          <div class="font-mono tabular-nums text-sm sm:text-base font-semibold text-white mt-0.5">
            ${monthSessions.length} <span class="text-xs font-normal text-[#9EB2A7]">(${monthMinutes}m)</span>
          </div>
        </div>
        <div class="px-4 py-3 sm:px-5">
          <div class="text-[11px] text-[#9EB2A7]">Total logs</div>
          <div class="font-mono tabular-nums text-sm sm:text-base font-semibold text-white mt-0.5">${state.sessions.length}</div>
        </div>
      </div>
    </section>
  `;

  if (state.activeWorkout) {
    return `${heroHtml}${renderActiveWorkoutRunner(state, { wakeLockActive })}`;
  }

  const todayLoggedBanner =
    todaySessions.length > 0
      ? `
      <section class="ledger-card px-4 py-3.5 sm:px-5 border-l-[3px] border-l-pine flex flex-wrap items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="text-xs font-semibold text-pine dark:text-[#6EC9A4]">Logged today</div>
          <div class="font-display text-base sm:text-lg font-semibold text-ink truncate">${escapeHtml(todaySessions[0].title)}</div>
          <div class="text-xs text-slateink">
            ${todaySessions[0].status === 'rest'
              ? 'Rest & recovery logged'
              : `${countSessionSets(todaySessions[0]).done} sets · ${todaySessions[0].durationMin || 0} min`}
          </div>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" data-action="view-session" data-id="${todaySessions[0].id}" class="btn-secondary btn-compact">View Log</button>
          <button type="button" data-action="edit-session" data-id="${todaySessions[0].id}" class="btn-primary btn-compact">Edit Log</button>
        </div>
      </section>
    `
      : '';

  // Flat hairline list of scheduled exercises (no card-inside-card box)
  const previewExercisesHtml = scheduledTemplate
    ? `
      <ul class="divide-y divide-borderline border-y border-borderline">
        ${scheduledTemplate.exercises
          .map(
            (ex) => `
            <li class="py-3 flex items-baseline justify-between gap-3">
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-sm font-semibold text-ink truncate">${escapeHtml(ex.name)}</span>
                  ${ex.section === 'finisher' ? `<span class="text-[11px] font-medium text-[#8C611D] dark:text-[#DFB468]">Finisher</span>` : ''}
                </div>
                ${ex.formCues ? `<p class="text-xs text-slateink line-clamp-1 mt-0.5">${escapeHtml(ex.formCues)}</p>` : ''}
              </div>
              <div class="text-right shrink-0">
                <div class="font-mono tabular-nums text-xs font-semibold text-ink">${ex.targetSets} × ${escapeHtml(ex.targetReps)}</div>
                <div class="text-[11px] text-slateink">${formatRestBadge(ex.restSeconds)}</div>
              </div>
            </li>
          `
          )
          .join('')}
      </ul>
    `
    : `<p class="text-sm text-slateink py-4 border-y border-borderline">No routine is assigned to today. Pick any routine from the list, start a freestyle session, or log a rest day.</p>`;

  const swapRowsHtml = activeTemplates
    .map((t) => {
      const style = getCategoryStyle(t.category);
      const isSched = scheduledTemplate && t.id === scheduledTemplate.id;
      return `
        <button
          type="button"
          data-action="start-template"
          data-id="${t.id}"
          class="w-full text-left py-3 px-4 flex items-center justify-between gap-3 hover:bg-elevated/60 transition-colors ${isSched ? 'bg-pine-soft/40' : ''}"
        >
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-semibold text-sm text-ink truncate">${escapeHtml(t.name)}</span>
              ${isSched ? `<span class="text-[10px] font-semibold text-pine dark:text-[#6EC9A4]">Today</span>` : ''}
            </div>
            <div class="text-xs text-slateink mt-0.5 truncate">${t.exercises.length} exercises · ~${t.targetDurationMin} min</div>
          </div>
          <span class="text-[11px] font-semibold px-2 py-0.5 rounded border shrink-0 ${style.badge}">
            ${escapeHtml(t.shortCode || t.category)}
          </span>
        </button>
      `;
    })
    .join('');

  return `
    ${heroHtml}
    ${todayLoggedBanner}
    <section class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <!-- Today's Scheduled Session -->
      <div class="ledger-card p-5 sm:p-6 lg:col-span-7 space-y-5">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="font-display text-xl sm:text-2xl font-semibold text-ink leading-tight">
              ${escapeHtml(scheduledTemplate?.name || 'Open Training Day')}
            </h3>
            ${scheduledTemplate?.description ? `<p class="text-xs text-slateink mt-1">${escapeHtml(scheduledTemplate.description)}</p>` : ''}
          </div>
          ${scheduledTemplate ? `<span class="font-mono text-xs text-slateink shrink-0 pt-1">~${scheduledTemplate.targetDurationMin} min</span>` : ''}
        </div>

        ${previewExercisesHtml}

        <!-- Clean 2-action hierarchy + quiet rest option -->
        <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          ${
            scheduledTemplate
              ? `<button type="button" data-action="start-template" data-id="${scheduledTemplate.id}" class="btn-primary flex-1">
                  ${todaySessions.length > 0 ? 'Start Another Session' : 'Start Workout'}
                </button>`
              : ''
          }
          <button type="button" data-action="start-freestyle" class="${scheduledTemplate ? 'btn-secondary' : 'btn-primary flex-1'}">
            Freestyle Session
          </button>
          <button type="button" data-action="log-rest-day" class="btn-secondary text-slateink hover:text-ink">
            Log Rest Day
          </button>
        </div>
      </div>

      <!-- Quick Swap List -->
      <div class="ledger-card lg:col-span-5 overflow-hidden">
        <div class="px-4 py-3.5 sm:px-5 border-b border-borderline flex items-center justify-between gap-2">
          <h3 class="text-sm font-semibold text-ink">Switch Routine</h3>
          <button type="button" data-nav-tab="routines" class="text-xs font-semibold text-pine dark:text-[#6EC9A4] hover:underline">
            Edit Schedule
          </button>
        </div>
        <div class="divide-y divide-borderline max-h-[380px] overflow-y-auto no-scrollbar">
          ${swapRowsHtml || `<div class="p-6 text-center text-xs text-slateink">No routines yet. Open Routines to add one.</div>`}
        </div>
      </div>
    </section>
  `;
}

function renderActiveWorkoutRunner(state, { wakeLockActive }) {
  const w = state.activeWorkout;
  const unit = state.settings.weightUnit || 'kg';
  const elapsedSec = w.startedAtMs ? Math.max(0, Math.floor((Date.now() - w.startedAtMs) / 1000)) : (w.durationMin || 0) * 60;
  const setCounts = countSessionSets(w);
  const progressPct = setCounts.total > 0 ? Math.round((setCounts.done / setCounts.total) * 100) : 0;

  const warmupDoneCount = (w.warmupDone || []).filter((x) => x.done).length;
  const warmupHtml = `
    <div class="ledger-card overflow-hidden">
      <button type="button" data-action="toggle-runner-section" data-section="warmup" class="w-full min-h-[48px] px-4 sm:px-5 py-3 flex items-center justify-between gap-2 hover:bg-elevated/50 transition-colors">
        <div class="flex items-center gap-2.5">
          <span class="text-sm font-semibold text-ink">Warm-Up</span>
          <span class="font-mono text-xs text-slateink">${warmupDoneCount}/${(w.warmupDone || []).length}</span>
        </div>
        <span class="text-xs font-semibold text-pine dark:text-[#6EC9A4]">${w._uiWarmupOpen ? 'Hide' : 'Show'}</span>
      </button>
      ${
        w._uiWarmupOpen
          ? `
          <div class="border-t border-borderline divide-y divide-borderline">
            ${
              (w.warmupDone || []).length === 0
                ? `<p class="px-4 py-3 text-xs text-slateink">No warm-up items.</p>`
                : (w.warmupDone || [])
                    .map(
                      (item, idx) => `
                    <label class="flex items-center gap-3 px-4 sm:px-5 py-3 hover:bg-elevated/40 cursor-pointer transition-colors">
                      <input type="checkbox" data-action="toggle-warmup" data-idx="${idx}" ${item.done ? 'checked' : ''} class="w-5 h-5 rounded accent-[#154A38] shrink-0" />
                      <span class="text-sm ${item.done ? 'line-through text-slateink' : 'text-ink'}">${escapeHtml(item.text)}</span>
                    </label>
                  `
                    )
                    .join('')
            }
            <div class="px-4 sm:px-5 py-2.5 flex items-center justify-between gap-2 bg-elevated/30">
              <button type="button" data-action="check-all-warmup" class="text-xs font-semibold text-pine dark:text-[#6EC9A4] hover:underline">Check all</button>
              <button type="button" data-action="add-warmup-item" class="text-xs font-semibold text-slateink hover:text-ink">+ Add item</button>
            </div>
          </div>
        `
          : ''
      }
    </div>
  `;

  // Flattened Exercise Sheets (no cards inside cards!)
  const exercisesHtml = (w.exercises || [])
    .map((ex, exIdx) => {
      const lastPerf = findLastExercisePerformance(state.sessions, ex.name, w.editingSessionId || null);
      const lastSummary = lastPerf ? formatPerformanceSummary(lastPerf, unit) : '';
      const mode = ex.trackingType || 'reps';
      const doneInEx = (ex.sets || []).filter((s) => s.done).length;
      const showCues = Boolean(ex._showCues);

      const setsHtml = (ex.sets || [])
        .map((st, setIdx) => {
          const prevSet = lastPerf?.sets?.[setIdx];
          let prevHint = '—';
          if (prevSet) {
            if (mode === 'time') prevHint = `${prevSet.durationSec || 0}s`;
            else if (mode === 'weight_reps') prevHint = `${prevSet.weight || 0}×${prevSet.reps || 0}`;
            else if (mode === 'distance_time') prevHint = `${prevSet.distance || 0}km`;
            else prevHint = `${prevSet.reps || 0}`;
          }

          let inputsHtml = '';
          if (mode === 'weight_reps') {
            inputsHtml = `
              <div class="flex items-center gap-1.5 flex-1 min-w-0">
                <div class="relative flex-1 min-w-[70px]">
                  <input type="number" inputmode="decimal" step="any" min="0" placeholder="${unit}" value="${st.weight ?? ''}" data-set-field="weight" data-ex="${exIdx}" data-set="${setIdx}" aria-label="Weight in ${unit}" class="w-full min-h-[42px] px-2 py-2 text-base sm:text-sm font-mono font-semibold tabular-nums bg-elevated border border-borderline rounded-lg text-ink text-center" />
                </div>
                <span class="text-xs font-bold text-slateink">×</span>
                <div class="relative flex-1 min-w-[64px]">
                  <input type="number" inputmode="numeric" step="1" min="0" placeholder="reps" value="${st.reps ?? ''}" data-set-field="reps" data-ex="${exIdx}" data-set="${setIdx}" aria-label="Reps" class="w-full min-h-[42px] px-2 py-2 text-base sm:text-sm font-mono font-semibold tabular-nums bg-elevated border border-borderline rounded-lg text-ink text-center" />
                </div>
              </div>
            `;
          } else if (mode === 'time') {
            inputsHtml = `
              <div class="flex items-center gap-2 flex-1 min-w-0">
                <div class="relative flex-1 min-w-[80px]">
                  <input type="number" inputmode="numeric" step="1" min="0" placeholder="sec" value="${st.durationSec ?? ''}" data-set-field="durationSec" data-ex="${exIdx}" data-set="${setIdx}" aria-label="Seconds" class="w-full min-h-[42px] pl-2.5 pr-8 py-2 text-base sm:text-sm font-mono font-semibold tabular-nums bg-elevated border border-borderline rounded-lg text-ink text-center" />
                  <span class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slateink">s</span>
                </div>
                <button type="button" data-action="start-set-hold" data-ex="${exIdx}" data-set="${setIdx}" class="min-h-[42px] px-3 rounded-lg bg-gold-soft border border-gold/35 text-[#8C611D] dark:text-[#DFB468] text-xs font-semibold hover:bg-gold/25 flex items-center gap-1 shrink-0 transition-colors">
                  <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                  <span>Hold</span>
                </button>
              </div>
            `;
          } else if (mode === 'distance_time') {
            inputsHtml = `
              <div class="flex items-center gap-1.5 flex-1 min-w-0">
                <input type="number" inputmode="decimal" step="any" min="0" placeholder="km" value="${st.distance ?? ''}" data-set-field="distance" data-ex="${exIdx}" data-set="${setIdx}" aria-label="Distance in km" class="flex-1 min-w-[68px] min-h-[42px] px-2 py-2 text-base sm:text-sm font-mono font-semibold tabular-nums bg-elevated border border-borderline rounded-lg text-ink text-center" />
                <input type="number" inputmode="numeric" step="1" min="0" placeholder="min" value="${st.durationSec ? Math.round(st.durationSec / 60) : ''}" data-set-field="durationMin" data-ex="${exIdx}" data-set="${setIdx}" aria-label="Minutes" class="flex-1 min-w-[68px] min-h-[42px] px-2 py-2 text-base sm:text-sm font-mono font-semibold tabular-nums bg-elevated border border-borderline rounded-lg text-ink text-center" />
              </div>
            `;
          } else {
            inputsHtml = `
              <div class="flex items-center gap-1.5 flex-1 min-w-0">
                <input type="number" inputmode="numeric" step="1" min="0" placeholder="${ex.perSide ? 'reps/s' : 'reps'}" value="${st.reps ?? ''}" data-set-field="reps" data-ex="${exIdx}" data-set="${setIdx}" aria-label="Reps" class="flex-1 min-w-[74px] min-h-[42px] px-2 py-2 text-base sm:text-sm font-mono font-semibold tabular-nums bg-elevated border border-borderline rounded-lg text-ink text-center" />
                <input type="number" inputmode="decimal" step="any" min="0" placeholder="+${unit}" value="${st.weight ?? ''}" data-set-field="weight" data-ex="${exIdx}" data-set="${setIdx}" aria-label="Optional added weight" title="Optional added weight (${unit})" class="w-20 sm:w-24 shrink-0 min-h-[42px] px-2 py-2 text-base sm:text-sm font-mono tabular-nums bg-elevated border border-borderline rounded-lg text-slateink text-center placeholder:text-slateink/50" />
              </div>
            `;
          }

          const isPR = isSetPersonalRecord(state.sessions, ex.name, st, mode, w.editingSessionId || null);

          return `
            <div class="set-row px-3.5 sm:px-5 py-2.5 ${st.done ? 'set-row-done' : ''}">
              <div class="flex items-center gap-2 sm:gap-2.5">
                <div class="w-10 shrink-0 text-center">
                  <div class="font-mono text-xs font-bold text-ink flex items-center justify-center gap-1">
                    <span>${setIdx + 1}</span>
                  </div>
                  ${
                    isPR
                      ? `<span class="pr-pill mt-0.5" title="Beats your previous all-time best!">PR</span>`
                      : `<div class="font-mono text-[10px] text-slateink truncate" title="Previous session">${escapeHtml(prevHint)}</div>`
                  }
                </div>

                ${inputsHtml}

                <select data-set-field="tag" data-ex="${exIdx}" data-set="${setIdx}" aria-label="Set tag" class="hidden sm:block w-24 min-h-[42px] px-2 text-xs font-medium bg-elevated border border-borderline rounded-lg text-ink">
                  <option value="">Tag</option>
                  ${QUICK_SET_TAGS.map((tg) => `<option value="${escapeHtml(tg)}" ${st.tag === tg ? 'selected' : ''}>${escapeHtml(tg)}</option>`).join('')}
                </select>

                <button
                  type="button"
                  data-action="toggle-set-done"
                  data-ex="${exIdx}"
                  data-set="${setIdx}"
                  aria-label="Mark set ${setIdx + 1} complete"
                  class="min-h-[44px] w-[44px] rounded-lg flex items-center justify-center shrink-0 border font-bold transition-colors active:scale-95 ${
                    st.done
                      ? 'bg-pine border-pine text-white check-btn-done'
                      : 'bg-surface border-borderline text-slateink hover:border-pine hover:text-pine'
                  }"
                >
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24">
                    <path class="check-path" stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </button>

                <button
                  type="button"
                  data-action="remove-set"
                  data-ex="${exIdx}"
                  data-set="${setIdx}"
                  aria-label="Remove set ${setIdx + 1}"
                  class="min-h-[40px] w-8 flex items-center justify-center rounded-lg text-slateink hover:text-red-500 hover:bg-red-500/10 transition-colors shrink-0 text-xs"
                >
                  ✕
                </button>
              </div>

              <div class="flex sm:hidden items-center gap-2 mt-2 pl-11">
                <select data-set-field="tag" data-ex="${exIdx}" data-set="${setIdx}" aria-label="Set tag" class="min-h-[36px] px-2 text-xs font-medium bg-elevated border border-borderline rounded-lg text-ink">
                  <option value="">Tag</option>
                  ${QUICK_SET_TAGS.map((tg) => `<option value="${escapeHtml(tg)}" ${st.tag === tg ? 'selected' : ''}>${escapeHtml(tg)}</option>`).join('')}
                </select>
                <input type="text" placeholder="Set note..." value="${escapeHtml(st.note || '')}" data-set-field="note" data-ex="${exIdx}" data-set="${setIdx}" aria-label="Set note" class="flex-1 min-w-0 min-h-[36px] px-2.5 text-base bg-elevated border border-borderline rounded-lg text-ink placeholder:text-slateink/60" />
              </div>
            </div>
          `;
        })
        .join('');

      return `
        <article class="ledger-card overflow-hidden">
          <div class="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-borderline space-y-2.5">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 flex-wrap">
                  ${renderMiniProgressRing(doneInEx, (ex.sets || []).length, 18)}
                  <h3 class="font-display text-base sm:text-lg font-semibold text-ink leading-snug">${escapeHtml(ex.name)}</h3>
                  ${ex.section === 'finisher' ? `<span class="text-[11px] font-semibold text-[#8C611D] dark:text-[#DFB468]">Finisher</span>` : ''}
                  ${ex.perSide ? `<span class="text-[11px] font-mono text-slateink">/ side</span>` : ''}
                </div>
                <div class="text-xs text-slateink mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                  <span class="font-mono">${ex.targetSets} × ${escapeHtml(ex.targetReps || '—')}</span>
                  <span>·</span>
                  <span class="font-mono text-pine dark:text-[#6EC9A4] font-semibold">${doneInEx}/${(ex.sets || []).length} done</span>
                  ${lastPerf ? `<span>·</span><span class="font-mono">Last: <strong class="text-ink">${escapeHtml(lastSummary)}</strong></span><button type="button" data-action="fill-last-ex" data-ex="${exIdx}" class="text-pine dark:text-[#6EC9A4] font-semibold hover:underline">Fill</button>` : ''}
                </div>
              </div>

              <div class="flex items-center gap-1 shrink-0">
                <button type="button" data-action="start-manual-rest" data-sec="${ex.restSeconds || 90}" data-label="${escapeHtml(ex.name)}" title="Start rest timer" class="min-h-[36px] px-2.5 rounded-lg bg-elevated border border-borderline font-mono text-xs font-semibold text-ink hover:border-pine/50">
                  ${ex.restSeconds || 90}s
                </button>
                <button type="button" data-action="move-ex" data-ex="${exIdx}" data-dir="-1" aria-label="Move exercise up" class="min-h-[36px] w-8 rounded-lg text-slateink hover:text-ink hover:bg-elevated">↑</button>
                <button type="button" data-action="move-ex" data-ex="${exIdx}" data-dir="1" aria-label="Move exercise down" class="min-h-[36px] w-8 rounded-lg text-slateink hover:text-ink hover:bg-elevated">↓</button>
                <button type="button" data-action="remove-ex" data-ex="${exIdx}" aria-label="Remove exercise" class="min-h-[36px] w-8 rounded-lg text-slateink hover:text-red-500 hover:bg-red-500/10">✕</button>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <select data-action="change-ex-mode" data-ex="${exIdx}" aria-label="Tracking mode" class="min-h-[34px] bg-elevated border border-borderline rounded-lg px-2.5 text-xs font-medium text-ink">
                  <option value="reps" ${mode === 'reps' ? 'selected' : ''}>Bodyweight / Reps</option>
                  <option value="weight_reps" ${mode === 'weight_reps' ? 'selected' : ''}>Weighted (${unit} × Reps)</option>
                  <option value="time" ${mode === 'time' ? 'selected' : ''}>Timed Hold (sec)</option>
                  <option value="distance_time" ${mode === 'distance_time' ? 'selected' : ''}>Cardio (Dist + Min)</option>
                </select>
                ${
                  ex.formCues
                    ? `<button type="button" data-action="toggle-ex-cues" data-ex="${exIdx}" class="min-h-[34px] px-2.5 rounded-lg border border-borderline text-xs font-semibold text-ink hover:bg-elevated transition-colors">
                        ${showCues ? 'Hide Cue' : 'Form Cue'}
                      </button>`
                    : ''
                }
              </div>
            </div>

            ${
              showCues && ex.formCues
                ? `<p class="text-xs text-ink leading-relaxed pl-3 border-l-2 border-gold py-0.5">${escapeHtml(ex.formCues)}</p>`
                : ''
            }
          </div>

          <div class="divide-y divide-borderline">
            ${setsHtml}
          </div>

          <div class="px-4 sm:px-5 py-3 border-t border-borderline bg-elevated/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <button type="button" data-action="add-set" data-ex="${exIdx}" class="btn-secondary btn-compact self-start">
              + Add Set
            </button>
            <input type="text" placeholder="Exercise note..." value="${escapeHtml(ex.notes || '')}" data-ex-note="${exIdx}" aria-label="Exercise note" class="flex-1 sm:max-w-xs min-h-[36px] px-3 text-base sm:text-xs bg-surface border border-borderline rounded-lg text-ink placeholder:text-slateink/60" />
          </div>
        </article>
      `;
    })
    .join('');

  const cooldownDoneCount = (w.cooldownDone || []).filter((x) => x.done).length;
  const cooldownHtml = `
    <div class="ledger-card overflow-hidden">
      <button type="button" data-action="toggle-runner-section" data-section="cooldown" class="w-full min-h-[48px] px-4 sm:px-5 py-3 flex items-center justify-between gap-2 hover:bg-elevated/50 transition-colors">
        <div class="flex items-center gap-2.5">
          <span class="text-sm font-semibold text-ink">Cooldown & Mobility</span>
          <span class="font-mono text-xs text-slateink">${cooldownDoneCount}/${(w.cooldownDone || []).length}</span>
        </div>
        <span class="text-xs font-semibold text-pine dark:text-[#6EC9A4]">${w._uiCooldownOpen ? 'Hide' : 'Show'}</span>
      </button>
      ${
        w._uiCooldownOpen
          ? `
          <div class="border-t border-borderline divide-y divide-borderline">
            ${
              (w.cooldownDone || []).length === 0
                ? `<p class="px-4 py-3 text-xs text-slateink">No cooldown items.</p>`
                : (w.cooldownDone || [])
                    .map(
                      (item, idx) => `
                    <label class="flex items-center gap-3 px-4 sm:px-5 py-3 hover:bg-elevated/40 cursor-pointer transition-colors">
                      <input type="checkbox" data-action="toggle-cooldown" data-idx="${idx}" ${item.done ? 'checked' : ''} class="w-5 h-5 rounded accent-[#154A38] shrink-0" />
                      <span class="text-sm ${item.done ? 'line-through text-slateink' : 'text-ink'}">${escapeHtml(item.text)}</span>
                    </label>
                  `
                    )
                    .join('')
            }
            <div class="px-4 sm:px-5 py-2.5 bg-elevated/30">
              <button type="button" data-action="check-all-cooldown" class="text-xs font-semibold text-pine dark:text-[#6EC9A4] hover:underline">Check all</button>
            </div>
          </div>
        `
          : ''
      }
    </div>
  `;

  return `
    <section class="space-y-4">
      <!-- Active Workout Header -->
      <div class="ledger-card p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0 flex-1">
            <span class="w-2.5 h-2.5 rounded-full bg-pine-bright shrink-0"></span>
            <input
              id="activeWorkoutTitleInput"
              type="text"
              value="${escapeHtml(w.title)}"
              aria-label="Workout title"
              placeholder="Workout title"
              class="flex-1 min-w-0 font-display text-lg sm:text-xl font-semibold bg-transparent border-b border-transparent hover:border-borderline focus:border-pine text-ink py-0.5"
            />
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <span id="liveSessionClock" class="px-2.5 py-1.5 rounded-lg bg-elevated border border-borderline font-mono tabular-nums text-xs font-bold text-ink">
              ${formatClock(elapsedSec)}
            </span>
            ${wakeLockActive ? `<span class="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-pine-soft text-pine dark:text-[#6EC9A4] text-[11px] font-semibold">Screen Awake</span>` : ''}
          </div>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label for="activeWorkoutDateInput" class="block text-xs font-medium text-slateink mb-1">Date</label>
            <input id="activeWorkoutDateInput" type="date" value="${escapeHtml(w.date)}" class="w-full min-h-[40px] px-2.5 text-base sm:text-xs font-mono bg-elevated border border-borderline rounded-lg text-ink" />
          </div>
          <div>
            <label for="activeWorkoutCategoryInput" class="block text-xs font-medium text-slateink mb-1">Category</label>
            <select id="activeWorkoutCategoryInput" class="w-full min-h-[40px] px-2.5 text-base sm:text-xs font-semibold bg-elevated border border-borderline rounded-lg text-ink">
              ${['Bodyweight', 'Gym', 'Strength', 'Core', 'Cardio', 'Recovery', 'Mobility', 'Hybrid', 'Other']
                .map((c) => `<option value="${c}" ${w.category === c ? 'selected' : ''}>${c}</option>`)
                .join('')}
            </select>
          </div>
          <div>
            <label for="activeWorkoutDurationInput" class="block text-xs font-medium text-slateink mb-1">Duration (min)</label>
            <input id="activeWorkoutDurationInput" type="number" inputmode="numeric" min="0" max="600" value="${w.manualDurationMin ?? Math.max(1, Math.round(elapsedSec / 60))}" class="w-full min-h-[40px] px-2.5 text-base sm:text-xs font-mono bg-elevated border border-borderline rounded-lg text-ink" />
          </div>
          <div>
            <span class="block text-xs font-medium text-slateink mb-1">Energy (1–5)</span>
            <div class="grid grid-cols-5 gap-1">
              ${[1, 2, 3, 4, 5]
                .map(
                  (n) => `
                  <button type="button" data-action="set-energy" data-val="${n}" class="min-h-[40px] rounded-lg text-xs font-mono font-semibold border transition-colors ${
                    w.energyRating === n
                      ? 'bg-pine text-white border-pine'
                      : 'bg-elevated border-borderline text-slateink hover:text-ink'
                  }">${n}</button>
                `
                )
                .join('')}
            </div>
          </div>
        </div>

        <div>
          <div class="flex items-center justify-between text-xs mb-1.5">
            <span class="text-slateink inline-flex items-center gap-2">
              ${renderMiniProgressRing(setCounts.done, setCounts.total, 16)}
              <span>Set completion</span>
            </span>
            <span class="font-mono tabular-nums font-semibold text-ink">${setCounts.done}/${setCounts.total} (${progressPct}%)</span>
          </div>
          <div class="w-full h-1.5 rounded-full bg-elevated overflow-hidden">
            <div class="h-full bg-pine-bright transition-all duration-300" style="width: ${progressPct}%"></div>
          </div>
        </div>
      </div>

      ${warmupHtml}

      <div class="space-y-4">
        ${exercisesHtml || `<div class="ledger-card p-8 text-center text-sm text-slateink">No exercises yet. Add your first exercise below.</div>`}
      </div>

      <div class="flex flex-col sm:flex-row gap-2.5">
        <button type="button" data-action="open-add-exercise-modal" class="btn-secondary flex-1 border-dashed border-pine/45 text-pine dark:text-[#6EC9A4]">
          + Add Exercise
        </button>
        <button type="button" data-action="open-timer-studio" class="btn-secondary">
          Open Tempo Pacer & Timers
        </button>
      </div>

      ${cooldownHtml}

      <!-- Finish Bar -->
      <div class="ledger-card p-4 sm:p-5 space-y-4">
        <div>
          <label for="activeWorkoutNotesInput" class="block text-xs font-semibold text-ink mb-1.5">Session Notes</label>
          <textarea id="activeWorkoutNotesInput" rows="2" placeholder="Form notes, tempo takeaways, or recovery feel..." class="w-full px-3.5 py-2.5 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink placeholder:text-slateink/60">${escapeHtml(w.notes || '')}</textarea>
        </div>

        ${
          w.templateId && !w.editingSessionId
            ? `<label class="flex items-center gap-2.5 text-xs text-slateink cursor-pointer">
                <input id="syncTemplateCheckbox" type="checkbox" ${w._syncBackToTemplate ? 'checked' : ''} class="w-4 h-4 rounded accent-[#154A38]" />
                <span>Also update the routine template with any added or modified exercises</span>
              </label>`
            : ''
        }

        <div class="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <button type="button" data-action="discard-workout" class="btn-secondary ${state.discardArmed ? 'confirm-armed' : 'text-slateink hover:text-red-600 dark:hover:text-red-400'}">
            ${state.discardArmed ? 'Tap again to confirm' : w.editingSessionId ? 'Cancel Edit' : 'Discard Draft'}
          </button>
          <button type="button" id="finishWorkoutBtn" data-action="finish-workout" class="btn-primary sm:px-7">
            ${w.editingSessionId ? 'Update Session' : 'Save Workout'}
          </button>
        </div>
      </div>
    </section>
  `;
}
