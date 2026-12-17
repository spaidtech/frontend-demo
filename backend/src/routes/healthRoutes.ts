import { Router } from 'express';
import { checkDatabaseHealth, type DbQueryable } from '../db/pool';
import { asyncHandler } from '../middleware/errorHandler';

export interface HealthRouterDeps {
  getDb: () => DbQueryable | null;
  ensureInitialized?: () => Promise<void>;
}

export function createHealthRouter({ getDb, ensureInitialized }: HealthRouterDeps): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'taskflow-backend',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  router.get(
    '/ready',
    asyncHandler(async (_req, res) => {
      const db = getDb();
      const health = await checkDatabaseHealth(db);

      if (!health.connected) {
        res.status(503).json({
          status: 'not_ready',
          service: 'taskflow-backend',
          database: 'disconnected',
          latencyMs: health.latencyMs,
          error: health.error,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (ensureInitialized) {
        try {
          await ensureInitialized();
        } catch (err) {
          res.status(503).json({
            status: 'not_ready',
            service: 'taskflow-backend',
            database: 'connected',
            schemaInitialized: false,
            error: err instanceof Error ? err.message : 'Schema initialization failed',
            timestamp: new Date().toISOString(),
          });
          return;
        }
      }

      res.status(200).json({
        status: 'ready',
        service: 'taskflow-backend',
        database: 'connected',
        latencyMs: health.latencyMs,
        timestamp: new Date().toISOString(),
      });
    })
  );

  return router;
}
