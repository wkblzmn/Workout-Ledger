import { requireAuth } from '../../lib/auth.js';
import { ensureSchema, getSql, serializeCheckin } from '../../lib/db.js';
import { handleApiError, readJsonBody, sendJson, sendMethodNotAllowed } from '../../lib/http.js';
import { isValidUuid, validateCheckinPayload } from '../../lib/validation.js';

function extractCheckinId(req) {
  if (req.query?.id) {
    return Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  }
  if (req.url) {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const match = /^\/api\/checkins\/([^/]+)\/?$/.exec(pathname);
    if (match) {
      return decodeURIComponent(match[1]);
    }
  }
  return '';
}

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return;

  const id = extractCheckinId(req);
  if (!isValidUuid(id)) {
    return sendJson(res, 400, { error: 'Invalid check-in ID.' });
  }

  try {
    const sql = getSql();
    await ensureSchema(sql);

    if (req.method === 'PATCH' || req.method === 'PUT') {
      const body = await readJsonBody(req);
      const result = validateCheckinPayload(body);
      if (!result.ok) {
        return sendJson(res, 400, { error: result.error });
      }

      const d = result.data;
      const rows = await sql`
        UPDATE weekly_checkins
        SET
          week_start = ${d.weekStart}::date,
          label = ${d.label},
          days_completed = ${d.daysCompleted},
          days_target = ${d.daysTarget},
          body_weight = ${d.bodyWeight},
          metrics = ${JSON.stringify(d.metrics)}::jsonb,
          notes = ${d.notes},
          updated_at = NOW()
        WHERE id = ${id}::uuid
        RETURNING
          id,
          TO_CHAR(week_start, 'YYYY-MM-DD') AS week_start,
          label, days_completed, days_target, body_weight, metrics, notes, created_at
      `;

      if (rows.length === 0) {
        return sendJson(res, 404, { error: 'Weekly check-in not found.' });
      }

      return sendJson(res, 200, {
        checkin: serializeCheckin(rows[0])
      });
    }

    if (req.method === 'DELETE') {
      const rows = await sql`
        DELETE FROM weekly_checkins
        WHERE id = ${id}::uuid
        RETURNING id
      `;

      if (rows.length === 0) {
        return sendJson(res, 404, { error: 'Weekly check-in not found.' });
      }

      return sendJson(res, 200, { deleted: true, id: rows[0].id });
    }

    return sendMethodNotAllowed(res, ['PATCH', 'PUT', 'DELETE']);
  } catch (err) {
    return handleApiError(res, err);
  }
}
