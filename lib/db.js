import { neon } from '@neondatabase/serverless';
import {
  DEFAULT_BENCHMARKS,
  DEFAULT_PROGRESSION_RULES,
  STARTER_TEMPLATES
} from './seed.js';

let cachedUrl = null;
let cachedSql = null;
let schemaReadyUrl = null;
let schemaPromise = null;
let testSqlOverride = null;

const DB_ENV_CANDIDATES = [
  'DATABASE_URL',
  'POSTGRES_URL',
  'DATABASE_URL_UNPOOLED',
  'POSTGRES_URL_NON_POOLING',
  'NEON_DATABASE_URL'
];

export function setSqlForTest(fn) {
  testSqlOverride = fn;
  schemaReadyUrl = null;
  schemaPromise = null;
}

export function normalizeDatabaseUrl(raw) {
  if (typeof raw !== 'string') return '';
  let value = raw.trim();
  if (!value) return '';

  // Handle accidental copy-paste like: DATABASE_URL="postgresql://..."
  value = value.replace(/^[A-Z0-9_]+\s*=\s*/, '').trim();

  // Handle accidental copy-paste from Neon Console like: psql 'postgresql://...'
  if (/^psql\s+/i.test(value)) {
    value = value.replace(/^psql\s+/i, '').trim();
  }

  // Strip surrounding single or double quotes (which Vercel UI keeps literally)
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }

  return value;
}

export function resolveDatabaseEnv() {
  for (const name of DB_ENV_CANDIDATES) {
    const raw = process.env[name];
    if (raw && raw.trim()) {
      return { name, url: normalizeDatabaseUrl(raw) };
    }
  }
  return { name: null, url: '' };
}

export function validateDatabaseUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
      return false;
    }
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function isDatabaseConfigured() {
  if (testSqlOverride) return true;
  const { url } = resolveDatabaseEnv();
  return Boolean(url);
}

export function getSql() {
  if (testSqlOverride) {
    return testSqlOverride;
  }

  const { url: databaseUrl } = resolveDatabaseEnv();
  if (!databaseUrl) {
    const err = new Error('DATABASE_URL environment variable is not configured.');
    err.code = 'DB_NOT_CONFIGURED';
    throw err;
  }

  if (!validateDatabaseUrl(databaseUrl)) {
    const err = new Error(
      'DATABASE_URL format is invalid. Paste only the postgresql://... connection string.'
    );
    err.code = 'INVALID_DB_URL';
    throw err;
  }

  if (cachedSql && cachedUrl === databaseUrl) {
    return cachedSql;
  }

  cachedUrl = databaseUrl;
  cachedSql = neon(databaseUrl);
  schemaReadyUrl = null;
  schemaPromise = null;
  return cachedSql;
}

async function runIdempotentDdl(fn) {
  try {
    await fn();
  } catch (err) {
    const code = err?.code || err?.sourceError?.code;
    if (code === '23505' || code === '42P07') {
      return;
    }
    throw err;
  }
}

async function tablesAlreadyExist(sql) {
  try {
    const rows = await sql`
      SELECT
        to_regclass('public.workout_templates') IS NOT NULL AS has_templates,
        to_regclass('public.workout_sessions') IS NOT NULL AS has_sessions,
        to_regclass('public.weekly_checkins') IS NOT NULL AS has_checkins,
        to_regclass('public.workout_settings') IS NOT NULL AS has_settings
    `;
    const r = rows[0];
    return Boolean(r?.has_templates && r?.has_sessions && r?.has_checkins && r?.has_settings);
  } catch {
    return false;
  }
}

async function seedStarterPlanIfNeeded(sql) {
  const settingsRows = await sql`
    SELECT seeded
    FROM workout_settings
    WHERE id = 1
  `;

  if (settingsRows[0]?.seeded) {
    return;
  }

  // Only auto-seed if no templates exist yet
  const existingTemplates = await sql`
    SELECT id FROM workout_templates LIMIT 1
  `;

  if (existingTemplates.length > 0) {
    await sql`
      UPDATE workout_settings
      SET seeded = TRUE, updated_at = NOW()
      WHERE id = 1
    `;
    return;
  }

  const insertedByKey = {};
  for (const tpl of STARTER_TEMPLATES) {
    const rows = await sql`
      INSERT INTO workout_templates (
        name,
        short_code,
        category,
        description,
        target_duration_min,
        warmup,
        exercises,
        cooldown,
        archived,
        sort_order
      )
      VALUES (
        ${tpl.name},
        ${tpl.shortCode},
        ${tpl.category},
        ${tpl.description},
        ${tpl.targetDurationMin},
        ${JSON.stringify(tpl.warmup)}::jsonb,
        ${JSON.stringify(tpl.exercises)}::jsonb,
        ${JSON.stringify(tpl.cooldown)}::jsonb,
        FALSE,
        ${tpl.sortOrder}
      )
      RETURNING id
    `;
    if (rows[0]?.id) {
      insertedByKey[tpl.key] = rows[0].id;
    }
  }

  // Sat=6, Sun=0, Mon=1, Tue=2, Wed=3, Thu=4, Fri=5
  const weeklySchedule = {
    '6': { templateId: insertedByKey.dayA || null, label: 'Day A — Chest Push' },
    '0': { templateId: insertedByKey.dayB || null, label: 'Day B — Arms & Pull' },
    '1': { templateId: insertedByKey.dayC || null, label: 'Day C — Core & Abs' },
    '2': { templateId: insertedByKey.dayA || null, label: 'Day A — Chest Push' },
    '3': { templateId: insertedByKey.dayB || null, label: 'Day B — Arms & Pull' },
    '4': { templateId: insertedByKey.dayC || null, label: 'Day C — Core & Abs' },
    '5': { templateId: insertedByKey.dayD || null, label: 'Active Movement & Mobility' }
  };

  await sql`
    INSERT INTO workout_settings (
      id,
      weight_unit,
      week_start_day,
      weekly_goal_days,
      default_rest_sec,
      timer_sound,
      timer_vibrate,
      keep_screen_awake,
      active_plan_name,
      weekly_schedule,
      benchmarks,
      progression_rules,
      seeded,
      updated_at
    )
    VALUES (
      1,
      'kg',
      6,
      7,
      90,
      TRUE,
      TRUE,
      TRUE,
      'Floor-Only Room Workout Plan',
      ${JSON.stringify(weeklySchedule)}::jsonb,
      ${JSON.stringify(DEFAULT_BENCHMARKS)}::jsonb,
      ${JSON.stringify(DEFAULT_PROGRESSION_RULES)}::jsonb,
      TRUE,
      NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      weekly_schedule = EXCLUDED.weekly_schedule,
      benchmarks = EXCLUDED.benchmarks,
      progression_rules = EXCLUDED.progression_rules,
      seeded = TRUE,
      updated_at = NOW()
  `;
}

export async function ensureSchema(sql = getSql()) {
  const activeKey = testSqlOverride ? '__test__' : resolveDatabaseEnv().url;
  if (schemaReadyUrl === activeKey) {
    return;
  }

  if (!schemaPromise) {
    schemaPromise = (async () => {
      if (!(await tablesAlreadyExist(sql))) {
        await runIdempotentDdl(() => sql`
          CREATE TABLE IF NOT EXISTS workout_templates (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name TEXT NOT NULL,
            short_code TEXT NOT NULL DEFAULT '',
            category TEXT NOT NULL DEFAULT 'Bodyweight',
            description TEXT NOT NULL DEFAULT '',
            target_duration_min INTEGER NOT NULL DEFAULT 60,
            warmup JSONB NOT NULL DEFAULT '[]'::jsonb,
            exercises JSONB NOT NULL DEFAULT '[]'::jsonb,
            cooldown JSONB NOT NULL DEFAULT '[]'::jsonb,
            archived BOOLEAN NOT NULL DEFAULT FALSE,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);

        await runIdempotentDdl(() => sql`
          CREATE INDEX IF NOT EXISTS idx_workout_templates_order
            ON workout_templates (archived ASC, sort_order ASC, created_at ASC)
        `);

        await runIdempotentDdl(() => sql`
          CREATE TABLE IF NOT EXISTS workout_sessions (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            session_date DATE NOT NULL,
            title TEXT NOT NULL,
            template_id UUID REFERENCES workout_templates(id) ON DELETE SET NULL,
            status TEXT NOT NULL DEFAULT 'completed',
            category TEXT NOT NULL DEFAULT 'Bodyweight',
            duration_min INTEGER NOT NULL DEFAULT 0,
            energy_rating SMALLINT,
            warmup_done JSONB NOT NULL DEFAULT '[]'::jsonb,
            exercises JSONB NOT NULL DEFAULT '[]'::jsonb,
            cooldown_done JSONB NOT NULL DEFAULT '[]'::jsonb,
            notes TEXT NOT NULL DEFAULT '',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);

        await runIdempotentDdl(() => sql`
          CREATE INDEX IF NOT EXISTS idx_workout_sessions_date_created
            ON workout_sessions (session_date DESC, created_at DESC)
        `);

        await runIdempotentDdl(() => sql`
          CREATE TABLE IF NOT EXISTS weekly_checkins (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            week_start DATE NOT NULL,
            label TEXT NOT NULL,
            days_completed SMALLINT NOT NULL DEFAULT 0,
            days_target SMALLINT NOT NULL DEFAULT 7,
            body_weight NUMERIC(6, 2),
            metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
            notes TEXT NOT NULL DEFAULT '',
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);

        await runIdempotentDdl(() => sql`
          CREATE INDEX IF NOT EXISTS idx_weekly_checkins_week_start
            ON weekly_checkins (week_start DESC, created_at DESC)
        `);

        await runIdempotentDdl(() => sql`
          CREATE TABLE IF NOT EXISTS workout_settings (
            id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
            weight_unit TEXT NOT NULL DEFAULT 'kg',
            week_start_day SMALLINT NOT NULL DEFAULT 6,
            weekly_goal_days SMALLINT NOT NULL DEFAULT 7,
            default_rest_sec INTEGER NOT NULL DEFAULT 90,
            timer_sound BOOLEAN NOT NULL DEFAULT TRUE,
            timer_vibrate BOOLEAN NOT NULL DEFAULT TRUE,
            keep_screen_awake BOOLEAN NOT NULL DEFAULT TRUE,
            active_plan_name TEXT NOT NULL DEFAULT 'Floor-Only Room Workout Plan',
            weekly_schedule JSONB NOT NULL DEFAULT '{}'::jsonb,
            benchmarks JSONB NOT NULL DEFAULT '[]'::jsonb,
            progression_rules JSONB NOT NULL DEFAULT '[]'::jsonb,
            seeded BOOLEAN NOT NULL DEFAULT FALSE,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);

        await runIdempotentDdl(() => sql`
          INSERT INTO workout_settings (id)
          VALUES (1)
          ON CONFLICT (id) DO NOTHING
        `);
      }

      await seedStarterPlanIfNeeded(sql);
      schemaReadyUrl = activeKey;
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }

  await schemaPromise;
}

function parseJsonField(val, fallback) {
  if (val === undefined || val === null) return fallback;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  }
  return val;
}

export function serializeTemplate(row) {
  return {
    id: row.id,
    name: row.name,
    shortCode: row.short_code || '',
    category: row.category || 'Bodyweight',
    description: row.description || '',
    targetDurationMin: Number(row.target_duration_min || 60),
    warmup: parseJsonField(row.warmup, []),
    exercises: parseJsonField(row.exercises, []),
    cooldown: parseJsonField(row.cooldown, []),
    archived: Boolean(row.archived),
    sortOrder: Number(row.sort_order || 0),
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now()
  };
}

export function serializeSession(row) {
  return {
    id: row.id,
    date: row.date,
    title: row.title,
    templateId: row.template_id || null,
    status: row.status || 'completed',
    category: row.category || 'Bodyweight',
    durationMin: Number(row.duration_min || 0),
    energyRating: row.energy_rating !== null && row.energy_rating !== undefined ? Number(row.energy_rating) : null,
    warmupDone: parseJsonField(row.warmup_done, []),
    exercises: parseJsonField(row.exercises, []),
    cooldownDone: parseJsonField(row.cooldown_done, []),
    notes: row.notes || '',
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now()
  };
}

export function serializeCheckin(row) {
  return {
    id: row.id,
    weekStart: row.week_start,
    label: row.label,
    daysCompleted: Number(row.days_completed ?? 0),
    daysTarget: Number(row.days_target ?? 7),
    bodyWeight: row.body_weight !== null && row.body_weight !== undefined ? Number(row.body_weight) : null,
    metrics: parseJsonField(row.metrics, {}),
    notes: row.notes || '',
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now()
  };
}

export function serializeSettings(row) {
  const weeklySchedule = parseJsonField(row?.weekly_schedule, {});
  const benchmarks = parseJsonField(row?.benchmarks, DEFAULT_BENCHMARKS);
  const progressionRules = parseJsonField(row?.progression_rules, DEFAULT_PROGRESSION_RULES);

  return {
    weightUnit: row?.weight_unit === 'lb' ? 'lb' : 'kg',
    weekStartDay: Number.isInteger(Number(row?.week_start_day)) ? Number(row.week_start_day) : 6,
    weeklyGoalDays: Number.isInteger(Number(row?.weekly_goal_days)) ? Number(row.weekly_goal_days) : 7,
    defaultRestSec: Number.isInteger(Number(row?.default_rest_sec)) ? Number(row.default_rest_sec) : 90,
    timerSound: row?.timer_sound !== undefined ? Boolean(row.timer_sound) : true,
    timerVibrate: row?.timer_vibrate !== undefined ? Boolean(row.timer_vibrate) : true,
    keepScreenAwake: row?.keep_screen_awake !== undefined ? Boolean(row.keep_screen_awake) : true,
    activePlanName: row?.active_plan_name || 'Floor-Only Room Workout Plan',
    weeklySchedule: weeklySchedule && typeof weeklySchedule === 'object' && !Array.isArray(weeklySchedule)
      ? weeklySchedule
      : {},
    benchmarks: Array.isArray(benchmarks) ? benchmarks : DEFAULT_BENCHMARKS,
    progressionRules: Array.isArray(progressionRules) ? progressionRules : DEFAULT_PROGRESSION_RULES
  };
}
