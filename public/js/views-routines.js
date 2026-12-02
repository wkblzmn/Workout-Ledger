import { escapeHtml, formatRestBadge, getCategoryStyle } from './ui-helpers.js';
import { DAY_NAMES_FULL, DAY_NAMES_SHORT, getOrderedWeekdays } from './stats.js';
import { ROUTINE_PRESETS } from './presets.js';

export function renderRoutinesView(state) {
  const orderedDays = getOrderedWeekdays(state.settings.weekStartDay);
  const activeTemplates = state.templates.filter((t) => !t.archived);

  const scheduleGridHtml = orderedDays
    .map((dow) => {
      const entry = state.settings.weeklySchedule?.[String(dow)] || { templateId: null, label: 'Rest Day' };
      const optionsHtml = [
        `<option value="">Rest / Open Day</option>`,
        ...activeTemplates.map(
          (t) => `<option value="${t.id}" ${entry.templateId === t.id ? 'selected' : ''}>${escapeHtml(t.name)}</option>`
        )
      ].join('');

      return `
        <div class="py-3 sm:py-3.5 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4">
          <div class="flex items-center gap-2 sm:w-32 shrink-0">
            <span class="font-mono text-xs font-semibold text-slateink w-8">${DAY_NAMES_SHORT[dow]}</span>
            <span class="text-sm font-semibold text-ink">${DAY_NAMES_FULL[dow]}</span>
          </div>
          <select
            data-action="assign-schedule-day"
            data-dow="${dow}"
            aria-label="Routine for ${DAY_NAMES_FULL[dow]}"
            class="flex-1 min-h-[40px] px-3 text-base sm:text-sm font-medium bg-elevated border border-borderline rounded-lg text-ink cursor-pointer"
          >
            ${optionsHtml}
          </select>
        </div>
      `;
    })
    .join('');

  const templateCardsHtml = activeTemplates
    .map((tpl) => {
      const style = getCategoryStyle(tpl.category);
      const exList = (tpl.exercises || [])
        .map(
          (ex) => `
          <li class="flex items-baseline justify-between gap-3 text-xs py-2">
            <span class="text-ink truncate">
              ${escapeHtml(ex.name)}
              ${ex.section === 'finisher' ? `<span class="text-[11px] text-[#8C611D] dark:text-[#DFB468] ml-1">Finisher</span>` : ''}
            </span>
            <span class="font-mono tabular-nums text-slateink shrink-0">
              ${ex.targetSets}×${escapeHtml(ex.targetReps)} · ${formatRestBadge(ex.restSeconds)}
            </span>
          </li>
        `
        )
        .join('');

      return `
        <article class="ledger-card card-interactive p-5 flex flex-col justify-between gap-4">
          <div class="space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <h3 class="font-display text-lg font-semibold text-ink leading-snug">${escapeHtml(tpl.name)}</h3>
                ${tpl.description ? `<p class="text-xs text-slateink mt-0.5">${escapeHtml(tpl.description)}</p>` : ''}
              </div>
              <span class="text-[11px] font-semibold px-2 py-0.5 rounded border shrink-0 ${style.badge}">
                ${escapeHtml(tpl.shortCode || tpl.category)}
              </span>
            </div>

            <ul class="divide-y divide-borderline border-y border-borderline">
              ${exList || `<li class="text-xs text-slateink py-2.5">No exercises added yet.</li>`}
            </ul>
          </div>

          <div class="flex items-center justify-between gap-2">
            <button type="button" data-action="start-template" data-id="${tpl.id}" class="btn-primary btn-compact">
              Start Routine
            </button>
            <div class="flex items-center gap-1.5">
              <button type="button" data-action="edit-template" data-id="${tpl.id}" class="btn-secondary btn-compact">Edit</button>
              <button type="button" data-action="duplicate-template" data-id="${tpl.id}" class="btn-secondary btn-compact text-slateink">Copy</button>
              <button type="button" data-action="delete-template" data-id="${tpl.id}" class="btn-secondary btn-compact text-slateink hover:text-red-600 dark:hover:text-red-400">Delete</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  const presetsHtml = ROUTINE_PRESETS.map(
    (p) => `
      <div class="py-3.5 px-4 sm:px-5 flex items-center justify-between gap-3">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="text-sm font-semibold text-ink truncate">${escapeHtml(p.name)}</span>
            <span class="text-[11px] font-medium text-[#8C611D] dark:text-[#DFB468] shrink-0">${escapeHtml(p.badge)}</span>
          </div>
          <p class="text-xs text-slateink mt-0.5 truncate">${p.exercises.map((e) => e.name).join(' · ')}</p>
        </div>
        <button type="button" data-action="add-preset-template" data-preset-id="${p.id}" class="btn-secondary btn-compact shrink-0">
          + Add
        </button>
      </div>
    `
  ).join('');

  const rulesHtml = (state.settings.progressionRules || [])
    .map(
      (rule, i) => `
      <li class="flex items-start gap-3 py-2.5 text-sm text-ink leading-relaxed">
        <span class="font-mono text-xs font-semibold text-pine dark:text-[#6EC9A4] pt-0.5 shrink-0">${String(i + 1).padStart(2, '0')}</span>
        <span>${escapeHtml(rule)}</span>
      </li>
    `
    )
    .join('');

  return `
    <!-- Section Header + New Routine -->
    <div class="flex flex-wrap items-end justify-between gap-3 view-enter">
      <div>
        <h2 class="font-display text-2xl sm:text-3xl font-semibold text-ink">Routines & Weekly Split</h2>
        <p class="text-xs sm:text-sm text-slateink mt-1">Change your split anytime — past workout logs always stay intact.</p>
      </div>
      <button type="button" data-action="new-template" class="btn-primary">
        Create Routine
      </button>
    </div>

    <!-- Weekly Schedule -->
    <section class="ledger-card overflow-hidden">
      <div class="px-4 py-3.5 sm:px-5 border-b border-borderline">
        <h3 class="text-sm font-semibold text-ink">Weekly Schedule</h3>
      </div>
      <div class="divide-y divide-borderline">
        ${scheduleGridHtml}
      </div>
    </section>

    <!-- Routine Templates Grid -->
    <section class="space-y-3">
      <h3 class="text-sm font-semibold text-ink">Saved Routines (${activeTemplates.length})</h3>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${templateCardsHtml || `<div class="ledger-card p-8 text-center text-sm text-slateink md:col-span-2">No routines yet. Create one above or add a Gym preset below.</div>`}
      </div>
    </section>

    <!-- Gym Presets & Progression Rules -->
    <section class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div class="ledger-card overflow-hidden lg:col-span-7">
        <div class="px-4 py-3.5 sm:px-5 border-b border-borderline">
          <h3 class="text-sm font-semibold text-ink">Ready-to-Add Gym & Cardio Splits</h3>
          <p class="text-xs text-slateink mt-0.5">Add weighted splits in one click whenever your setup changes.</p>
        </div>
        <div class="divide-y divide-borderline">
          ${presetsHtml}
        </div>
      </div>

      <div class="ledger-card p-5 lg:col-span-5 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-sm font-semibold text-ink">Progression Rules</h3>
          <button type="button" data-action="edit-progression-rules" class="text-xs font-semibold text-pine dark:text-[#6EC9A4] hover:underline">
            Edit Rules
          </button>
        </div>
        <ol class="divide-y divide-borderline border-t border-borderline">
          ${rulesHtml || `<li class="py-3 text-xs text-slateink">No progression rules set.</li>`}
        </ol>
      </div>
    </section>
  `;
}

export function buildTemplateEditorModalHtml(tpl = null) {
  const isEdit = Boolean(tpl?.id);
  const data = tpl || {
    name: '',
    shortCode: '',
    category: 'Bodyweight',
    description: '',
    targetDurationMin: 60,
    warmup: [],
    exercises: [
      {
        name: '',
        section: 'main',
        trackingType: 'reps',
        perSide: false,
        targetSets: 3,
        targetReps: '8–12',
        restSeconds: 90,
        muscleGroup: 'Chest',
        formCues: ''
      }
    ],
    cooldown: []
  };

  const warmupText = (data.warmup || []).map((w) => w.text || '').join('\n');
  const cooldownText = (data.cooldown || []).map((c) => c.text || '').join('\n');
  const exerciseRows = (data.exercises || []).map((ex, i) => buildTemplateExerciseRowHtml(ex, i)).join('');

  return `
    <div class="px-5 py-4 border-b border-borderline flex items-center justify-between gap-3 shrink-0">
      <h3 class="font-display text-lg font-semibold text-ink">${isEdit ? `Edit ${escapeHtml(data.name)}` : 'Create Routine'}</h3>
      <button type="button" data-action="close-modal" aria-label="Close dialog" class="h-9 w-9 rounded-lg text-slateink hover:text-ink hover:bg-elevated flex items-center justify-center">✕</button>
    </div>

    <form id="templateEditorForm" data-template-id="${escapeHtml(data.id || '')}" class="p-5 overflow-y-auto space-y-4 flex-1">
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div class="sm:col-span-6">
          <label class="block text-xs font-semibold text-ink mb-1">Routine Name *</label>
          <input name="name" type="text" required value="${escapeHtml(data.name)}" placeholder="e.g., Day A — Chest Push or Gym Push" class="w-full min-h-[42px] px-3 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink" />
        </div>
        <div class="sm:col-span-3">
          <label class="block text-xs font-semibold text-ink mb-1">Short Tag</label>
          <input name="shortCode" type="text" value="${escapeHtml(data.shortCode || '')}" placeholder="Day A" class="w-full min-h-[42px] px-3 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink" />
        </div>
        <div class="sm:col-span-3">
          <label class="block text-xs font-semibold text-ink mb-1">Category</label>
          <select name="category" class="w-full min-h-[42px] px-3 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink">
            ${['Bodyweight', 'Gym', 'Strength', 'Core', 'Cardio', 'Recovery', 'Mobility', 'Hybrid', 'Other']
              .map((c) => `<option value="${c}" ${data.category === c ? 'selected' : ''}>${c}</option>`)
              .join('')}
          </select>
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div class="sm:col-span-9">
          <label class="block text-xs font-semibold text-ink mb-1">Description</label>
          <input name="description" type="text" value="${escapeHtml(data.description || '')}" placeholder="Focus & finisher notes" class="w-full min-h-[42px] px-3 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink" />
        </div>
        <div class="sm:col-span-3">
          <label class="block text-xs font-semibold text-ink mb-1">Duration (min)</label>
          <input name="targetDurationMin" type="number" inputmode="numeric" min="5" max="360" value="${data.targetDurationMin || 60}" class="w-full min-h-[42px] px-3 text-base sm:text-sm font-mono bg-elevated border border-borderline rounded-lg text-ink" />
        </div>
      </div>

      <div class="space-y-2.5">
        <div class="flex items-center justify-between">
          <span class="text-xs font-semibold text-ink">Exercises</span>
          <button type="button" id="addTplExerciseRowBtn" class="text-xs font-semibold text-pine dark:text-[#6EC9A4] hover:underline">+ Add Exercise</button>
        </div>
        <div id="tplExerciseRows" class="divide-y divide-borderline border border-borderline rounded-lg overflow-hidden">
          ${exerciseRows}
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label class="block text-xs font-semibold text-ink mb-1">Warm-Up (one per line)</label>
          <textarea name="warmup" rows="3" placeholder="Wrist circles&#10;Arm circles" class="w-full px-3 py-2 text-base sm:text-xs bg-elevated border border-borderline rounded-lg text-ink">${escapeHtml(warmupText)}</textarea>
        </div>
        <div>
          <label class="block text-xs font-semibold text-ink mb-1">Cooldown (one per line)</label>
          <textarea name="cooldown" rows="3" placeholder="Chest stretch&#10;Child's pose" class="w-full px-3 py-2 text-base sm:text-xs bg-elevated border border-borderline rounded-lg text-ink">${escapeHtml(cooldownText)}</textarea>
        </div>
      </div>
    </form>

    <div class="px-5 py-3.5 border-t border-borderline flex items-center justify-end gap-2 shrink-0">
      <button type="button" data-action="close-modal" class="btn-secondary btn-compact">Cancel</button>
      <button type="submit" form="templateEditorForm" class="btn-primary btn-compact">${isEdit ? 'Save Routine' : 'Create Routine'}</button>
    </div>
  `;
}

export function buildTemplateExerciseRowHtml(ex = {}, idx = 0) {
  return `
    <div class="tpl-ex-row p-3.5 bg-surface space-y-2.5" data-row-idx="${idx}">
      <div class="flex items-center gap-2">
        <input data-tpl-field="name" type="text" required value="${escapeHtml(ex.name || '')}" placeholder="Exercise name" class="flex-1 min-w-0 min-h-[38px] px-3 text-base sm:text-sm font-semibold bg-elevated border border-borderline rounded-lg text-ink" />
        <button type="button" data-action="remove-tpl-ex-row" aria-label="Remove exercise row" class="h-9 w-9 rounded-lg text-slateink hover:text-red-500 hover:bg-red-500/10 text-xs">✕</button>
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-6 gap-2">
        <select data-tpl-field="section" class="min-h-[36px] px-2 text-xs bg-elevated border border-borderline rounded-lg text-ink">
          <option value="main" ${ex.section !== 'finisher' ? 'selected' : ''}>Main</option>
          <option value="finisher" ${ex.section === 'finisher' ? 'selected' : ''}>Finisher</option>
        </select>
        <select data-tpl-field="trackingType" class="min-h-[36px] px-2 text-xs bg-elevated border border-borderline rounded-lg text-ink">
          <option value="reps" ${ex.trackingType === 'reps' || !ex.trackingType ? 'selected' : ''}>Reps</option>
          <option value="weight_reps" ${ex.trackingType === 'weight_reps' ? 'selected' : ''}>Weight × Reps</option>
          <option value="time" ${ex.trackingType === 'time' ? 'selected' : ''}>Time (sec)</option>
          <option value="distance_time" ${ex.trackingType === 'distance_time' ? 'selected' : ''}>Dist + Time</option>
        </select>
        <input data-tpl-field="targetSets" type="number" min="1" max="20" value="${ex.targetSets || 3}" title="Target sets" placeholder="Sets" class="min-h-[36px] px-2 text-xs font-mono bg-elevated border border-borderline rounded-lg text-ink" />
        <input data-tpl-field="targetReps" type="text" value="${escapeHtml(ex.targetReps || '8–12')}" title="Target reps or duration" placeholder="6–8 / 30s" class="min-h-[36px] px-2 text-xs font-mono bg-elevated border border-borderline rounded-lg text-ink" />
        <input data-tpl-field="restSeconds" type="number" min="0" max="600" value="${ex.restSeconds ?? 90}" title="Rest seconds" placeholder="Rest (s)" class="min-h-[36px] px-2 text-xs font-mono bg-elevated border border-borderline rounded-lg text-ink" />
        <input data-tpl-field="muscleGroup" type="text" value="${escapeHtml(ex.muscleGroup || '')}" placeholder="Muscle" class="min-h-[36px] px-2 text-xs bg-elevated border border-borderline rounded-lg text-ink" />
      </div>
      <div class="flex flex-col sm:flex-row sm:items-center gap-2">
        <input data-tpl-field="formCues" type="text" value="${escapeHtml(ex.formCues || '')}" placeholder="Form cues & coach tip..." class="flex-1 min-h-[36px] px-2.5 text-base sm:text-xs bg-elevated border border-borderline rounded-lg text-ink" />
        <label class="inline-flex items-center gap-1.5 text-xs text-slateink shrink-0 cursor-pointer">
          <input data-tpl-field="perSide" type="checkbox" ${ex.perSide ? 'checked' : ''} class="rounded accent-[#154A38]" />
          <span>Per side</span>
        </label>
      </div>
    </div>
  `;
}
