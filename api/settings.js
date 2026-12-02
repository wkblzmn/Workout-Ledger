import { requireAuth } from '../lib/auth.js';
import { ensureSchema, getSql, serializeSettings } from '../lib/db.js';
import { handleApiError, readJsonBody, sendJson, sendMethodNotAllowed } from '../lib/http.js';
import { validateSettingsPayload } from '../lib/validation.js';

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return;

  try {
    const sql = getSql();
    await ensureSchema(sql);

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT
          weight_unit, week_start_day, weekly_goal_days, default_rest_sec,
          timer_sound, timer_vibrate, keep_screen_awake, active_plan_name,
          weekly_schedule, benchmarks, progression_rules
        FROM workout_settings
        WHERE id = 1
      `;
      return sendJson(res, 200, serializeSettings(rows[0]));
    }

    if (req.method === 'PATCH' || req.method === 'PUT') {
      const body = await readJsonBody(req);
      const result = validateSettingsPayload(body);
      if (!result.ok) {
        return sendJson(res, 400, { error: result.error });
      }

      const existingRows = await sql`
        SELECT
          weight_unit, week_start_day, weekly_goal_days, default_rest_sec,
          timer_sound, timer_vibrate, keep_screen_awake, active_plan_name,
          weekly_schedule, benchmarks, progression_rules
        FROM workout_settings
        WHERE id = 1
      `;
      const current = serializeSettings(existingRows[0]);
      const u = result.data;

      const next = {
        weightUnit: u.weightUnit ?? current.weightUnit,
        weekStartDay: u.weekStartDay ?? current.weekStartDay,
        weeklyGoalDays: u.weeklyGoalDays ?? current.weeklyGoalDays,
        defaultRestSec: u.defaultRestSec ?? current.defaultRestSec,
        timerSound: u.timerSound ?? current.timerSound,
        timerVibrate: u.timerVibrate ?? current.timerVibrate,
        keepScreenAwake: u.keepScreenAwake ?? current.keepScreenAwake,
        activePlanName: u.activePlanName ?? current.activePlanName,
        weeklySchedule: u.weeklySchedule ?? current.weeklySchedule,
        benchmarks: u.benchmarks ?? current.benchmarks,
        progressionRules: u.progressionRules ?? current.progressionRules
      };

      const rows = await sql`
        INSERT INTO workout_settings (
          id, weight_unit, week_start_day, weekly_goal_days, default_rest_sec,
          timer_sound, timer_vibrate, keep_screen_awake, active_plan_name,
          weekly_schedule, benchmarks, progression_rules, seeded, updated_at
        )
        VALUES (
          1,
          ${next.weightUnit},
          ${next.weekStartDay},
          ${next.weeklyGoalDays},
          ${next.defaultRestSec},
          ${next.timerSound},
          ${next.timerVibrate},
          ${next.keepScreenAwake},
          ${next.activePlanName},
          ${JSON.stringify(next.weeklySchedule)}::jsonb,
          ${JSON.stringify(next.benchmarks)}::jsonb,
          ${JSON.stringify(next.progressionRules)}::jsonb,
          TRUE,
          NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          weight_unit = EXCLUDED.weight_unit,
          week_start_day = EXCLUDED.week_start_day,
          weekly_goal_days = EXCLUDED.weekly_goal_days,
          default_rest_sec = EXCLUDED.default_rest_sec,
          timer_sound = EXCLUDED.timer_sound,
          timer_vibrate = EXCLUDED.timer_vibrate,
          keep_screen_awake = EXCLUDED.keep_screen_awake,
          active_plan_name = EXCLUDED.active_plan_name,
          weekly_schedule = EXCLUDED.weekly_schedule,
          benchmarks = EXCLUDED.benchmarks,
          progression_rules = EXCLUDED.progression_rules,
          updated_at = NOW()
        RETURNING
          weight_unit, week_start_day, weekly_goal_days, default_rest_sec,
          timer_sound, timer_vibrate, keep_screen_awake, active_plan_name,
          weekly_schedule, benchmarks, progression_rules
      `;

      return sendJson(res, 200, serializeSettings(rows[0]));
    }

    return sendMethodNotAllowed(res, ['GET', 'PATCH', 'PUT']);
  } catch (err) {
    return handleApiError(res, err);
  }
}
