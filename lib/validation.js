import crypto from 'node:crypto';

export const ALLOWED_CATEGORIES = [
  'Bodyweight',
  'Gym',
  'Strength',
  'Core',
  'Cardio',
  'Recovery',
  'Mobility',
  'Hybrid',
  'Other'
];

export const ALLOWED_TRACKING_TYPES = ['reps', 'weight_reps', 'time', 'distance_time'];
export const ALLOWED_SECTIONS = ['main', 'finisher', 'accessory'];
export const ALLOWED_STATUSES = ['completed', 'partial', 'rest'];
export const ALLOWED_WEIGHT_UNITS = ['kg', 'lb'];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function isValidIsoDate(value) {
  if (typeof value !== 'string') return false;
  const match = ISO_DATE_REGEX.exec(value);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1970 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function isValidMonthKey(value) {
  return typeof value === 'string' && MONTH_KEY_REGEX.test(value);
}

function cleanString(value, maxLen, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function clampNumber(value, min, max, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  if (num < min) return min;
  if (num > max) return max;
  return Math.round(num * 100) / 100;
}

function sanitizeChecklist(items, includeDone = false) {
  if (!Array.isArray(items)) return [];
  const out = [];
  for (const raw of items.slice(0, 30)) {
    if (typeof raw === 'string') {
      const text = raw.trim().slice(0, 200);
      if (!text) continue;
      out.push(includeDone ? { id: crypto.randomUUID(), text, done: false } : { id: crypto.randomUUID(), text });
      continue;
    }
    if (!raw || typeof raw !== 'object') continue;
    const text = cleanString(raw.text, 200);
    if (!text) continue;
    const item = {
      id: cleanString(raw.id, 64) || crypto.randomUUID(),
      text
    };
    if (includeDone) {
      item.done = Boolean(raw.done);
    }
    out.push(item);
  }
  return out;
}

function sanitizeTemplateExercise(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = cleanString(raw.name, 140);
  if (!name) return null;

  const trackingType = ALLOWED_TRACKING_TYPES.includes(raw.trackingType)
    ? raw.trackingType
    : 'reps';
  const section = ALLOWED_SECTIONS.includes(raw.section) ? raw.section : 'main';

  return {
    id: cleanString(raw.id, 64) || crypto.randomUUID(),
    name,
    section,
    trackingType,
    perSide: Boolean(raw.perSide),
    targetSets: Math.round(clampNumber(raw.targetSets, 1, 20, 3)),
    targetReps: cleanString(raw.targetReps, 60, trackingType === 'time' ? '30 sec' : '8–12'),
    restSeconds: Math.round(clampNumber(raw.restSeconds, 0, 900, 90)),
    tempo: cleanString(raw.tempo, 40),
    muscleGroup: cleanString(raw.muscleGroup, 40, 'General'),
    formCues: cleanString(raw.formCues, 600)
  };
}

function sanitizeSessionSet(raw) {
  if (!raw || typeof raw !== 'object') {
    return {
      reps: null,
      weight: null,
      durationSec: null,
      distance: null,
      tag: '',
      note: '',
      done: false
    };
  }

  return {
    reps: clampNumber(raw.reps, 0, 9999, null),
    weight: clampNumber(raw.weight, 0, 2000, null),
    durationSec: clampNumber(raw.durationSec, 0, 86400, null),
    distance: clampNumber(raw.distance, 0, 500, null),
    tag: cleanString(raw.tag, 32),
    note: cleanString(raw.note, 200),
    done: Boolean(raw.done)
  };
}

function sanitizeSessionExercise(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = cleanString(raw.name, 140);
  if (!name) return null;

  const trackingType = ALLOWED_TRACKING_TYPES.includes(raw.trackingType)
    ? raw.trackingType
    : 'reps';
  const section = ALLOWED_SECTIONS.includes(raw.section) ? raw.section : 'main';

  const sets = Array.isArray(raw.sets)
    ? raw.sets.slice(0, 30).map(sanitizeSessionSet)
    : [];

  return {
    id: cleanString(raw.id, 64) || crypto.randomUUID(),
    name,
    section,
    trackingType,
    perSide: Boolean(raw.perSide),
    targetSets: Math.round(clampNumber(raw.targetSets, 1, 20, Math.max(1, sets.length || 3))),
    targetReps: cleanString(raw.targetReps, 60),
    restSeconds: Math.round(clampNumber(raw.restSeconds, 0, 900, 90)),
    tempo: cleanString(raw.tempo, 40),
    muscleGroup: cleanString(raw.muscleGroup, 40, 'General'),
    formCues: cleanString(raw.formCues, 600),
    notes: cleanString(raw.notes, 400),
    sets
  };
}

export function validateTemplatePayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid routine template payload.' };
  }

  const name = cleanString(body.name, 120);
  if (!name) {
    return { ok: false, error: 'Routine name is required.' };
  }

  const shortCode = cleanString(body.shortCode, 24);
  const rawCategory = cleanString(body.category, 40, 'Bodyweight');
  const category = rawCategory || 'Bodyweight';
  const description = cleanString(body.description, 400);
  const targetDurationMin = Math.round(clampNumber(body.targetDurationMin, 5, 360, 60));
  const warmup = sanitizeChecklist(body.warmup, false);
  const cooldown = sanitizeChecklist(body.cooldown, false);
  const exercises = Array.isArray(body.exercises)
    ? body.exercises.slice(0, 40).map(sanitizeTemplateExercise).filter(Boolean)
    : [];
  const archived = Boolean(body.archived);
  const sortOrder = Math.round(clampNumber(body.sortOrder, 0, 1000, 0));

  return {
    ok: true,
    data: {
      name,
      shortCode,
      category,
      description,
      targetDurationMin,
      warmup,
      exercises,
      cooldown,
      archived,
      sortOrder
    }
  };
}

export function validateSessionPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid workout session payload.' };
  }

  const date = typeof body.date === 'string' ? body.date.trim() : '';
  if (!isValidIsoDate(date)) {
    return { ok: false, error: 'Date must be a valid YYYY-MM-DD value.' };
  }

  const title = cleanString(body.title, 140);
  if (!title) {
    return { ok: false, error: 'Session title is required.' };
  }

  let templateId = null;
  if (body.templateId !== undefined && body.templateId !== null && body.templateId !== '') {
    if (!isValidUuid(body.templateId)) {
      return { ok: false, error: 'Invalid templateId.' };
    }
    templateId = body.templateId;
  }

  const status = ALLOWED_STATUSES.includes(body.status) ? body.status : 'completed';
  const category = cleanString(body.category, 40, 'Bodyweight');
  const durationMin = Math.round(clampNumber(body.durationMin, 0, 600, 0));

  let energyRating = null;
  if (body.energyRating !== undefined && body.energyRating !== null && body.energyRating !== '') {
    const rating = Math.round(Number(body.energyRating));
    if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
      return { ok: false, error: 'Energy rating must be between 1 and 5.' };
    }
    energyRating = rating;
  }

  const warmupDone = sanitizeChecklist(body.warmupDone, true);
  const cooldownDone = sanitizeChecklist(body.cooldownDone, true);
  const exercises = Array.isArray(body.exercises)
    ? body.exercises.slice(0, 50).map(sanitizeSessionExercise).filter(Boolean)
    : [];
  const notes = cleanString(body.notes, 1500);

  return {
    ok: true,
    data: {
      date,
      title,
      templateId,
      status,
      category,
      durationMin,
      energyRating,
      warmupDone,
      exercises,
      cooldownDone,
      notes
    }
  };
}

export function validateCheckinPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid weekly check-in payload.' };
  }

  const weekStart = typeof body.weekStart === 'string' ? body.weekStart.trim() : '';
  if (!isValidIsoDate(weekStart)) {
    return { ok: false, error: 'Week start date must be a valid YYYY-MM-DD value.' };
  }

  const label = cleanString(body.label, 80);
  if (!label) {
    return { ok: false, error: 'Week label is required (e.g., Week 1).' };
  }

  const daysCompleted = Math.round(clampNumber(body.daysCompleted, 0, 7, 0));
  const daysTarget = Math.round(clampNumber(body.daysTarget, 1, 7, 7));

  let bodyWeight = null;
  if (body.bodyWeight !== undefined && body.bodyWeight !== null && body.bodyWeight !== '') {
    const bw = Number(body.bodyWeight);
    if (!Number.isFinite(bw) || bw <= 0 || bw > 500) {
      return { ok: false, error: 'Body weight must be a positive number.' };
    }
    bodyWeight = Math.round(bw * 100) / 100;
  }

  const metrics = {};
  if (body.metrics && typeof body.metrics === 'object' && !Array.isArray(body.metrics)) {
    for (const [key, val] of Object.entries(body.metrics).slice(0, 30)) {
      const k = cleanString(key, 80);
      if (!k) continue;
      if (val === null || val === undefined || val === '') continue;
      if (typeof val === 'number' && Number.isFinite(val)) {
        metrics[k] = Math.round(val * 100) / 100;
      } else {
        const str = cleanString(String(val), 80);
        if (str) metrics[k] = str;
      }
    }
  }

  const notes = cleanString(body.notes, 1000);

  return {
    ok: true,
    data: {
      weekStart,
      label,
      daysCompleted,
      daysTarget,
      bodyWeight,
      metrics,
      notes
    }
  };
}

export function validateSettingsPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Invalid settings payload.' };
  }

  const updates = {};

  if (body.weightUnit !== undefined) {
    if (!ALLOWED_WEIGHT_UNITS.includes(body.weightUnit)) {
      return { ok: false, error: 'weightUnit must be kg or lb.' };
    }
    updates.weightUnit = body.weightUnit;
  }

  if (body.weekStartDay !== undefined) {
    const day = Number(body.weekStartDay);
    if (!Number.isInteger(day) || day < 0 || day > 6) {
      return { ok: false, error: 'weekStartDay must be an integer 0 (Sun) through 6 (Sat).' };
    }
    updates.weekStartDay = day;
  }

  if (body.weeklyGoalDays !== undefined) {
    const goal = Number(body.weeklyGoalDays);
    if (!Number.isInteger(goal) || goal < 1 || goal > 7) {
      return { ok: false, error: 'weeklyGoalDays must be between 1 and 7.' };
    }
    updates.weeklyGoalDays = goal;
  }

  if (body.defaultRestSec !== undefined) {
    const sec = Number(body.defaultRestSec);
    if (!Number.isInteger(sec) || sec < 15 || sec > 600) {
      return { ok: false, error: 'defaultRestSec must be between 15 and 600 seconds.' };
    }
    updates.defaultRestSec = sec;
  }

  if (body.timerSound !== undefined) updates.timerSound = Boolean(body.timerSound);
  if (body.timerVibrate !== undefined) updates.timerVibrate = Boolean(body.timerVibrate);
  if (body.keepScreenAwake !== undefined) updates.keepScreenAwake = Boolean(body.keepScreenAwake);

  if (body.activePlanName !== undefined) {
    const planName = cleanString(body.activePlanName, 120);
    if (!planName) {
      return { ok: false, error: 'activePlanName cannot be empty.' };
    }
    updates.activePlanName = planName;
  }

  if (body.weeklySchedule !== undefined) {
    if (!body.weeklySchedule || typeof body.weeklySchedule !== 'object' || Array.isArray(body.weeklySchedule)) {
      return { ok: false, error: 'weeklySchedule must be an object keyed by day 0..6.' };
    }
    const cleanSchedule = {};
    for (const [dayKey, entry] of Object.entries(body.weeklySchedule)) {
      if (!/^[0-6]$/.test(dayKey)) {
        return { ok: false, error: `Invalid weekday key: ${dayKey}. Expected 0..6.` };
      }
      if (!entry || entry === null) {
        cleanSchedule[dayKey] = { templateId: null, label: 'Rest Day' };
        continue;
      }
      if (typeof entry !== 'object') {
        return { ok: false, error: `Invalid schedule entry for weekday ${dayKey}.` };
      }
      const tplId = entry.templateId ? String(entry.templateId) : null;
      if (tplId && !isValidUuid(tplId)) {
        return { ok: false, error: `Invalid templateId for weekday ${dayKey}.` };
      }
      cleanSchedule[dayKey] = {
        templateId: tplId,
        label: cleanString(entry.label, 120, tplId ? 'Scheduled Workout' : 'Rest Day')
      };
    }
    updates.weeklySchedule = cleanSchedule;
  }

  if (body.benchmarks !== undefined) {
    if (!Array.isArray(body.benchmarks)) {
      return { ok: false, error: 'benchmarks must be an array.' };
    }
    const cleanBenchmarks = [];
    for (const raw of body.benchmarks.slice(0, 25)) {
      if (!raw || typeof raw !== 'object') continue;
      const name = cleanString(raw.name, 80);
      if (!name) continue;
      cleanBenchmarks.push({
        id: cleanString(raw.id, 64) || `bench_${crypto.randomUUID().slice(0, 8)}`,
        name,
        unit: cleanString(raw.unit, 20),
        placeholder: cleanString(raw.placeholder, 40)
      });
    }
    updates.benchmarks = cleanBenchmarks;
  }

  if (body.progressionRules !== undefined) {
    if (!Array.isArray(body.progressionRules)) {
      return { ok: false, error: 'progressionRules must be an array of strings.' };
    }
    updates.progressionRules = body.progressionRules
      .slice(0, 20)
      .map((r) => cleanString(String(r), 300))
      .filter(Boolean);
  }

  if (Object.keys(updates).length === 0) {
    return { ok: false, error: 'Provide at least one setting field to update.' };
  }

  return { ok: true, data: updates };
}
