-- Workout Ledger schema for Neon PostgreSQL
-- Safe to run multiple times (idempotent).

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
);

CREATE INDEX IF NOT EXISTS idx_workout_templates_order
  ON workout_templates (archived ASC, sort_order ASC, created_at ASC);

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
);

CREATE INDEX IF NOT EXISTS idx_workout_sessions_date_created
  ON workout_sessions (session_date DESC, created_at DESC);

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
);

CREATE INDEX IF NOT EXISTS idx_weekly_checkins_week_start
  ON weekly_checkins (week_start DESC, created_at DESC);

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
);

INSERT INTO workout_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;
