import { requireAuth } from '../lib/auth.js';
import { ensureSchema, getSql, serializeTemplate } from '../lib/db.js';
import { handleApiError, readJsonBody, sendJson, sendMethodNotAllowed } from '../lib/http.js';
import { validateTemplatePayload } from '../lib/validation.js';

export default async function handler(req, res) {
  if (!requireAuth(req, res)) return;

  try {
    const sql = getSql();
    await ensureSchema(sql);

    if (req.method === 'GET') {
      const rows = await sql`
        SELECT
          id, name, short_code, category, description, target_duration_min,
          warmup, exercises, cooldown, archived, sort_order, created_at, updated_at
        FROM workout_templates
        ORDER BY archived ASC, sort_order ASC, created_at ASC
      `;

      return sendJson(res, 200, {
        templates: rows.map(serializeTemplate)
      });
    }

    if (req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = validateTemplatePayload(body);
      if (!result.ok) {
        return sendJson(res, 400, { error: result.error });
      }

      const d = result.data;
      const rows = await sql`
        INSERT INTO workout_templates (
          name, short_code, category, description, target_duration_min,
          warmup, exercises, cooldown, archived, sort_order
        )
        VALUES (
          ${d.name},
          ${d.shortCode},
          ${d.category},
          ${d.description},
          ${d.targetDurationMin},
          ${JSON.stringify(d.warmup)}::jsonb,
          ${JSON.stringify(d.exercises)}::jsonb,
          ${JSON.stringify(d.cooldown)}::jsonb,
          ${d.archived},
          ${d.sortOrder}
        )
        RETURNING
          id, name, short_code, category, description, target_duration_min,
          warmup, exercises, cooldown, archived, sort_order, created_at, updated_at
      `;

      return sendJson(res, 201, {
        template: serializeTemplate(rows[0])
      });
    }

    return sendMethodNotAllowed(res, ['GET', 'POST']);
  } catch (err) {
    return handleApiError(res, err);
  }
}
