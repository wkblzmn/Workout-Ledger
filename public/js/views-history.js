import {
  escapeHtml,
  getCategoryStyle,
  renderDailySparkBarsSvg
} from './ui-helpers.js';
import {
  computeSessionVolume,
  countSessionSets,
  formatMonthHeading,
  formatNiceDate,
  formatSetCompact,
  toLocalIsoDate
} from './stats.js';

export function renderHistoryView(state) {
  const todayMonth = toLocalIsoDate().slice(0, 7);
  const monthKey = state.historyMonth;
  const showAll = state.historyScope === 'all';
  const unit = state.settings.weightUnit || 'kg';

  const scopedSessions = showAll
    ? state.sessions
    : state.sessions.filter((s) => s.date.startsWith(monthKey));

  const activeSessions = scopedSessions.filter((s) => s.status !== 'rest');
  const totalSets = activeSessions.reduce((sum, s) => sum + countSessionSets(s).done, 0);
  const totalMinutes = activeSessions.reduce((sum, s) => sum + (s.durationMin || 0), 0);
  const totalWeightLoad = activeSessions.reduce((sum, s) => sum + computeSessionVolume(s).totalWeightLoad, 0);

  const [yr, mo] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const byDate = new Map();
  for (const s of state.sessions) {
    if (!s.date.startsWith(monthKey)) continue;
    if (!byDate.has(s.date)) byDate.set(s.date, []);
    byDate.get(s.date).push(s);
  }

  let peakDay = null;
  const sparkDays = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${monthKey}-${String(d).padStart(2, '0')}`;
    const list = byDate.get(iso) || [];
    const sets = list.reduce((acc, s) => acc + countSessionSets(s).done, 0);
    const minutes = list.reduce((acc, s) => acc + (s.durationMin || 0), 0);
    const isRestOnly = list.length > 0 && list.every((s) => s.status === 'rest');
    const titles = list.map((s) => s.title).join(', ');
    const item = { day: d, iso, sets, minutes, sessionsCount: list.length, isRestOnly, titles };
    sparkDays.push(item);
    if (sets > 0 && (!peakDay || sets > peakDay.sets)) peakDay = item;
  }

  const catCounts = new Map();
  for (const s of scopedSessions) {
    const cat = s.status === 'rest' ? 'Recovery' : s.category || 'Bodyweight';
    catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
  }
  const catSorted = [...catCounts.entries()].sort((a, b) => b[1] - a[1]);
  const totalScoped = scopedSessions.length || 1;

  const stackedBarHtml = catSorted
    .map(([cat, count]) => {
      const pct = Math.max(4, Math.round((count / totalScoped) * 100));
      const style = getCategoryStyle(cat);
      return `<div style="width: ${pct}%; background-color: ${style.bar}" title="${escapeHtml(cat)}: ${count}"></div>`;
    })
    .join('');

  const catBreakdownHtml = catSorted
    .map(([cat, count]) => {
      const pct = Math.round((count / totalScoped) * 100);
      const style = getCategoryStyle(cat);
      return `
        <button type="button" data-action="filter-history-cat" data-cat="${escapeHtml(cat)}" class="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-elevated transition-colors text-xs">
          <span class="flex items-center gap-2 min-w-0">
            <span class="w-2 h-2 rounded-full shrink-0" style="background-color: ${style.dot}"></span>
            <span class="font-medium text-ink truncate">${escapeHtml(cat)}</span>
          </span>
          <span class="font-mono tabular-nums text-slateink shrink-0">${count} (${pct}%)</span>
        </button>
      `;
    })
    .join('');

  const q = (state.historySearch || '').trim().toLowerCase();
  const catFilter = state.historyCategory || 'All';
  let filtered = scopedSessions.filter((s) => {
    if (catFilter !== 'All') {
      const effCat = s.status === 'rest' ? 'Recovery' : s.category || 'Bodyweight';
      if (effCat !== catFilter) return false;
    }
    if (!q) return true;
    if (s.title.toLowerCase().includes(q)) return true;
    if ((s.notes || '').toLowerCase().includes(q)) return true;
    if ((s.category || '').toLowerCase().includes(q)) return true;
    return (s.exercises || []).some((ex) => (ex.name || '').toLowerCase().includes(q));
  });

  if (state.historySort === 'date-asc') {
    filtered = [...filtered].sort((a, b) => a.date.localeCompare(b.date));
  } else if (state.historySort === 'duration-desc') {
    filtered = [...filtered].sort((a, b) => (b.durationMin || 0) - (a.durationMin || 0));
  } else if (state.historySort === 'sets-desc') {
    filtered = [...filtered].sort((a, b) => countSessionSets(b).done - countSessionSets(a).done);
  } else {
    filtered = [...filtered].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  }

  const allCategories = ['All', ...new Set(['Bodyweight', 'Gym', 'Strength', 'Core', 'Cardio', 'Recovery', ...catSorted.map(([c]) => c)])];
  const filterPillsHtml = allCategories
    .map((cat) => {
      const active = catFilter === cat;
      return `
        <button type="button" data-action="filter-history-cat" data-cat="${escapeHtml(cat)}" class="min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
          active
            ? 'bg-pine text-white border-pine'
            : 'bg-surface border-borderline text-slateink hover:text-ink'
        }">
          ${escapeHtml(cat)}
        </button>
      `;
    })
    .join('');

  const mobileCardsHtml = filtered
    .map((s) => {
      const setCount = countSessionSets(s);
      const style = getCategoryStyle(s.status === 'rest' ? 'Recovery' : s.category);
      const exSummary =
        s.status === 'rest'
          ? 'Rest & recovery day'
          : (s.exercises || []).map((e) => e.name).slice(0, 3).join(' · ') +
            ((s.exercises || []).length > 3 ? ` +${s.exercises.length - 3}` : '');

      return `
        <div class="p-4 space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <span class="font-mono text-xs text-slateink">${formatNiceDate(s.date)}</span>
                <span class="text-[11px] font-semibold px-2 py-0.5 rounded border ${style.badge}">
                  ${escapeHtml(s.status === 'rest' ? 'Rest' : s.category)}
                </span>
              </div>
              <button type="button" data-action="view-session" data-id="${s.id}" class="text-left font-display text-base font-semibold text-ink hover:text-pine dark:hover:text-[#6EC9A4] mt-1 block truncate max-w-full">
                ${escapeHtml(s.title)}
              </button>
            </div>
            <div class="text-right shrink-0">
              <div class="font-mono tabular-nums text-xs font-bold text-ink">${s.status === 'rest' ? 'Rest' : `${setCount.done} sets`}</div>
              <div class="font-mono text-xs text-slateink">${s.durationMin ? `${s.durationMin}m` : '—'}</div>
            </div>
          </div>
          <p class="text-xs text-slateink line-clamp-1">${escapeHtml(exSummary || 'No exercises logged')}</p>
          <div class="flex items-center justify-between pt-1">
            <span class="text-xs text-slateink">${s.energyRating ? `Energy ${s.energyRating}/5` : ''}</span>
            <div class="flex items-center gap-3">
              <button type="button" data-action="view-session" data-id="${s.id}" class="text-xs font-semibold text-pine dark:text-[#6EC9A4]">View</button>
              <button type="button" data-action="edit-session" data-id="${s.id}" class="text-xs font-semibold text-slateink hover:text-ink">Edit</button>
              <button type="button" data-action="delete-session" data-id="${s.id}" class="text-xs font-semibold text-slateink hover:text-red-500">Delete</button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  const desktopRowsHtml = filtered
    .map((s) => {
      const setCount = countSessionSets(s);
      const style = getCategoryStyle(s.status === 'rest' ? 'Recovery' : s.category);
      const exNames =
        s.status === 'rest'
          ? 'Rest & recovery'
          : (s.exercises || []).map((e) => e.name).slice(0, 4).join(' · ') +
            ((s.exercises || []).length > 4 ? ` +${s.exercises.length - 4}` : '');

      return `
        <tr class="hover:bg-elevated/45 transition-colors">
          <td class="py-3.5 pl-5 pr-3 font-mono tabular-nums text-xs text-slateink whitespace-nowrap">${escapeHtml(s.date)}</td>
          <td class="py-3.5 px-3">
            <button type="button" data-action="view-session" data-id="${s.id}" class="text-left font-semibold text-ink hover:text-pine dark:hover:text-[#6EC9A4] transition-colors">
              ${escapeHtml(s.title)}
            </button>
            <div class="text-xs text-slateink truncate max-w-md mt-0.5">${escapeHtml(exNames || s.notes || '—')}</div>
          </td>
          <td class="py-3.5 px-3">
            <span class="inline-flex text-[11px] font-semibold px-2 py-0.5 rounded border ${style.badge}">
              ${escapeHtml(s.status === 'rest' ? 'Rest' : s.category)}
            </span>
          </td>
          <td class="py-3.5 px-3 text-right font-mono tabular-nums text-xs font-semibold text-ink whitespace-nowrap">
            ${s.status === 'rest' ? '—' : `${setCount.done} sets`}
            <div class="text-[11px] font-normal text-slateink">${s.durationMin ? `${s.durationMin} min` : '—'}</div>
          </td>
          <td class="py-3.5 pl-2 pr-5 text-right whitespace-nowrap">
            <div class="inline-flex items-center gap-2">
              <button type="button" data-action="view-session" data-id="${s.id}" class="text-xs font-semibold text-pine dark:text-[#6EC9A4] hover:underline">View</button>
              <button type="button" data-action="edit-session" data-id="${s.id}" class="text-xs font-semibold text-slateink hover:text-ink">Edit</button>
              <button type="button" data-action="delete-session" data-id="${s.id}" aria-label="Delete session" class="text-xs font-semibold text-slateink hover:text-red-500">✕</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');

  return `
    <!-- Header & Month Selector -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 view-enter">
      <div class="flex items-center gap-2 flex-wrap">
        <div class="inline-flex items-center rounded-lg bg-surface border border-borderline p-0.5">
          <button type="button" data-action="shift-history-month" data-delta="-1" aria-label="Previous month" class="h-9 w-9 rounded-md hover:bg-elevated text-ink flex items-center justify-center transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" /></svg>
          </button>
          <h2 class="font-display text-lg sm:text-xl font-semibold text-ink min-w-[175px] text-center px-2">
            ${showAll ? 'All-Time History' : formatMonthHeading(monthKey)}
          </h2>
          <button type="button" data-action="shift-history-month" data-delta="1" aria-label="Next month" class="h-9 w-9 rounded-md hover:bg-elevated text-ink flex items-center justify-center transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>

        ${monthKey !== todayMonth || showAll ? `<button type="button" data-action="reset-history-month" class="btn-secondary btn-compact">This Month</button>` : ''}
        <button type="button" data-action="toggle-history-scope" class="btn-secondary btn-compact ${showAll ? 'border-pine text-pine dark:text-[#6EC9A4]' : ''}">
          ${showAll ? 'All Time' : 'Show All'}
        </button>
      </div>

      <div class="flex items-center gap-2">
        <button type="button" data-action="export-csv" class="btn-secondary btn-compact">Export CSV</button>
        <button type="button" data-action="export-json" class="btn-secondary btn-compact">Backup JSON</button>
      </div>
    </div>

    <!-- Single Flat Summary Strip (hairline divided, no 4 nested boxes) -->
    <section class="ledger-card grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-borderline overflow-hidden">
      <div class="p-4">
        <div class="text-xs text-slateink">Workouts</div>
        <div class="font-mono tabular-nums text-xl font-bold text-ink mt-0.5">${activeSessions.length}</div>
      </div>
      <div class="p-4">
        <div class="text-xs text-slateink">Working sets</div>
        <div class="font-mono tabular-nums text-xl font-bold text-ink mt-0.5">${totalSets}</div>
      </div>
      <div class="p-4">
        <div class="text-xs text-slateink">Training time</div>
        <div class="font-mono tabular-nums text-xl font-bold text-ink mt-0.5">${totalMinutes} <span class="text-xs font-normal text-slateink">min</span></div>
      </div>
      <div class="p-4">
        <div class="text-xs text-slateink">Weighted load</div>
        <div class="font-mono tabular-nums text-xl font-bold text-ink mt-0.5">${totalWeightLoad > 0 ? `${totalWeightLoad.toLocaleString()} ${unit}` : 'Bodyweight'}</div>
      </div>
    </section>

    <!-- Visuals Row -->
    <section class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div class="ledger-card p-5 lg:col-span-7 flex flex-col justify-between">
        <div class="flex flex-wrap items-baseline justify-between gap-2 mb-3">
          <div>
            <h3 class="text-sm font-semibold text-ink">Daily Rhythm (${formatMonthHeading(monthKey)})</h3>
            <p id="historySparkReadout" class="text-xs text-slateink mt-0.5">Tap or hover a day bar to inspect sets</p>
          </div>
          <span class="font-mono text-xs text-slateink">${peakDay ? `Peak: Day ${peakDay.day} (${peakDay.sets} sets)` : 'No sessions yet'}</span>
        </div>
        <div id="historySparkContainer" class="w-full h-28 flex items-end">
          ${renderDailySparkBarsSvg(sparkDays)}
        </div>
      </div>

      <div class="ledger-card p-5 lg:col-span-5 space-y-3">
        <h3 class="text-sm font-semibold text-ink">Focus Split</h3>
        <div class="w-full h-2 rounded-full overflow-hidden flex gap-[2px] bg-elevated">${stackedBarHtml}</div>
        <div class="space-y-0.5 max-h-36 overflow-y-auto no-scrollbar">
          ${catBreakdownHtml || `<p class="text-xs text-slateink py-4 text-center">No sessions logged in this period.</p>`}
        </div>
      </div>
    </section>

    <!-- Ledger Table -->
    <section class="ledger-card overflow-hidden">
      <div class="p-4 sm:p-5 border-b border-borderline space-y-3">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div class="relative flex-1 max-w-md">
            <svg class="w-4 h-4 text-slateink absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input id="historySearchInput" type="text" value="${escapeHtml(state.historySearch || '')}" aria-label="Search workout history" placeholder="Search exercise, routine, or notes..." class="w-full min-h-[40px] pl-10 pr-4 text-base sm:text-sm bg-elevated border border-borderline rounded-lg text-ink placeholder:text-slateink/70" />
          </div>

          <div class="flex items-center justify-between sm:justify-end gap-3 text-xs text-slateink">
            <span class="font-mono">${filtered.length} entr${filtered.length === 1 ? 'y' : 'ies'}</span>
            <select id="historySortSelect" aria-label="Sort sessions" class="min-h-[38px] bg-elevated border border-borderline rounded-lg px-3 text-xs font-semibold text-ink">
              <option value="date-desc" ${state.historySort === 'date-desc' ? 'selected' : ''}>Newest First</option>
              <option value="date-asc" ${state.historySort === 'date-asc' ? 'selected' : ''}>Oldest First</option>
              <option value="sets-desc" ${state.historySort === 'sets-desc' ? 'selected' : ''}>Most Sets</option>
              <option value="duration-desc" ${state.historySort === 'duration-desc' ? 'selected' : ''}>Longest Duration</option>
            </select>
          </div>
        </div>

        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          ${filterPillsHtml}
        </div>
      </div>

      ${
        filtered.length === 0
          ? `<div class="py-14 px-4 text-center">
              <p class="font-display text-lg font-semibold text-ink">No workouts logged here</p>
              <p class="text-xs text-slateink mt-1">Start a session from Today or switch months above.</p>
            </div>`
          : `
            <div class="sm:hidden divide-y divide-borderline">${mobileCardsHtml}</div>
            <div class="hidden sm:block overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-borderline bg-elevated/40 text-[11px] font-semibold text-slateink">
                    <th class="py-3 pl-5 pr-3 w-32">Date</th>
                    <th class="py-3 px-3">Session</th>
                    <th class="py-3 px-3 w-28">Category</th>
                    <th class="py-3 px-3 text-right w-32">Volume</th>
                    <th class="py-3 pl-2 pr-5 text-right w-32">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-borderline text-sm">${desktopRowsHtml}</tbody>
              </table>
            </div>
          `
      }
    </section>
  `;
}

export function buildSessionInspectorModalHtml(session, weightUnit = 'kg') {
  const style = getCategoryStyle(session.status === 'rest' ? 'Recovery' : session.category);
  const setCounts = countSessionSets(session);

  const exercisesHtml = (session.exercises || [])
    .map((ex) => {
      const setsBadges = (ex.sets || [])
        .map((st, idx) => {
          const compact = formatSetCompact(st, ex.trackingType || 'reps', weightUnit);
          return `
            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-mono ${
              st.done === false
                ? 'bg-elevated/40 border-borderline text-slateink line-through'
                : 'bg-pine-soft border-pine/25 text-ink'
            }">
              <span class="text-[10px] text-slateink">#${idx + 1}</span>
              <strong>${escapeHtml(compact)}</strong>${ex.perSide ? '<span class="text-[10px] text-slateink">/s</span>' : ''}
              ${st.tag ? `<span class="text-[10px] text-pine dark:text-[#6EC9A4]">· ${escapeHtml(st.tag)}</span>` : ''}
            </span>
          `;
        })
        .join('');

      return `
        <div class="py-3.5 space-y-2">
          <div class="flex items-baseline justify-between gap-2">
            <h4 class="font-semibold text-sm text-ink">${escapeHtml(ex.name)}</h4>
            <span class="text-xs text-slateink">${escapeHtml(ex.muscleGroup || '')}</span>
          </div>
          <div class="flex flex-wrap gap-1.5">${setsBadges || '<span class="text-xs text-slateink">No sets recorded</span>'}</div>
          ${ex.notes ? `<p class="text-xs text-slateink">${escapeHtml(ex.notes)}</p>` : ''}
        </div>
      `;
    })
    .join('');

  return `
    <div class="px-5 py-4 border-b border-borderline flex items-start justify-between gap-3 shrink-0">
      <div>
        <div class="flex items-center gap-2">
          <span class="font-mono text-xs text-slateink">${formatNiceDate(session.date, true)}</span>
          <span class="text-[11px] font-semibold px-2 py-0.5 rounded border ${style.badge}">
            ${escapeHtml(session.status === 'rest' ? 'Rest Day' : session.category)}
          </span>
        </div>
        <h3 class="font-display text-xl font-semibold text-ink mt-1">${escapeHtml(session.title)}</h3>
      </div>
      <button type="button" data-action="close-modal" aria-label="Close dialog" class="h-9 w-9 rounded-lg text-slateink hover:text-ink hover:bg-elevated flex items-center justify-center">✕</button>
    </div>

    <div class="p-5 overflow-y-auto space-y-4 flex-1">
      <div class="grid grid-cols-3 divide-x divide-borderline border border-borderline rounded-lg text-center">
        <div class="py-2.5">
          <div class="text-[11px] text-slateink">Duration</div>
          <div class="font-mono text-sm font-bold text-ink mt-0.5">${session.durationMin || 0} min</div>
        </div>
        <div class="py-2.5">
          <div class="text-[11px] text-slateink">Sets</div>
          <div class="font-mono text-sm font-bold text-ink mt-0.5">${setCounts.done}/${setCounts.total}</div>
        </div>
        <div class="py-2.5">
          <div class="text-[11px] text-slateink">Energy</div>
          <div class="font-mono text-sm font-bold text-ink mt-0.5">${session.energyRating ? `${session.energyRating}/5` : '—'}</div>
        </div>
      </div>

      ${session.status === 'rest' ? `<p class="text-sm text-slateink">Logged as an intentional rest & recovery day.</p>` : `<div class="divide-y divide-borderline border-y border-borderline">${exercisesHtml}</div>`}

      ${
        session.notes
          ? `<div class="pl-3 border-l-2 border-gold text-xs text-ink">
              <div class="font-semibold text-slateink mb-0.5">Notes</div>
              <p class="whitespace-pre-wrap">${escapeHtml(session.notes)}</p>
            </div>`
          : ''
      }
    </div>

    <div class="px-5 py-3.5 border-t border-borderline flex flex-wrap items-center justify-between gap-2 shrink-0">
      <button type="button" data-action="delete-session" data-id="${session.id}" class="btn-secondary btn-compact text-red-600 dark:text-red-400">Delete</button>
      <div class="flex items-center gap-2">
        <button type="button" data-action="repeat-session-today" data-id="${session.id}" class="btn-secondary btn-compact">Repeat Today</button>
        <button type="button" data-action="edit-session" data-id="${session.id}" class="btn-primary btn-compact">Edit Session</button>
      </div>
    </div>
  `;
}
