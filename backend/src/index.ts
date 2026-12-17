import type { Server } from 'node:http';
import { createApp } from './app';
import { loadConfig } from './config/env';
import { initializeDatabase, initializeDatabaseWithRetry } from './db/init';
import { createDatabasePool } from './db/pool';

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const pool = createDatabasePool(config);

  let schemaInitialized = false;
  let initializationPromise: Promise<void> | null = null;

  const ensureInitialized = async (): Promise<void> => {
    if (schemaInitialized || !pool) {
      return;
    }
    if (!initializationPromise) {
      initializationPromise = initializeDatabase(pool, config.seedSampleData)
        .then((result) => {
          schemaInitialized = true;
          console.log(
            `[DB Init] Schema ready (seeded ${result.seededCount} sample task(s)).`
          );
        })
        .finally(() => {
          initializationPromise = null;
        });
    }
    await initializationPromise;
  };

  if (pool) {
    try {
      const result = await initializeDatabaseWithRetry(pool, {
        seedSampleData: config.seedSampleData,
        maxAttempts: 5,
        retryDelayMs: 2000,
      });
      schemaInitialized = true;
      console.log(`[DB Init] Schema ready (seeded ${result.seededCount} sample task(s)).`);
    } catch (err) {
      console.error(
        '[DB Init] Could not initialize database during startup. ' +
          '/api/health remains active; /api/health/ready will report 503 until database recovers.',
        err instanceof Error ? err.message : err
      );
    }
  } else {
    console.warn(
      '[Config] DATABASE_URL is not set. /api/health is active, while database endpoints will return 503.'
    );
  }

  const app = createApp({
    config,
    getDb: () => pool,
    ensureInitialized,
  });

  const server: Server = app.listen(config.port, '0.0.0.0', () => {
    console.log(
      `[TaskFlow Backend] Listening on port ${config.port} (env=${config.nodeEnv}, corsOrigins=${
        config.corsOrigins.length > 0 ? config.corsOrigins.join(',') : 'none'
      })`
    );
  });

  let shuttingDown = false;
  const shutdown = async (signal: string): Promise<void> => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`[TaskFlow Backend] Received ${signal}. Starting graceful shutdown...`);

    const forceExitTimer = setTimeout(() => {
      console.error('[TaskFlow Backend] Forced shutdown after timeout.');
      process.exit(1);
    }, 10_000);
    forceExitTimer.unref();

    await new Promise<void>((resolve) => {
      server.close((err) => {
        if (err) {
          console.error('[TaskFlow Backend] Error closing HTTP server:', err.message);
        } else {
          console.log('[TaskFlow Backend] HTTP server closed.');
        }
        resolve();
      });
    });

    if (pool) {
      try {
        await pool.end();
        console.log('[TaskFlow Backend] PostgreSQL pool closed.');
      } catch (err) {
        console.error(
          '[TaskFlow Backend] Error closing PostgreSQL pool:',
          err instanceof Error ? err.message : err
        );
      }
    }

    clearTimeout(forceExitTimer);
    process.exit(0);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

void bootstrap();
