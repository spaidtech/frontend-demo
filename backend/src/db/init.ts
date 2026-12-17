import type { Pool } from 'pg';

export const CREATE_TASKS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status VARCHAR(32) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'completed')),
  priority VARCHAR(16) NOT NULL DEFAULT 'medium'
    CHECK (priority IN ('low', 'medium', 'high')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks (status);
CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks (priority);
CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON tasks (created_at DESC);
`;

export const SAMPLE_TASKS: ReadonlyArray<{
  title: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed';
  priority: 'low' | 'medium' | 'high';
}> = [
  {
    title: 'Provision PostgreSQL service in DockPilot',
    description:
      'Create the managed PostgreSQL instance and copy the internal or public DATABASE_URL into the backend service environment.',
    status: 'completed',
    priority: 'high',
  },
  {
    title: 'Configure backend CORS origin and health probes',
    description:
      'Verify /api/health responds without database dependency and /api/health/ready validates PostgreSQL connectivity.',
    status: 'completed',
    priority: 'high',
  },
  {
    title: 'Verify runtime API_BASE_URL injection on frontend',
    description:
      'Confirm Nginx serves env-config.js generated at container startup so image rebuilds are not required across environments.',
    status: 'in_progress',
    priority: 'high',
  },
  {
    title: 'Run end-to-end CRUD smoke tests on live domain',
    description:
      'Test task creation, status transitions, search filtering, and deletion from fullstack.20.40.49.116.nip.io.',
    status: 'pending',
    priority: 'medium',
  },
  {
    title: 'Review container resource limits and restart policy',
    description:
      'Check CPU/memory quotas and graceful SIGTERM shutdown logs across both frontend and backend containers.',
    status: 'pending',
    priority: 'low',
  },
  {
    title: 'Document deployment runbook for team onboarding',
    description:
      'Ensure environment variable tables, DNS routing rules, and troubleshooting steps are up to date.',
    status: 'in_progress',
    priority: 'medium',
  },
];

export interface InitDatabaseResult {
  initialized: boolean;
  seededCount: number;
}

export async function initializeDatabase(
  pool: Pool,
  seedSampleData = true
): Promise<InitDatabaseResult> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(CREATE_TASKS_TABLE_SQL);

    let seededCount = 0;
    if (seedSampleData) {
      const countResult = await client.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM tasks'
      );
      const existingCount = Number.parseInt(countResult.rows[0]?.count ?? '0', 10);

      if (existingCount === 0) {
        for (const sample of SAMPLE_TASKS) {
          await client.query(
            `INSERT INTO tasks (title, description, status, priority)
             VALUES ($1, $2, $3, $4)`,
            [sample.title, sample.description, sample.status, sample.priority]
          );
          seededCount += 1;
        }
      }
    }

    await client.query('COMMIT');
    return { initialized: true, seededCount };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function initializeDatabaseWithRetry(
  pool: Pool,
  options: {
    seedSampleData?: boolean;
    maxAttempts?: number;
    retryDelayMs?: number;
  } = {}
): Promise<InitDatabaseResult> {
  const maxAttempts = options.maxAttempts ?? 5;
  const retryDelayMs = options.retryDelayMs ?? 2000;
  const seedSampleData = options.seedSampleData ?? true;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await initializeDatabase(pool, seedSampleData);
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      console.warn(
        `[DB Init] Attempt ${attempt}/${maxAttempts} failed (${message}).` +
          (attempt < maxAttempts ? ` Retrying in ${retryDelayMs}ms...` : '')
      );
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      }
    }
  }

  throw lastError;
}
