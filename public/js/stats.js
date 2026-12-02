export const DAY_NAMES_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_NAMES_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function toLocalIsoDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysIso(iso, deltaDays) {
  const dt = parseIsoDate(iso);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalIsoDate(dt);
}

export function getMonthKey(iso) {
  return String(iso).slice(0, 7);
}

export function formatNiceDate(iso, withYear = false) {
  const dt = parseIsoDate(iso);
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {})
  });
}

export function formatMonthHeading(monthKey) {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, 1);
  return dt.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function shiftMonthKey(monthKey, delta) {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function getOrderedWeekdays(weekStartDay = 6) {
  const start = ((Number(weekStartDay) % 7) + 7) % 7;
  const arr = [];
  for (let i = 0; i < 7; i++) {
    arr.push((start + i) % 7);
  }
  return arr;
}

export function getWeekStartIso(referenceIso = toLocalIsoDate(), weekStartDay = 6) {
  const dt = parseIsoDate(referenceIso);
  const currentDow = dt.getDay();
  const startDow = ((Number(weekStartDay) % 7) + 7) % 7;
  const diff = (currentDow - startDow + 7) % 7;
  dt.setDate(dt.getDate() - diff);
  return toLocalIsoDate(dt);
}

export function getWeekDates(referenceIso = toLocalIsoDate(), weekStartDay = 6) {
  const start = getWeekStartIso(referenceIso, weekStartDay);
  const days = [];
  for (let i = 0; i < 7; i++) {
    const iso = addDaysIso(start, i);
    const dt = parseIsoDate(iso);
    days.push({
      iso,
      dow: dt.getDay(),
      shortName: DAY_NAMES_SHORT[dt.getDay()],
      fullName: DAY_NAMES_FULL[dt.getDay()],
      dayNum: dt.getDate()
    });
  }
  return days;
}

export function countSessionSets(session) {
  let done = 0;
  let total = 0;
  for (const ex of session.exercises || []) {
    for (const set of ex.sets || []) {
      total += 1;
      if (set.done !== false) done += 1;
    }
  }
  return { done, total };
}

export function computeSessionVolume(session) {
  let totalWeightLoad = 0;
  let totalReps = 0;
  let totalHoldSec = 0;
  for (const ex of session.exercises || []) {
    for (const set of ex.sets || []) {
      if (set.done === false) continue;
      const reps = Number(set.reps || 0);
      const weight = Number(set.weight || 0);
      const sec = Number(set.durationSec || 0);
      if (reps > 0) totalReps += reps;
      if (reps > 0 && weight > 0) totalWeightLoad += reps * weight;
      if (sec > 0) totalHoldSec += sec;
    }
  }
  return { totalWeightLoad: Math.round(totalWeightLoad), totalReps, totalHoldSec };
}

export function computeStreak(sessions, todayIso = toLocalIsoDate()) {
  const activeDates = new Set(
    sessions.filter((s) => s.status !== 'rest').map((s) => s.date)
  );
  if (activeDates.size === 0) return 0;

  let cursor = todayIso;
  if (!activeDates.has(cursor)) {
    const yesterday = addDaysIso(todayIso, -1);
    if (!activeDates.has(yesterday)) return 0;
    cursor = yesterday;
  }

  let streak = 0;
  while (activeDates.has(cursor)) {
    streak += 1;
    cursor = addDaysIso(cursor, -1);
  }
  return streak;
}

export function countActiveDaysInWeek(sessions, weekStartIso) {
  const weekEndIso = addDaysIso(weekStartIso, 6);
  const dates = new Set();
  for (const s of sessions) {
    if (s.status === 'rest') continue;
    if (s.date >= weekStartIso && s.date <= weekEndIso) {
      dates.add(s.date);
    }
  }
  return dates.size;
}

export function findLastExercisePerformance(sessions, exerciseName, excludeSessionId = null) {
  const target = String(exerciseName || '').trim().toLowerCase();
  if (!target) return null;

  for (const s of sessions) {
    if (s.id === excludeSessionId || s.status === 'rest') continue;
    for (const ex of s.exercises || []) {
      if (String(ex.name || '').trim().toLowerCase() === target) {
        const doneSets = (ex.sets || []).filter((st) => st.done !== false);
        if (doneSets.length > 0) {
          return {
            date: s.date,
            sessionTitle: s.title,
            trackingType: ex.trackingType || 'reps',
            perSide: Boolean(ex.perSide),
            sets: doneSets
          };
        }
      }
    }
  }
  return null;
}

export function formatSetCompact(set, trackingType = 'reps', weightUnit = 'kg') {
  if (trackingType === 'time') {
    const sec = Number(set.durationSec || 0);
    if (sec >= 120 && sec % 60 === 0) return `${sec / 60}m`;
    if (sec >= 90) {
      const m = Math.floor(sec / 60);
      const r = sec % 60;
      return r ? `${m}m${r}s` : `${m}m`;
    }
    return `${sec}s`;
  }
  if (trackingType === 'distance_time') {
    const d = set.distance ? `${set.distance}km` : '';
    const t = set.durationSec ? `${Math.round(set.durationSec / 60)}m` : '';
    return [d, t].filter(Boolean).join(' · ') || '—';
  }
  if (trackingType === 'weight_reps' || (set.weight !== null && set.weight !== undefined && Number(set.weight) > 0)) {
    const w = Number(set.weight || 0);
    const r = Number(set.reps || 0);
    return w > 0 ? `${w}${weightUnit}×${r}` : `${r}`;
  }
  return `${Number(set.reps || 0)}`;
}

export function formatPerformanceSummary(perf, weightUnit = 'kg') {
  if (!perf || !perf.sets?.length) return '';
  const list = perf.sets.map((st) => formatSetCompact(st, perf.trackingType, weightUnit)).join(', ');
  const suffix = perf.perSide ? ' /side' : perf.trackingType === 'reps' ? ' reps' : '';
  return `${list}${suffix}`;
}

export function collectExerciseHistory(sessions, exerciseName) {
  const target = String(exerciseName || '').trim().toLowerCase();
  const points = [];
  const chronological = [...sessions]
    .filter((s) => s.status !== 'rest')
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt);

  for (const s of chronological) {
    for (const ex of s.exercises || []) {
      if (String(ex.name || '').trim().toLowerCase() !== target) continue;
      const doneSets = (ex.sets || []).filter((st) => st.done !== false);
      if (!doneSets.length) continue;

      let maxReps = 0;
      let totalReps = 0;
      let maxWeight = 0;
      let bestE1rm = 0;
      let maxHoldSec = 0;
      let totalHoldSec = 0;
      let totalLoad = 0;

      for (const st of doneSets) {
        const reps = Number(st.reps || 0);
        const weight = Number(st.weight || 0);
        const sec = Number(st.durationSec || 0);
        if (reps > maxReps) maxReps = reps;
        totalReps += reps;
        if (weight > maxWeight) maxWeight = weight;
        if (weight > 0 && reps > 0) {
          const e1rm = Math.round(weight * (1 + reps / 30) * 10) / 10;
          if (e1rm > bestE1rm) bestE1rm = e1rm;
          totalLoad += weight * reps;
        }
        if (sec > maxHoldSec) maxHoldSec = sec;
        totalHoldSec += sec;
      }

      const trackingType = ex.trackingType || (maxWeight > 0 ? 'weight_reps' : maxHoldSec > 0 ? 'time' : 'reps');
      let primaryMetric = maxReps;
      let primaryUnit = 'reps';
      if (trackingType === 'weight_reps' && maxWeight > 0) {
        primaryMetric = maxWeight;
        primaryUnit = 'weight';
      } else if (trackingType === 'time') {
        primaryMetric = maxHoldSec;
        primaryUnit = 'sec';
      }

      points.push({
        sessionId: s.id,
        date: s.date,
        title: s.title,
        trackingType,
        perSide: Boolean(ex.perSide),
        sets: doneSets,
        maxReps,
        totalReps,
        maxWeight,
        bestE1rm,
        maxHoldSec,
        totalHoldSec,
        totalLoad: Math.round(totalLoad),
        primaryMetric,
        primaryUnit
      });
    }
  }

  return points;
}

export function getLoggedExerciseNames(sessions, templates = []) {
  const map = new Map();
  for (const s of sessions) {
    for (const ex of s.exercises || []) {
      const name = String(ex.name || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      map.set(key, { name, count: (map.get(key)?.count || 0) + 1 });
    }
  }
  for (const t of templates) {
    for (const ex of t.exercises || []) {
      const name = String(ex.name || '').trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { name, count: 0 });
      }
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export function sessionsToCsv(sessions, weightUnit = 'kg') {
  const headers = [
    'Date',
    'Session Title',
    'Category',
    'Status',
    'Duration (min)',
    'Energy (1-5)',
    'Exercise',
    'Section',
    'Set #',
    'Reps',
    `Weight (${weightUnit})`,
    'Duration (sec)',
    'Distance',
    'Tag',
    'Set Note',
    'Session Notes'
  ];

  const escapeCsv = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = [headers.map(escapeCsv).join(',')];

  for (const s of sessions) {
    const exercises = s.exercises || [];
    if (exercises.length === 0) {
      rows.push(
        [
          s.date, s.title, s.category, s.status, s.durationMin, s.energyRating ?? '',
          '', '', '', '', '', '', '', '', '', s.notes
        ].map(escapeCsv).join(',')
      );
      continue;
    }

    for (const ex of exercises) {
      const sets = ex.sets || [];
      sets.forEach((st, idx) => {
        rows.push(
          [
            s.date, s.title, s.category, s.status, s.durationMin, s.energyRating ?? '',
            ex.name, ex.section || 'main', idx + 1,
            st.reps ?? '', st.weight ?? '', st.durationSec ?? '', st.distance ?? '',
            st.tag || '', st.note || '', s.notes
          ].map(escapeCsv).join(',')
        );
      });
    }
  }

  return rows.join('\r\n');
}
