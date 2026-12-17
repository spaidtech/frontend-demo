import { randomUUID } from 'node:crypto';
import type { QueryResult, QueryResultRow } from 'pg';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import type { AppConfig } from '../src/config/env';
import type { DbQueryable } from '../src/db/pool';
import type { TaskPriority, TaskStatus } from '../src/types/task';

interface StoredTaskRow extends QueryResultRow {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  created_at: Date;
  updated_at: Date;
}

/**
 * Lightweight SQL test double for HTTP route, repository, and error-handling tests
 * when running without a live PostgreSQL instance.
 */
class FakePostgresDb implements DbQueryable {
  public tasks: StoredTaskRow[] = [];
  public failNextQueryWith: Error | null = null;

  async query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params: unknown[] = []
  ): Promise<QueryResult<T>> {
    if (this.failNextQueryWith) {
      const err = this.failNextQueryWith;
      this.failNextQueryWith = null;
      throw err;
    }

    const sql = text.replace(/\s+/g, ' ').trim();

    if (sql === 'SELECT 1') {
      return { rows: [{ '?column?': 1 }] as unknown as T[], rowCount: 1 } as QueryResult<T>;
    }

    if (sql.startsWith('INSERT INTO tasks')) {
      const now = new Date();
      const row: StoredTaskRow = {
        id: randomUUID(),
        title: String(params[0]),
        description: String(params[1]),
        status: params[2] as TaskStatus,
        priority: params[3] as TaskPriority,
        created_at: now,
        updated_at: now,
      };
      this.tasks.push(row);
      return { rows: [row] as unknown as T[], rowCount: 1 } as QueryResult<T>;
    }

    if (sql.startsWith('SELECT id, title, description, status, priority, created_at, updated_at FROM tasks WHERE id = $1')) {
      const found = this.tasks.filter((t) => t.id === params[0]);
      return { rows: found as unknown as T[], rowCount: found.length } as QueryResult<T>;
    }

    if (sql.startsWith('SELECT id, title, description, status, priority, created_at, updated_at FROM tasks')) {
      let filtered = [...this.tasks];

      // Inspect bound params using positional placeholders in SQL
      const statusMatch = sql.match(/status = \$(\d+)/);
      if (statusMatch) {
        const idx = Number(statusMatch[1]) - 1;
        filtered = filtered.filter((t) => t.status === params[idx]);
      }

      const priorityMatch = sql.match(/priority = \$(\d+)/);
      if (priorityMatch) {
        const idx = Number(priorityMatch[1]) - 1;
        filtered = filtered.filter((t) => t.priority === params[idx]);
      }

      const searchMatch = sql.match(/title ILIKE \$(\d+)/);
      if (searchMatch) {
        const idx = Number(searchMatch[1]) - 1;
        const term = String(params[idx]).replace(/%/g, '').toLowerCase();
        filtered = filtered.filter(
          (t) =>
            t.title.toLowerCase().includes(term) ||
            t.description.toLowerCase().includes(term)
        );
      }

      filtered.sort((a, b) => b.created_at.getTime() - a.created_at.getTime());
      return { rows: filtered as unknown as T[], rowCount: filtered.length } as QueryResult<T>;
    }

    if (sql.startsWith('UPDATE tasks SET')) {
      const id = String(params[params.length - 1]);
      const target = this.tasks.find((t) => t.id === id);
      if (!target) {
        return { rows: [] as unknown as T[], rowCount: 0 } as QueryResult<T>;
      }

      const assignMatches = [...sql.matchAll(/(\w+) = \$(\d+)/g)];
      for (const match of assignMatches) {
        const col = match[1];
        const idx = Number(match[2]) - 1;
        if (col === 'title') target.title = String(params[idx]);
        if (col === 'description') target.description = String(params[idx]);
        if (col === 'status') target.status = params[idx] as TaskStatus;
        if (col === 'priority') target.priority = params[idx] as TaskPriority;
      }
      target.updated_at = new Date();
      return { rows: [target] as unknown as T[], rowCount: 1 } as QueryResult<T>;
    }

    if (sql.startsWith('DELETE FROM tasks WHERE id = $1')) {
      const id = String(params[0]);
      const index = this.tasks.findIndex((t) => t.id === id);
      if (index === -1) {
        return { rows: [] as unknown as T[], rowCount: 0 } as QueryResult<T>;
      }
      this.tasks.splice(index, 1);
      return { rows: [{ id }] as unknown as T[], rowCount: 1 } as QueryResult<T>;
    }

    if (sql.includes('COUNT(*)::int AS total')) {
      const stats = {
        total: this.tasks.length,
        pending: this.tasks.filter((t) => t.status === 'pending').length,
        in_progress: this.tasks.filter((t) => t.status === 'in_progress').length,
        completed: this.tasks.filter((t) => t.status === 'completed').length,
        high_priority: this.tasks.filter((t) => t.priority === 'high').length,
        medium_priority: this.tasks.filter((t) => t.priority === 'medium').length,
        low_priority: this.tasks.filter((t) => t.priority === 'low').length,
      };
      return { rows: [stats] as unknown as T[], rowCount: 1 } as QueryResult<T>;
    }

    throw new Error(`Unhandled SQL in FakePostgresDb: ${sql}`);
  }
}

const baseConfig: AppConfig = {
  nodeEnv: 'test',
  port: 4000,
  databaseUrl: 'postgresql://user:pass@localhost:5432/taskflow',
  databaseSsl: false,
  databaseSslRejectUnauthorized: true,
  corsOrigins: ['https://fullstack.20.40.49.116.nip.io'],
  seedSampleData: false,
};

describe('TaskFlow Backend REST API', () => {
  let db: FakePostgresDb;
  let dbEnabled: boolean;

  beforeEach(() => {
    db = new FakePostgresDb();
    dbEnabled = true;
  });

  function buildApp() {
    return createApp({
      config: baseConfig,
      getDb: () => (dbEnabled ? db : null),
    });
  }

  describe('Health and readiness endpoints', () => {
    it('GET /api/health returns 200 even without a database connection', async () => {
      dbEnabled = false;
      const res = await request(buildApp()).get('/api/health');

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.service).toBe('taskflow-backend');
    });

    it('GET /api/health/ready verifies database connectivity (200 when connected, 503 when disconnected)', async () => {
      const app = buildApp();

      const okRes = await request(app).get('/api/health/ready');
      expect(okRes.status).toBe(200);
      expect(okRes.body.status).toBe('ready');
      expect(okRes.body.database).toBe('connected');

      db.failNextQueryWith = new Error('Connection refused');
      const errRes = await request(app).get('/api/health/ready');
      expect(errRes.status).toBe(503);
      expect(errRes.body.status).toBe('not_ready');
      expect(errRes.body.database).toBe('disconnected');

      dbEnabled = false;
      const missingRes = await request(app).get('/api/health/ready');
      expect(missingRes.status).toBe(503);
      expect(missingRes.body.database).toBe('disconnected');
    });
  });

  describe('Task CRUD lifecycle and statistics', () => {
    it('creates, lists, fetches, updates, and deletes tasks', async () => {
      const app = buildApp();

      // Create task
      const createRes = await request(app).post('/api/tasks').send({
        title: 'Configure DockPilot domain',
        description: 'Point fullstack.20.40.49.116.nip.io to frontend container',
        priority: 'high',
      });
      expect(createRes.status).toBe(201);
      expect(createRes.body.task.title).toBe('Configure DockPilot domain');
      expect(createRes.body.task.status).toBe('pending');
      expect(createRes.body.task.priority).toBe('high');
      const createdId = createRes.body.task.id as string;
      expect(createdId).toBeTruthy();

      // Create second task
      await request(app).post('/api/tasks').send({
        title: 'Verify PostgreSQL backups',
        description: 'Schedule daily snapshots',
        status: 'completed',
        priority: 'low',
      });

      // List all tasks
      const listRes = await request(app).get('/api/tasks');
      expect(listRes.status).toBe(200);
      expect(listRes.body.total).toBe(2);

      // Filter by status and search
      const filterRes = await request(app).get('/api/tasks?status=pending&search=DockPilot');
      expect(filterRes.status).toBe(200);
      expect(filterRes.body.total).toBe(1);
      expect(filterRes.body.tasks[0].id).toBe(createdId);

      // Get single task
      const getRes = await request(app).get(`/api/tasks/${createdId}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.task.id).toBe(createdId);

      // Update task (mark completed and rename)
      const updateRes = await request(app).put(`/api/tasks/${createdId}`).send({
        title: 'Configure DockPilot HTTPS domain',
        status: 'completed',
      });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.task.title).toBe('Configure DockPilot HTTPS domain');
      expect(updateRes.body.task.status).toBe('completed');

      // Check stats endpoint
      const statsRes = await request(app).get('/api/stats');
      expect(statsRes.status).toBe(200);
      expect(statsRes.body.stats).toEqual({
        total: 2,
        pending: 0,
        inProgress: 0,
        completed: 2,
        highPriority: 1,
        mediumPriority: 0,
        lowPriority: 1,
        completionRate: 100,
      });

      // Delete task
      const deleteRes = await request(app).delete(`/api/tasks/${createdId}`);
      expect(deleteRes.status).toBe(200);
      expect(deleteRes.body.deleted).toBe(true);

      // Confirm 404 after deletion
      const missingRes = await request(app).get(`/api/tasks/${createdId}`);
      expect(missingRes.status).toBe(404);
    });
  });

  describe('Invalid input, 404, and CORS handling', () => {
    it('returns 400 for invalid task payloads, UUIDs, and malformed JSON', async () => {
      const app = buildApp();

      const emptyTitle = await request(app).post('/api/tasks').send({ title: '   ' });
      expect(emptyTitle.status).toBe(400);
      expect(emptyTitle.body.error.code).toBe('VALIDATION_ERROR');

      const badStatus = await request(app)
        .post('/api/tasks')
        .send({ title: 'Valid title', status: 'invalid_status' });
      expect(badStatus.status).toBe(400);

      const badUuid = await request(app).get('/api/tasks/not-a-valid-uuid');
      expect(badUuid.status).toBe(400);
      expect(badUuid.body.error.code).toBe('VALIDATION_ERROR');

      const emptyUpdate = await request(app)
        .put('/api/tasks/11111111-2222-4333-8444-555555555555')
        .send({});
      expect(emptyUpdate.status).toBe(400);

      const malformedJson = await request(app)
        .post('/api/tasks')
        .set('Content-Type', 'application/json')
        .send('{"title":');
      expect(malformedJson.status).toBe(400);
      expect(malformedJson.body.error.code).toBe('INVALID_JSON');
    });

    it('returns 404 for unknown tasks and unknown routes', async () => {
      const app = buildApp();
      const missingId = '11111111-2222-4333-8444-555555555555';

      const missingTask = await request(app).put(`/api/tasks/${missingId}`).send({ status: 'completed' });
      expect(missingTask.status).toBe(404);

      const missingDelete = await request(app).delete(`/api/tasks/${missingId}`);
      expect(missingDelete.status).toBe(404);

      const unknownRoute = await request(app).get('/api/does-not-exist');
      expect(unknownRoute.status).toBe(404);
    });

    it('enforces configured CORS_ORIGIN allowlist', async () => {
      const app = buildApp();

      const allowed = await request(app)
        .get('/api/health')
        .set('Origin', 'https://fullstack.20.40.49.116.nip.io');
      expect(allowed.status).toBe(200);
      expect(allowed.headers['access-control-allow-origin']).toBe(
        'https://fullstack.20.40.49.116.nip.io'
      );

      const disallowed = await request(app)
        .get('/api/health')
        .set('Origin', 'https://evil.example.com');
      expect(disallowed.status).toBe(403);
    });
  });
});
