import { requireAuth } from '../../lib/auth.js';
import { ensureSchema, getSql, serializeSession } from '../../lib/db.js';
import { handleApiError, readJsonBody, sendJson, sendMethodNotAllowed } from '../../lib/http.js';
import { isValidUuid, validateSessionPayload } from '../../lib/validation.js';

function extractSessionId(req) {
  if (req.query?.id) {
    return Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  }
  if (req.url) {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const match = /^\/api\/sessions\/([^/]+)\/?$/.exec(pathname);
    if (match) {
      return decodeURIComponent(match[1]);
    }
  }
  return '';
}

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return;

  const id = extractSessionId(req);
  if (!isValidUuid(id)) {
    return sendJson(res, 400, { error: 'Invalid session ID.' });
  }

  try {
    const sql = getSql();
    await ensureSchema(sql);

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT
          id,
          TO_CHAR(session_date, 'YYYY-MM-DD') AS date,
          title, template_id, status, category, duration_min, energy_rating,
          warmup_done, exercises, cooldown_done, notes, created_at, updated_at
        FROM workout_sessions
        WHERE id = ${id}::uuid
      `;
      if (rows.length === 0) {
        return sendJson(res, 404, { error: 'Workout session not found.' });
      }
      return sendJson(res, 200, { session: serializeSession(rows[0]) });
    }

    if (req.method === 'PATCH' || req.method === 'PUT') {
      const body = await readJsonBody(req);
      const result = validateSessionPayload(body);
      if (!result.ok) {
        return sendJson(res, 400, { error: result.error });
      }

      const d = result.data;
      const rows = await sql`
        UPDATE workout_sessions
        SET
          session_date = ${d.date}::date,
          title = ${d.title},
          template_id = ${d.templateId}::uuid,
          status = ${d.status},
          category = ${d.category},
          duration_min = ${d.durationMin},
          energy_rating = ${d.energyRating},
          warmup_done = ${JSON.stringify(d.warmupDone)}::jsonb,
          exercises = ${JSON.stringify(d.exercises)}::jsonb,
          cooldown_done = ${JSON.stringify(d.cooldownDone)}::jsonb,
          notes = ${d.notes},
          updated_at = NOW()
        WHERE id = ${id}::uuid
        RETURNING
          id,
          TO_CHAR(session_date, 'YYYY-MM-DD') AS date,
          title, template_id, status, category, duration_min, energy_rating,
          warmup_done, exercises, cooldown_done, notes, created_at, updated_at
      `;

      if (rows.length === 0) {
        return sendJson(res, 404, { error: 'Workout session not found.' });
      }

      return sendJson(res, 200, {
        session: serializeSession(rows[0])
      });
    }

    if (req.method === 'DELETE') {
      const rows = await sql`
        DELETE FROM workout_sessions
        WHERE id = ${id}::uuid
        RETURNING id
      `;

      if (rows.length === 0) {
        return sendJson(res, 404, { error: 'Workout session not found.' });
      }

      return sendJson(res, 200, { deleted: true, id: rows[0].id });
    }

    return sendMethodNotAllowed(res, ['GET', 'PATCH', 'PUT', 'DELETE']);
  } catch (err) {
    return handleApiError(res, err);
  }
}
