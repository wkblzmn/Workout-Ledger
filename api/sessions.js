import { requireAuth } from '../lib/auth.js';
import { ensureSchema, getSql, serializeSession } from '../lib/db.js';
import { handleApiError, readJsonBody, sendJson, sendMethodNotAllowed } from '../lib/http.js';
import { isValidMonthKey, validateSessionPayload } from '../lib/validation.js';

function getMonthQueryParam(req) {
  if (req.query && typeof req.query.month === 'string') {
    return req.query.month;
  }
  if (req.url) {
    const url = new URL(req.url, 'http://localhost');
    return url.searchParams.get('month');
  }
  return null;
}

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return;

  try {
    const sql = getSql();
    await ensureSchema(sql);

    if (req.method === 'GET') {
      const month = getMonthQueryParam(req);
      let rows;

      if (month) {
        if (!isValidMonthKey(month)) {
          return sendJson(res, 400, { error: 'Invalid month parameter. Expected YYYY-MM.' });
        }
        rows = await sql`
          SELECT
            id,
            TO_CHAR(session_date, 'YYYY-MM-DD') AS date,
            title, template_id, status, category, duration_min, energy_rating,
            warmup_done, exercises, cooldown_done, notes, created_at, updated_at
          FROM workout_sessions
          WHERE TO_CHAR(session_date, 'YYYY-MM') = ${month}
          ORDER BY session_date DESC, created_at DESC
        `;
      } else {
        rows = await sql`
          SELECT
            id,
            TO_CHAR(session_date, 'YYYY-MM-DD') AS date,
            title, template_id, status, category, duration_min, energy_rating,
            warmup_done, exercises, cooldown_done, notes, created_at, updated_at
          FROM workout_sessions
          ORDER BY session_date DESC, created_at DESC
        `;
      }

      return sendJson(res, 200, {
        sessions: rows.map(serializeSession)
      });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = validateSessionPayload(body);
      if (!result.ok) {
        return sendJson(res, 400, { error: result.error });
      }

      const d = result.data;
      const rows = await sql`
        INSERT INTO workout_sessions (
          session_date, title, template_id, status, category, duration_min,
          energy_rating, warmup_done, exercises, cooldown_done, notes
        )
        VALUES (
          ${d.date}::date,
          ${d.title},
          ${d.templateId}::uuid,
          ${d.status},
          ${d.category},
          ${d.durationMin},
          ${d.energyRating},
          ${JSON.stringify(d.warmupDone)}::jsonb,
          ${JSON.stringify(d.exercises)}::jsonb,
          ${JSON.stringify(d.cooldownDone)}::jsonb,
          ${d.notes}
        )
        RETURNING
          id,
          TO_CHAR(session_date, 'YYYY-MM-DD') AS date,
          title, template_id, status, category, duration_min, energy_rating,
          warmup_done, exercises, cooldown_done, notes, created_at, updated_at
      `;

      return sendJson(res, 201, {
        session: serializeSession(rows[0])
      });
    }

    return sendMethodNotAllowed(res, ['GET', 'POST']);
  } catch (err) {
    return handleApiError(res, err);
  }
}
