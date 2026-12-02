import { requireAuth } from '../lib/auth.js';
import {
  ensureSchema,
  getSql,
  serializeCheckin,
  serializeSession,
  serializeSettings,
  serializeTemplate
} from '../lib/db.js';
import { handleApiError, sendJson, sendMethodNotAllowed } from '../lib/http.js';

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return;
  if (req.method !== 'GET') {
    return sendMethodNotAllowed(res, ['GET']);
  }

  try {
    const sql = getSql();
    await ensureSchema(sql);

    const [templateRows, sessionRows, checkinRows, settingsRows] = await Promise.all([
      sql`
        SELECT
          id, name, short_code, category, description, target_duration_min,
          warmup, exercises, cooldown, archived, sort_order, created_at, updated_at
        FROM workout_templates
        ORDER BY archived ASC, sort_order ASC, created_at ASC
      `,
      sql`
        SELECT
          id,
          TO_CHAR(session_date, 'YYYY-MM-DD') AS date,
          title, template_id, status, category, duration_min, energy_rating,
          warmup_done, exercises, cooldown_done, notes, created_at, updated_at
        FROM workout_sessions
        ORDER BY session_date DESC, created_at DESC
      `,
      sql`
        SELECT
          id,
          TO_CHAR(week_start, 'YYYY-MM-DD') AS week_start,
          label, days_completed, days_target, body_weight, metrics, notes, created_at
        FROM weekly_checkins
        ORDER BY week_start DESC, created_at DESC
      `,
      sql`
        SELECT
          weight_unit, week_start_day, weekly_goal_days, default_rest_sec,
          timer_sound, timer_vibrate, keep_screen_awake, active_plan_name,
          weekly_schedule, benchmarks, progression_rules
        FROM workout_settings
        WHERE id = 1
      `
    ]);

    return sendJson(res, 200, {
      templates: templateRows.map(serializeTemplate),
      sessions: sessionRows.map(serializeSession),
      checkins: checkinRows.map(serializeCheckin),
      settings: serializeSettings(settingsRows[0])
    });
  } catch (err) {
    return handleApiError(res, err);
  }
}
