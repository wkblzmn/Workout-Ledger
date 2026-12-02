import { escapeHtml, renderProgressionChartSvg } from './ui-helpers.js';
import {
  collectExerciseHistory,
  countActiveDaysInWeek,
  formatNiceDate,
  formatSetCompact,
  getLoggedExerciseNames,
  getWeekStartIso,
  toLocalIsoDate
} from './stats.js';

export function renderProgressView(state) {
  const unit = state.settings.weightUnit || 'kg';
  const benchmarks = state.settings.benchmarks || [];
  const exercisesList = getLoggedExerciseNames(state.sessions, state.templates);
  const selectedExercise =
    state.selectedProgressExercise ||
    (exercisesList[0]?.name ?? 'Tempo Push-Ups');

  const historyPoints = collectExerciseHistory(state.sessions, selectedExercise);
  const latestPoint = historyPoints[historyPoints.length - 1] || null;

  const maxRepsPR = historyPoints.reduce((m, p) => Math.max(m, p.maxReps), 0);
  const maxWeightPR = historyPoints.reduce((m, p) => Math.max(m, p.maxWeight), 0);
  const bestE1rmPR = historyPoints.reduce((m, p) => Math.max(m, p.bestE1rm), 0);
  const maxHoldPR = historyPoints.reduce((m, p) => Math.max(m, p.maxHoldSec), 0);

  const primaryUnitLabel =
    latestPoint?.primaryUnit === 'weight'
      ? unit
      : latestPoint?.primaryUnit === 'sec'
        ? 'sec'
        : 'reps';

  const exerciseOptionsHtml = exercisesList
    .map(
      (item) => `<option value="${escapeHtml(item.name)}" ${item.name.toLowerCase() === selectedExercise.toLowerCase() ? 'selected' : ''}>${escapeHtml(item.name)} (${item.count})</option>`
    )
    .join('');

  const recentPerfRows = [...historyPoints]
    .reverse()
    .slice(0, 10)
    .map((pt) => {
      const setsStr = pt.sets.map((st) => formatSetCompact(st, pt.trackingType, unit)).join(' · ');
      return `
        <tr class="border-t border-borderline text-xs">
          <td class="py-2.5 pr-3 font-mono text-slateink whitespace-nowrap">${escapeHtml(pt.date)}</td>
          <td class="py-2.5 px-2 font-mono font-semibold text-ink">${escapeHtml(setsStr)}${pt.perSide ? ' /s' : ''}</td>
          <td class="py-2.5 pl-2 text-right font-mono text-pine dark:text-[#6EC9A4] font-bold whitespace-nowrap">
            ${pt.primaryMetric} ${escapeHtml(primaryUnitLabel)}
          </td>
        </tr>
      `;
    })
    .join('');

  const benchmarkHeaders = benchmarks
    .map((b) => `<th class="py-3 px-3 whitespace-nowrap">${escapeHtml(b.name)}${b.unit ? ` (${escapeHtml(b.unit)})` : ''}</th>`)
    .join('');

  const checkinDesktopRows = (state.checkins || [])
    .map((c) => {
      const benchCells = benchmarks
        .map((b) => {
          const val = c.metrics?.[b.id] ?? c.metrics?.[b.name] ?? '';
          return `<td class="py-3 px-3 font-mono text-xs text-ink">${val !== '' ? escapeHtml(String(val)) : '<span class="text-slateink">—</span>'}</td>`;
        })
        .join('');

      return `
        <tr class="border-t border-borderline hover:bg-elevated/40 transition-colors">
          <td class="py-3 pl-5 pr-3 whitespace-nowrap">
            <div class="font-semibold text-sm text-ink">${escapeHtml(c.label)}</div>
            <div class="font-mono text-[11px] text-slateink">${escapeHtml(c.weekStart)}</div>
          </td>
          ${benchCells}
          <td class="py-3 px-3 font-mono tabular-nums text-xs font-bold text-pine dark:text-[#6EC9A4] whitespace-nowrap">
            ${c.daysCompleted} / ${c.daysTarget}
          </td>
          <td class="py-3 px-3 font-mono tabular-nums text-xs text-ink whitespace-nowrap">
            ${c.bodyWeight !== null ? `${c.bodyWeight} ${unit}` : '<span class="text-slateink">—</span>'}
          </td>
          <td class="py-3 px-3 text-xs text-slateink max-w-xs truncate">${escapeHtml(c.notes || '—')}</td>
          <td class="py-3 pl-2 pr-5 text-right whitespace-nowrap">
            <button type="button" data-action="edit-checkin" data-id="${c.id}" class="text-xs font-semibold text-pine dark:text-[#6EC9A4] hover:underline mr-2">Edit</button>
            <button type="button" data-action="delete-checkin" data-id="${c.id}" aria-label="Delete check-in" class="text-xs font-semibold text-slateink hover:text-red-500">✕</button>
          </td>
        </tr>
      `;
    })
    .join('');

  const checkinMobileCards = (state.checkins || [])
    .map((c) => {
      const metricsPairs = benchmarks
        .map((b) => {
          const val = c.metrics?.[b.id] ?? c.metrics?.[b.name];
          if (val === undefined || val === null || val === '') return '';
          return `<span class="text-xs"><span class="text-slateink">${escapeHtml(b.name)}:</span> <strong class="font-mono text-ink">${escapeHtml(String(val))}${b.unit ? ` ${escapeHtml(b.unit)}` : ''}</strong></span>`;
        })
        .filter(Boolean)
        .join(' · ');

      return `
        <div class="p-4 space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="font-display text-base font-semibold text-ink">${escapeHtml(c.label)}</div>
              <div class="font-mono text-xs text-slateink">Week of ${formatNiceDate(c.weekStart)}</div>
            </div>
            <div class="text-right">
              <div class="font-mono text-xs font-bold text-pine dark:text-[#6EC9A4]">${c.daysCompleted}/${c.daysTarget} days</div>
              ${c.bodyWeight !== null ? `<div class="font-mono text-xs text-slateink">${c.bodyWeight} ${unit}</div>` : ''}
            </div>
          </div>
          ${metricsPairs ? `<div class="flex flex-wrap gap-x-2 gap-y-1">${metricsPairs}</div>` : ''}
          ${c.notes ? `<p class="text-xs text-slateink">${escapeHtml(c.notes)}</p>` : ''}
          <div class="flex items-center justify-end gap-3 pt-1">
            <button type="button" data-action="edit-checkin" data-id="${c.id}" class="text-xs font-semibold text-pine dark:text-[#6EC9A4]">Edit</button>
            <button type="button" data-action="delete-checkin" data-id="${c.id}" class="text-xs font-semibold text-slateink hover:text-red-500">Delete</button>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <!-- Weekly Check-In Tracker -->
    <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3 view-enter">
      <div>
        <h2 class="font-display text-2xl sm:text-3xl font-semibold text-ink">Progress & Weekly Check-Ins</h2>
        <p class="text-xs sm:text-sm text-slateink mt-1">Track weekly max push-ups, hollow holds, body weight, or future gym lift PRs.</p>
      </div>
      <div class="flex items-center gap-2 shrink-0">
        <button type="button" data-action="manage-benchmarks" class="btn-secondary btn-compact">Edit Columns</button>
        <button type="button" data-action="new-checkin" class="btn-primary btn-compact">+ Log Check-In</button>
      </div>
    </div>

    <section class="ledger-card overflow-hidden">
      ${
        (state.checkins || []).length === 0
          ? `<div class="py-12 px-4 text-center">
              <p class="font-display text-base font-semibold text-ink">No weekly check-ins yet</p>
              <p class="text-xs text-slateink mt-1 max-w-sm mx-auto">Record Week 1 to log Clean Tempo Push-Ups Max, Hollow Hold seconds, and days completed.</p>
            </div>`
          : `
            <div class="sm:hidden divide-y divide-borderline">${checkinMobileCards}</div>
            <div class="hidden sm:block overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-borderline bg-elevated/40 text-[11px] font-semibold text-slateink">
                    <th class="py-3 pl-5 pr-3">Week</th>
                    ${benchmarkHeaders}
                    <th class="py-3 px-3">Days</th>
                    <th class="py-3 px-3">Body Weight</th>
                    <th class="py-3 px-3">Notes</th>
                    <th class="py-3 pl-2 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>${checkinDesktopRows}</tbody>
              </table>
            </div>
          `
      }
    </section>

    <!-- Exercise Progression Curve -->
    <section class="ledger-card overflow-hidden">
      <div class="p-4 sm:p-5 border-b border-borderline flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 class="font-display text-xl font-semibold text-ink">Exercise Progression</h3>
          <p class="text-xs text-slateink mt-0.5">Best set logged per session (${escapeHtml(primaryUnitLabel)})</p>
        </div>
        <select id="progressExerciseSelect" aria-label="Select exercise to inspect" class="w-full sm:w-72 min-h-[42px] px-3.5 text-base sm:text-sm font-semibold bg-elevated border border-borderline rounded-lg text-ink cursor-pointer">
          ${exerciseOptionsHtml || `<option value="Tempo Push-Ups">Tempo Push-Ups (0)</option>`}
        </select>
      </div>

      <!-- Flat Hairline PR Strip -->
      <div class="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-borderline border-b border-borderline">
        <div class="p-4">
          <div class="text-xs text-slateink">Sessions</div>
          <div class="font-mono tabular-nums text-lg font-bold text-ink mt-0.5">${historyPoints.length}</div>
        </div>
        <div class="p-4">
          <div class="text-xs text-slateink">Best single-set reps</div>
          <div class="font-mono tabular-nums text-lg font-bold text-pine dark:text-[#6EC9A4] mt-0.5">${maxRepsPR > 0 ? maxRepsPR : '—'}</div>
        </div>
        <div class="p-4">
          <div class="text-xs text-slateink">${maxWeightPR > 0 ? `Heaviest load (${unit})` : 'Longest hold'}</div>
          <div class="font-mono tabular-nums text-lg font-bold text-[#8C611D] dark:text-[#DFB468] mt-0.5">
            ${maxWeightPR > 0 ? `${maxWeightPR} ${unit}` : maxHoldPR > 0 ? `${maxHoldPR} sec` : '—'}
          </div>
        </div>
        <div class="p-4">
          <div class="text-xs text-slateink">${bestE1rmPR > 0 ? `Est. 1RM (${unit})` : 'Latest peak'}</div>
          <div class="font-mono tabular-nums text-lg font-bold text-ink mt-0.5">
            ${bestE1rmPR > 0 ? `${bestE1rmPR} ${unit}` : latestPoint ? `${latestPoint.primaryMetric} ${primaryUnitLabel}` : '—'}
          </div>
        </div>
      </div>

      <div class="p-4 sm:p-5 space-y-5">
        <div>${renderProgressionChartSvg(historyPoints, primaryUnitLabel)}</div>

        ${
          historyPoints.length > 0
            ? `
              <div class="overflow-x-auto border-t border-borderline pt-4">
                <table class="w-full text-left border-collapse">
                  <thead>
                    <tr class="text-[11px] font-semibold text-slateink">
                      <th class="pb-2 pr-3">Date</th>
                      <th class="pb-2 px-2">Logged Sets</th>
                      <th class="pb-2 pl-2 text-right">Best Set</th>
                    </tr>
                  </thead>
                  <tbody>${recentPerfRows}</tbody>
                </table>
              </div>
            `
            : ''
        }
      </div>
    </section>
  `;
}

export function buildCheckinModalHtml(state, existing = null) {
  const isEdit = Boolean(existing?.id);
  const todayIso = toLocalIsoDate();
  const defaultWeekStart = existing?.weekStart || getWeekStartIso(todayIso, state.settings.weekStartDay);
  const autoDays = countActiveDaysInWeek(state.sessions, defaultWeekStart);
  const nextWeekNum = (state.checkins?.length || 0) + 1;
  const benchmarks = state.settings.benchmarks || [];
  const unit = state.settings.weightUnit || 'kg';

  const benchInputs = benchmarks
    .map((b) => {
      const val = existing?.metrics?.[b.id] ?? existing?.metrics?.[b.name] ?? '';
      return `
        <div>
          <label class="block text-xs font-semibold text-ink mb-1">
            ${escapeHtml(b.name)} ${b.unit ? `(${escapeHtml(b.unit)})` : ''}
          </label>
          <input data-bench-id="${escapeHtml(b.id)}" type="text" value="${escapeHtml(String(val))}" placeholder="${escapeHtml(b.placeholder || 'Enter result')}" class="w-full min-h-[42px] px-3 text-base sm:text-sm font-mono bg-elevated border border-borderline rounded-lg text-ink" />
        </div>
      `;
    })
    .join('');

  return `
    <div class="px-5 py-4 border-b border-borderline flex items-center justify-between gap-3 shrink-0">
      <h3 class="font-display text-lg font-semibold text-ink">${isEdit ? 'Edit Weekly Check-In' : 'Log Weekly Check-In'}</h3>
      <button type="button" data-action="close-modal" aria-label="Close dialog" class="h-9 w-9 rounded-lg text-slateink hover:text-ink hover:bg-elevated flex items-center justify-center">✕</button>
    </div>

    <form id="checkinForm" data-checkin-id="${escapeHtml(existing?.id || '')}" class="p-5 overflow-y-auto space-y-4 flex-1">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-ink mb-1">Week Label *</label>
          <input name="label" type="text" required value="${escapeHtml(existing?.label || `Week ${nextWeekNum}`)}" placeholder="Week 1" class="w-full min-h-[42px] px-3 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-ink mb-1">Week Start Date *</label>
          <input name="weekStart" type="date" required value="${escapeHtml(defaultWeekStart)}" class="w-full min-h-[42px] px-3 text-base sm:text-sm font-mono bg-elevated border border-borderline rounded-lg text-ink" />
        </div>
      </div>

      <div class="grid grid-cols-3 gap-3">
        <div>
          <label class="block text-xs font-semibold text-ink mb-1">Days Done</label>
          <input name="daysCompleted" type="number" inputmode="numeric" min="0" max="7" value="${existing ? existing.daysCompleted : autoDays}" class="w-full min-h-[42px] px-3 text-base sm:text-sm font-mono bg-elevated border border-borderline rounded-lg text-ink" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-ink mb-1">Target Days</label>
          <input name="daysTarget" type="number" inputmode="numeric" min="1" max="7" value="${existing?.daysTarget ?? state.settings.weeklyGoalDays ?? 7}" class="w-full min-h-[42px] px-3 text-base sm:text-sm font-mono bg-elevated border border-borderline rounded-lg text-ink" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-ink mb-1">Body Weight (${unit})</label>
          <input name="bodyWeight" type="number" inputmode="decimal" step="0.1" min="20" max="300" value="${existing?.bodyWeight ?? ''}" placeholder="Optional" class="w-full min-h-[42px] px-3 text-base sm:text-sm font-mono bg-elevated border border-borderline rounded-lg text-ink" />
        </div>
      </div>

      ${benchInputs ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${benchInputs}</div>` : ''}

      <div>
        <label class="block text-xs font-semibold text-ink mb-1">Notes</label>
        <textarea name="notes" rows="3" placeholder="What improved this week? Ready to slow tempo or add a 5th set?" class="w-full px-3 py-2 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink">${escapeHtml(existing?.notes || '')}</textarea>
      </div>
    </form>

    <div class="px-5 py-3.5 border-t border-borderline flex items-center justify-end gap-2 shrink-0">
      <button type="button" data-action="close-modal" class="btn-secondary btn-compact">Cancel</button>
      <button type="submit" form="checkinForm" class="btn-primary btn-compact">${isEdit ? 'Update Check-In' : 'Save Check-In'}</button>
    </div>
  `;
}
