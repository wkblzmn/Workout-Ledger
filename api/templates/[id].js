import { requireAuth } from '../../lib/auth.js';
import { ensureSchema, getSql, serializeTemplate } from '../../lib/db.js';
import { handleApiError, readJsonBody, sendJson, sendMethodNotAllowed } from '../../lib/http.js';
import { isValidUuid, validateTemplatePayload } from '../../lib/validation.js';

function extractTemplateId(req) {
  if (req.query?.id) {
    return Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  }
  if (req.url) {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const match = /^\/api\/templates\/([^/]+)\/?$/.exec(pathname);
    if (match) {
      return decodeURIComponent(match[1]);
    }
  }
  return '';
}

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return;

  const id = extractTemplateId(req);
  if (!isValidUuid(id)) {
    return sendJson(res, 400, { error: 'Invalid routine template ID.' });
  }

  try {
    const sql = getSql();
    await ensureSchema(sql);

    if (req.method === 'PATCH' || req.method === 'PUT') {
      const body = await readJsonBody(req);
      const result = validateTemplatePayload(body);
      if (!result.ok) {
        return sendJson(res, 400, { error: result.error });
      }

      const d = result.data;
      const rows = await sql`
        UPDATE workout_templates
        SET
          name = ${d.name},
          short_code = ${d.shortCode},
          category = ${d.category},
          description = ${d.description},
          target_duration_min = ${d.targetDurationMin},
          warmup = ${JSON.stringify(d.warmup)}::jsonb,
          exercises = ${JSON.stringify(d.exercises)}::jsonb,
          cooldown = ${JSON.stringify(d.cooldown)}::jsonb,
          archived = ${d.archived},
          sort_order = ${d.sortOrder},
          updated_at = NOW()
        WHERE id = ${id}::uuid
        RETURNING
          id, name, short_code, category, description, target_duration_min,
          warmup, exercises, cooldown, archived, sort_order, created_at, updated_at
      `;

      if (rows.length === 0) {
        return sendJson(res, 404, { error: 'Routine template not found.' });
      }

      return sendJson(res, 200, {
        template: serializeTemplate(rows[0])
      });
    }

    if (req.method === 'DELETE') {
      const rows = await sql`
        DELETE FROM workout_templates
        WHERE id = ${id}::uuid
        RETURNING id
      `;

      if (rows.length === 0) {
        return sendJson(res, 404, { error: 'Routine template not found.' });
      }

      return sendJson(res, 200, { deleted: true, id: rows[0].id });
    }

    return sendMethodNotAllowed(res, ['PATCH', 'PUT', 'DELETE']);
  } catch (err) {
    return handleApiError(res, err);
  }
}
