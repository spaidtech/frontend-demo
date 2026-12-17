import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import type { AppConfig } from '../src/config/env';
import { initializeDatabase } from '../src/db/init';

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
const describeIfDb = testDatabaseUrl ? describe : describe.skip;

describeIfDb('PostgreSQL integration suite (requires TEST_DATABASE_URL)', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = new Pool({ connectionString: testDatabaseUrl });
    await initializeDatabase(pool, false);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('connects to PostgreSQL, initializes schema, and completes full task CRUD', async () => {
    const config: AppConfig = {
      nodeEnv: 'test',
      port: 4000,
      databaseUrl: testDatabaseUrl,
      databaseSsl: false,
      databaseSslRejectUnauthorized: true,
      corsOrigins: ['http://localhost:5173'],
      seedSampleData: false,
    };

    const app = createApp({ config, getDb: () => pool });

    const ready = await request(app).get('/api/health/ready');
    expect(ready.status).toBe(200);
    expect(ready.body.database).toBe('connected');

    const created = await request(app).post('/api/tasks').send({
      title: 'Integration test task',
      description: 'Created against real PostgreSQL',
      priority: 'high',
    });
    expect(created.status).toBe(201);
    const id = created.body.task.id as string;

    const fetched = await request(app).get(`/api/tasks/${id}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.task.title).toBe('Integration test task');

    const updated = await request(app).put(`/api/tasks/${id}`).send({ status: 'completed' });
    expect(updated.status).toBe(200);
    expect(updated.body.task.status).toBe('completed');

    const deleted = await request(app).delete(`/api/tasks/${id}`);
    expect(deleted.status).toBe(200);
  });
});
