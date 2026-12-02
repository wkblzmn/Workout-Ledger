import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createAppServer } from '../scripts/dev-server.mjs';
import { ensureSchema, normalizeDatabaseUrl, setSqlForTest, validateDatabaseUrl } from '../lib/db.js';
import { createSessionToken, verifySessionToken } from '../lib/auth.js';
import {
  isValidIsoDate,
  isValidUuid,
  validateCheckinPayload,
  validateSessionPayload,
  validateSettingsPayload,
  validateTemplatePayload
} from '../lib/validation.js';
import {
  collectExerciseHistory,
  computeStreak,
  countActiveDaysInWeek,
  findLastExercisePerformance,
  getWeekStartIso,
  sessionsToCsv
} from '../public/js/stats.js';
import { formatClock, parseTargetDurationRange } from '../public/js/timers.js';
import { isSetPersonalRecord, renderMiniProgressRing } from '../public/js/spells.js';

function createMockNeonSql() {
  const templates = new Map();
  const sessions = new Map();
  const checkins = new Map();
  let settings = {
    weight_unit: 'kg',
    week_start_day: 6,
    weekly_goal_days: 7,
    default_rest_sec: 90,
    timer_sound: true,
    timer_vibrate: true,
    keep_screen_awake: true,
    active_plan_name: 'Floor-Only Room Workout Plan',
    weekly_schedule: {},
    benchmarks: [],
    progression_rules: [],
    seeded: false
  };

  async function mockSql(strings, ...values) {
    const query = strings.join('?').replace(/\s+/g, ' ').trim();

    if (query.startsWith('SELECT 1')) {
      return [{ ok: 1 }];
    }
    if (query.includes('to_regclass')) {
      return [{ has_templates: false, has_sessions: false, has_checkins: false, has_settings: false }];
    }
    if (
      query.startsWith('CREATE TABLE') ||
      query.startsWith('CREATE INDEX') ||
      query === 'INSERT INTO workout_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING'
    ) {
      return [];
    }

    // Seed check
    if (query === 'SELECT seeded FROM workout_settings WHERE id = 1') {
      return [{ seeded: settings.seeded }];
    }
    if (query === 'SELECT id FROM workout_templates LIMIT 1') {
      const first = templates.values().next().value;
      return first ? [{ id: first.id }] : [];
    }
    if (query.startsWith('UPDATE workout_settings SET seeded = TRUE')) {
      settings.seeded = true;
      return [];
    }

    // Templates
    if (query.startsWith('SELECT id, name, short_code, category, description, target_duration_min')) {
      return [...templates.values()].sort(
        (a, b) => Number(a.archived) - Number(b.archived) || a.sort_order - b.sort_order
      );
    }
    if (query.startsWith('INSERT INTO workout_templates')) {
      const isSeedInsert = values.length === 9;
      const row = isSeedInsert
        ? {
            id: crypto.randomUUID(),
            name: values[0],
            short_code: values[1],
            category: values[2],
            description: values[3],
            target_duration_min: values[4],
            warmup: JSON.parse(values[5]),
            exercises: JSON.parse(values[6]),
            cooldown: JSON.parse(values[7]),
            archived: false,
            sort_order: values[8],
            created_at: new Date(),
            updated_at: new Date()
          }
        : {
            id: crypto.randomUUID(),
            name: values[0],
            short_code: values[1],
            category: values[2],
            description: values[3],
            target_duration_min: values[4],
            warmup: JSON.parse(values[5]),
            exercises: JSON.parse(values[6]),
            cooldown: JSON.parse(values[7]),
            archived: Boolean(values[8]),
            sort_order: values[9],
            created_at: new Date(),
            updated_at: new Date()
          };
      templates.set(row.id, row);
      return [row];
    }
    if (query.startsWith('UPDATE workout_templates')) {
      const [name, shortCode, category, description, targetDur, warmup, exercises, cooldown, archived, sortOrder, id] = values;
      const existing = templates.get(id);
      if (!existing) return [];
      const updated = {
        ...existing,
        name,
        short_code: shortCode,
        category,
        description,
        target_duration_min: targetDur,
        warmup: JSON.parse(warmup),
        exercises: JSON.parse(exercises),
        cooldown: JSON.parse(cooldown),
        archived: Boolean(archived),
        sort_order: sortOrder,
        updated_at: new Date()
      };
      templates.set(id, updated);
      return [updated];
    }
    if (query.startsWith('DELETE FROM workout_templates')) {
      const [id] = values;
      if (!templates.has(id)) return [];
      templates.delete(id);
      return [{ id }];
    }

    // Sessions
    if (query.startsWith('SELECT id, TO_CHAR(session_date')) {
      if (query.includes('WHERE id = ?::uuid')) {
        const row = sessions.get(values[0]);
        return row ? [row] : [];
      }
      let list = [...sessions.values()];
      if (query.includes("WHERE TO_CHAR(session_date, 'YYYY-MM') = ?")) {
        list = list.filter((s) => s.date.startsWith(values[0]));
      }
      list.sort((a, b) => b.date.localeCompare(a.date) || b.created_at.getTime() - a.created_at.getTime());
      return list;
    }
    if (query.startsWith('INSERT INTO workout_sessions')) {
      const [date, title, templateId, status, category, durationMin, energyRating, warmupDone, exercises, cooldownDone, notes] = values;
      const row = {
        id: crypto.randomUUID(),
        date,
        title,
        template_id: templateId,
        status,
        category,
        duration_min: durationMin,
        energy_rating: energyRating,
        warmup_done: JSON.parse(warmupDone),
        exercises: JSON.parse(exercises),
        cooldown_done: JSON.parse(cooldownDone),
        notes,
        created_at: new Date(),
        updated_at: new Date()
      };
      sessions.set(row.id, row);
      return [row];
    }
    if (query.startsWith('UPDATE workout_sessions')) {
      const [date, title, templateId, status, category, durationMin, energyRating, warmupDone, exercises, cooldownDone, notes, id] = values;
      const existing = sessions.get(id);
      if (!existing) return [];
      const updated = {
        ...existing,
        date,
        title,
        template_id: templateId,
        status,
        category,
        duration_min: durationMin,
        energy_rating: energyRating,
        warmup_done: JSON.parse(warmupDone),
        exercises: JSON.parse(exercises),
        cooldown_done: JSON.parse(cooldownDone),
        notes,
        updated_at: new Date()
      };
      sessions.set(id, updated);
      return [updated];
    }
    if (query.startsWith('DELETE FROM workout_sessions')) {
      const [id] = values;
      if (!sessions.has(id)) return [];
      sessions.delete(id);
      return [{ id }];
    }

    // Weekly check-ins
    if (query.startsWith('SELECT id, TO_CHAR(week_start')) {
      return [...checkins.values()].sort(
        (a, b) => b.week_start.localeCompare(a.week_start) || b.created_at.getTime() - a.created_at.getTime()
      );
    }
    if (query.startsWith('INSERT INTO weekly_checkins')) {
      const [weekStart, label, daysCompleted, daysTarget, bodyWeight, metrics, notes] = values;
      const row = {
        id: crypto.randomUUID(),
        week_start: weekStart,
        label,
        days_completed: daysCompleted,
        days_target: daysTarget,
        body_weight: bodyWeight,
        metrics: JSON.parse(metrics),
        notes,
        created_at: new Date()
      };
      checkins.set(row.id, row);
      return [row];
    }
    if (query.startsWith('UPDATE weekly_checkins')) {
      const [weekStart, label, daysCompleted, daysTarget, bodyWeight, metrics, notes, id] = values;
      const existing = checkins.get(id);
      if (!existing) return [];
      const updated = {
        ...existing,
        week_start: weekStart,
        label,
        days_completed: daysCompleted,
        days_target: daysTarget,
        body_weight: bodyWeight,
        metrics: JSON.parse(metrics),
        notes
      };
      checkins.set(id, updated);
      return [updated];
    }
    if (query.startsWith('DELETE FROM weekly_checkins')) {
      const [id] = values;
      if (!checkins.has(id)) return [];
      checkins.delete(id);
      return [{ id }];
    }

    // Settings
    if (query.startsWith('SELECT weight_unit, week_start_day')) {
      return [{ ...settings }];
    }
    if (query.startsWith('INSERT INTO workout_settings ( id, weight_unit') || query.startsWith('INSERT INTO workout_settings (id, weight_unit')) {
      if (values.length === 3) {
        // Seed upsert
        settings = {
          ...settings,
          weekly_schedule: JSON.parse(values[0]),
          benchmarks: JSON.parse(values[1]),
          progression_rules: JSON.parse(values[2]),
          seeded: true
        };
        return [{ ...settings }];
      }
      const [
        weightUnit, weekStartDay, weeklyGoalDays, defaultRestSec,
        timerSound, timerVibrate, keepScreenAwake, activePlanName,
        weeklySchedule, benchmarks, progressionRules
      ] = values;
      settings = {
        weight_unit: weightUnit,
        week_start_day: weekStartDay,
        weekly_goal_days: weeklyGoalDays,
        default_rest_sec: defaultRestSec,
        timer_sound: timerSound,
        timer_vibrate: timerVibrate,
        keep_screen_awake: keepScreenAwake,
        active_plan_name: activePlanName,
        weekly_schedule: JSON.parse(weeklySchedule),
        benchmarks: JSON.parse(benchmarks),
        progression_rules: JSON.parse(progressionRules),
        seeded: true
      };
      return [{ ...settings }];
    }

    throw new Error(`Unexpected SQL query in mock: ${query}`);
  }

  return mockSql;
}

test('database URL normalization and concurrent 23505 schema bootstrap tolerance', async () => {
  const clean = 'postgresql://user:pass@ep-cool.us-east-2.aws.neon.tech/neondb?sslmode=require';
  assert.equal(normalizeDatabaseUrl(`psql '${clean}'`), clean);
  assert.equal(normalizeDatabaseUrl(`"${clean}"`), clean);
  assert.equal(normalizeDatabaseUrl(`DATABASE_URL="${clean}"`), clean);
  assert.equal(validateDatabaseUrl(clean), true);
  assert.equal(validateDatabaseUrl('invalid-url'), false);

  let ddlCalls = 0;
  const raceSql = async (strings) => {
    const q = strings.join('?').replace(/\s+/g, ' ').trim();
    if (q.includes('to_regclass')) {
      return [{ has_templates: false, has_sessions: false, has_checkins: false, has_settings: false }];
    }
    if (q === 'SELECT seeded FROM workout_settings WHERE id = 1') {
      return [{ seeded: true }];
    }
    ddlCalls += 1;
    if (q.startsWith('CREATE TABLE IF NOT EXISTS workout_templates')) {
      const err = new Error('duplicate key value violates unique constraint');
      err.code = '23505';
      throw err;
    }
    return [];
  };

  setSqlForTest(raceSql);
  try {
    await ensureSchema(raceSql);
    assert.ok(ddlCalls >= 6);
  } finally {
    setSqlForTest(null);
  }
});

test('validation helpers validate templates, sessions, check-ins, and settings', () => {
  assert.equal(isValidIsoDate('2026-12-02'), true);
  assert.equal(isValidIsoDate('2026-02-30'), false);
  assert.equal(isValidUuid(crypto.randomUUID()), true);
  assert.equal(isValidUuid('bad-id'), false);

  const tpl = validateTemplatePayload({
    name: '  Gym Push  ',
    category: 'Gym',
    exercises: [
      { name: 'Barbell Bench Press', trackingType: 'weight_reps', targetSets: 4, targetReps: '6-8', restSeconds: 150 }
    ]
  });
  assert.equal(tpl.ok, true);
  assert.equal(tpl.data.name, 'Gym Push');
  assert.equal(tpl.data.exercises.length, 1);
  assert.equal(tpl.data.exercises[0].trackingType, 'weight_reps');

  assert.equal(validateTemplatePayload({ name: '' }).ok, false);

  const sess = validateSessionPayload({
    date: '2026-12-02',
    title: 'Day A — Chest Push',
    durationMin: 72,
    energyRating: 4,
    exercises: [
      {
        name: 'Tempo Push-Ups',
        trackingType: 'reps',
        sets: [{ reps: 8, tag: 'Clean', done: true }]
      }
    ]
  });
  assert.equal(sess.ok, true);
  assert.equal(sess.data.exercises[0].sets[0].reps, 8);

  assert.equal(validateSessionPayload({ date: 'bad', title: 'Test' }).ok, false);
  assert.equal(validateSessionPayload({ date: '2026-12-02', title: 'Test', energyRating: 9 }).ok, false);

  const chk = validateCheckinPayload({
    weekStart: '2026-11-28',
    label: 'Week 1',
    daysCompleted: 6,
    daysTarget: 7,
    bodyWeight: 72.4,
    metrics: { bench_tempo_pushups: '10', bench_hollow_hold: '35' }
  });
  assert.equal(chk.ok, true);
  assert.equal(chk.data.bodyWeight, 72.4);

  assert.equal(validateSettingsPayload({ weightUnit: 'lb' }).ok, true);
  assert.equal(validateSettingsPayload({ weightUnit: 'stone' }).ok, false);
  assert.equal(validateSettingsPayload({ weekStartDay: 6 }).ok, true);
  assert.equal(validateSettingsPayload({ weekStartDay: 9 }).ok, false);
});

test('stats & timer helpers compute Sat-Fri weeks, streaks, progression, CSV, and target durations', () => {
  // 2026-12-02 is Wednesday; Sat-Fri week start should be Saturday 2026-11-28
  assert.equal(getWeekStartIso('2026-12-02', 6), '2026-11-28');

  const sampleSessions = [
    {
      id: 's2',
      date: '2026-12-02',
      title: 'Day A — Chest Push',
      status: 'completed',
      category: 'Bodyweight',
      durationMin: 70,
      energyRating: 5,
      createdAt: 2,
      notes: 'Clean reps',
      exercises: [
        {
          name: 'Tempo Push-Ups',
          trackingType: 'reps',
          sets: [{ reps: 9, done: true }, { reps: 8, done: true }]
        }
      ]
    },
    {
      id: 's1',
      date: '2026-12-01',
      title: 'Day A — Chest Push',
      status: 'completed',
      category: 'Bodyweight',
      durationMin: 68,
      energyRating: 4,
      createdAt: 1,
      notes: '',
      exercises: [
        {
          name: 'Tempo Push-Ups',
          trackingType: 'reps',
          sets: [{ reps: 8, done: true }, { reps: 7, done: true }]
        }
      ]
    }
  ];

  assert.equal(computeStreak(sampleSessions, '2026-12-02'), 2);
  assert.equal(countActiveDaysInWeek(sampleSessions, '2026-11-28'), 2);

  const last = findLastExercisePerformance(sampleSessions, 'tempo push-ups', 's2');
  assert.equal(last.date, '2026-12-01');
  assert.equal(last.sets[0].reps, 8);

  const prog = collectExerciseHistory(sampleSessions, 'Tempo Push-Ups');
  assert.equal(prog.length, 2);
  assert.equal(prog[0].maxReps, 8);
  assert.equal(prog[1].maxReps, 9);

  const csv = sessionsToCsv(sampleSessions, 'kg');
  assert.match(csv, /Tempo Push-Ups/);
  assert.match(csv, /Weight \(kg\)/);

  assert.equal(formatClock(125), '02:05');
  assert.deepEqual(parseTargetDurationRange('20–40 sec'), { minSec: 20, maxSec: 40 });
  assert.deepEqual(parseTargetDurationRange('15–20 min'), { minSec: 900, maxSec: 1200 });

  // Design Spells: live PR detection & Things-style mini progress ring
  assert.equal(
    isSetPersonalRecord(sampleSessions, 'Tempo Push-Ups', { reps: 10, done: true }, 'reps'),
    true
  );
  assert.equal(
    isSetPersonalRecord(sampleSessions, 'Tempo Push-Ups', { reps: 8, done: true }, 'reps'),
    false
  );
  assert.match(renderMiniProgressRing(3, 4, 18), /ring-progress-stroke/);
});

test('session tokens verify, expire, reject tampering, and revoke on passcode rotation', () => {
  process.env.LEDGER_PASSCODE = 'workout-pass-1';
  const now = 1_800_000_000;
  const token = createSessionToken(now);

  assert.equal(verifySessionToken(token, now + 60), true);
  assert.equal(verifySessionToken(token, now + 60 * 60 * 24 * 31), false);
  assert.equal(verifySessionToken(`${token}tampered`, now + 60), false);

  process.env.LEDGER_PASSCODE = 'rotated-pass-2';
  assert.equal(verifySessionToken(token, now + 60), false);
});

test('end-to-end HTTP flow for PWA assets, auth, auto-seeded room plan, sessions, templates, check-ins, and settings', async () => {
  process.env.NODE_ENV = 'test';
  process.env.LEDGER_PASSCODE = 'my-workout-pass';
  setSqlForTest(createMockNeonSql());

  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. PWA Static assets served cleanly
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /Workout Ledger/);
    assert.match(html, /site\.webmanifest/);

    const manifestRes = await fetch(`${baseUrl}/site.webmanifest`);
    assert.equal(manifestRes.status, 200);
    const manifest = await manifestRes.json();
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.theme_color, '#154A38');

    const swRes = await fetch(`${baseUrl}/sw.js`);
    assert.equal(swRes.status, 200);

    const iconRes = await fetch(`${baseUrl}/icon-192.png`);
    assert.equal(iconRes.status, 200);
    assert.equal(iconRes.headers.get('content-type'), 'image/png');

    // 2. Health check
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), {
      ok: true,
      database: 'connected',
      authConfigured: true
    });

    // 3. Unauthenticated requests blocked
    assert.equal((await fetch(`${baseUrl}/api/bootstrap`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/sessions`)).status, 401);

    // 4. Unlock vault with passcode
    const badAuth = await fetch(`${baseUrl}/api/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'wrong' })
    });
    assert.equal(badAuth.status, 401);

    const authRes = await fetch(`${baseUrl}/api/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: 'my-workout-pass' })
    });
    assert.equal(authRes.status, 200);
    const setCookie = authRes.headers.get('set-cookie');
    assert.ok(setCookie && setCookie.includes('workout_ledger_session='));
    assert.ok(setCookie.includes('HttpOnly'));
    const cookieHeader = setCookie.split(';')[0];

    // 5. Bootstrap returns auto-seeded Floor-Only Room Workout Plan
    const bootRes = await fetch(`${baseUrl}/api/bootstrap`, { headers: { Cookie: cookieHeader } });
    assert.equal(bootRes.status, 200);
    const boot = await bootRes.json();
    assert.equal(boot.templates.length, 4);
    assert.equal(boot.templates[0].name, 'Day A — Chest Push');
    assert.equal(boot.templates[1].name, 'Day B — Arms & Pull');
    assert.equal(boot.templates[2].name, 'Day C — Core & Abs');
    assert.equal(boot.templates[3].name, 'Active Movement & Mobility');
    assert.equal(boot.settings.weekStartDay, 6);
    assert.equal(boot.settings.weeklySchedule['6'].templateId, boot.templates[0].id);
    assert.equal(boot.settings.benchmarks.length, 2);
    assert.equal(boot.settings.progressionRules.length, 4);

    // 6. Create, list, update, delete workout session (including weighted gym + timed hold)
    const createSessRes = await fetch(`${baseUrl}/api/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        date: '2026-12-02',
        title: 'Day A — Chest Push',
        templateId: boot.templates[0].id,
        status: 'completed',
        category: 'Bodyweight',
        durationMin: 74,
        energyRating: 4,
        exercises: [
          {
            name: 'Tempo Push-Ups',
            section: 'main',
            trackingType: 'reps',
            sets: [
              { reps: 8, tag: 'Clean', done: true },
              { reps: 8, tag: 'Clean', done: true },
              { reps: 7, tag: 'Clean', done: true },
              { reps: 7, tag: 'Knees', done: true }
            ]
          },
          {
            name: 'Hollow Body Hold',
            section: 'finisher',
            trackingType: 'time',
            sets: [{ durationSec: 32, done: true }, { durationSec: 30, done: true }]
          }
        ],
        notes: 'Controlled 3-1-1 tempo throughout.'
      })
    });
    assert.equal(createSessRes.status, 201);
    const { session } = await createSessRes.json();
    assert.ok(isValidUuid(session.id));
    assert.equal(session.exercises.length, 2);

    const monthListRes = await fetch(`${baseUrl}/api/sessions?month=2026-12`, {
      headers: { Cookie: cookieHeader }
    });
    assert.equal((await monthListRes.json()).sessions.length, 1);

    const updateSessRes = await fetch(`${baseUrl}/api/sessions/${session.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        ...session,
        durationMin: 78,
        notes: 'Updated notes after cooldown'
      })
    });
    assert.equal(updateSessRes.status, 200);
    assert.equal((await updateSessRes.json()).session.durationMin, 78);

    assert.equal(
      (await fetch(`${baseUrl}/api/sessions/not-a-uuid`, { method: 'DELETE', headers: { Cookie: cookieHeader } })).status,
      400
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/sessions/${crypto.randomUUID()}`, { method: 'DELETE', headers: { Cookie: cookieHeader } })).status,
      404
    );

    const delSessRes = await fetch(`${baseUrl}/api/sessions/${session.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieHeader }
    });
    assert.equal(delSessRes.status, 200);

    // 7. Create, update, delete a new Gym template
    const createTplRes = await fetch(`${baseUrl}/api/templates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        name: 'Gym Push',
        shortCode: 'Push',
        category: 'Gym',
        targetDurationMin: 65,
        exercises: [
          { name: 'Barbell Bench Press', trackingType: 'weight_reps', targetSets: 4, targetReps: '6–8', restSeconds: 150 }
        ]
      })
    });
    assert.equal(createTplRes.status, 201);
    const { template } = await createTplRes.json();
    assert.equal(template.category, 'Gym');

    const delTplRes = await fetch(`${baseUrl}/api/templates/${template.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieHeader }
    });
    assert.equal(delTplRes.status, 200);

    // 8. Weekly check-ins CRUD
    const createChkRes = await fetch(`${baseUrl}/api/checkins`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({
        weekStart: '2026-11-28',
        label: 'Week 1',
        daysCompleted: 7,
        daysTarget: 7,
        bodyWeight: 71.5,
        metrics: { bench_tempo_pushups: '10', bench_hollow_hold: '38' },
        notes: 'Solid first week!'
      })
    });
    assert.equal(createChkRes.status, 201);
    const { checkin } = await createChkRes.json();
    assert.equal(checkin.metrics.bench_tempo_pushups, '10');

    const delChkRes = await fetch(`${baseUrl}/api/checkins/${checkin.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookieHeader }
    });
    assert.equal(delChkRes.status, 200);

    // 9. Settings partial update preserves existing fields
    const patchSettingsRes = await fetch(`${baseUrl}/api/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: JSON.stringify({ weightUnit: 'lb', defaultRestSec: 120 })
    });
    assert.equal(patchSettingsRes.status, 200);
    const updatedSettings = await patchSettingsRes.json();
    assert.equal(updatedSettings.weightUnit, 'lb');
    assert.equal(updatedSettings.defaultRestSec, 120);
    assert.equal(updatedSettings.weekStartDay, 6);
    assert.equal(updatedSettings.benchmarks.length, 2);

    // 10. Logout clears cookie
    const logoutRes = await fetch(`${baseUrl}/api/auth`, {
      method: 'DELETE',
      headers: { Cookie: cookieHeader }
    });
    assert.equal(logoutRes.status, 200);
    assert.ok((logoutRes.headers.get('set-cookie') || '').includes('Max-Age=0'));
  } finally {
    setSqlForTest(null);
    await new Promise((resolve) => server.close(resolve));
  }
});
