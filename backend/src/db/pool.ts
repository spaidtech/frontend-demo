import { Pool, type QueryResult, type QueryResultRow } from 'pg';
import type { AppConfig } from '../config/env';

export interface DbQueryable {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>>;
}

export interface DatabaseHealthResult {
  connected: boolean;
  latencyMs: number;
  error?: string;
}

export function createDatabasePool(config: AppConfig): Pool | null {
  if (!config.databaseUrl) {
    return null;
  }

  const pool = new Pool({
    connectionString: config.databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    ...(config.databaseSsl
      ? {
          ssl: {
            rejectUnauthorized: config.databaseSslRejectUnauthorized,
          },
        }
      : {}),
  });

  pool.on('error', (err) => {
    console.error('[PostgreSQL Pool Error]', err.message);
  });

  return pool;
}

export async function checkDatabaseHealth(db: DbQueryable | null): Promise<DatabaseHealthResult> {
  if (!db) {
    return {
      connected: false,
      latencyMs: 0,
      error: 'DATABASE_URL is not configured',
    };
  }

  const start = Date.now();
  try {
    await db.query('SELECT 1');
    return {
      connected: true,
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      connected: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'Database connection check failed',
    };
  }
}
