import { requireAuth } from '../lib/auth.js';
import { ensureSchema, getSql, serializeCheckin } from '../lib/db.js';
import { handleApiError, readJsonBody, sendJson, sendMethodNotAllowed } from '../lib/http.js';
import { validateCheckinPayload } from '../lib/validation.js';

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return;

  try {
    const sql = getSql();
    await ensureSchema(sql);

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT
          id,
          TO_CHAR(week_start, 'YYYY-MM-DD') AS week_start,
          label, days_completed, days_target, body_weight, metrics, notes, created_at
        FROM weekly_checkins
        ORDER BY week_start DESC, created_at DESC
      `;

      return sendJson(res, 200, {
        checkins: rows.map(serializeCheckin)
      });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = validateCheckinPayload(body);
      if (!result.ok) {
        return sendJson(res, 400, { error: result.error });
      }

      const d = result.data;
      const rows = await sql`
        INSERT INTO weekly_checkins (
          week_start, label, days_completed, days_target, body_weight, metrics, notes
        )
        VALUES (
          ${d.weekStart}::date,
          ${d.label},
          ${d.daysCompleted},
          ${d.daysTarget},
          ${d.bodyWeight},
          ${JSON.stringify(d.metrics)}::jsonb,
          ${d.notes}
        )
        RETURNING
          id,
          TO_CHAR(week_start, 'YYYY-MM-DD') AS week_start,
          label, days_completed, days_target, body_weight, metrics, notes, created_at
      `;

      return sendJson(res, 201, {
        checkin: serializeCheckin(rows[0])
      });
    }

    return sendMethodNotAllowed(res, ['GET', 'POST']);
  } catch (err) {
    return handleApiError(res, err);
  }
}
