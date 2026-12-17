import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { AppConfig } from './config/env';
import type { DbQueryable } from './db/pool';
import { AppError, createErrorHandler, notFoundHandler } from './middleware/errorHandler';
import { TaskRepository } from './repositories/taskRepository';
import { createHealthRouter } from './routes/healthRoutes';
import { createStatsRouter } from './routes/statsRoutes';
import { createTaskRouter } from './routes/taskRoutes';

export interface CreateAppOptions {
  config: AppConfig;
  getDb: () => DbQueryable | null;
  ensureInitialized?: () => Promise<void>;
}

export function createApp({ config, getDb, ensureInitialized }: CreateAppOptions): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        // Allow non-browser clients (curl, healthchecks, server-to-server)
        if (!origin) {
          callback(null, true);
          return;
        }

        const normalizedOrigin = origin.replace(/\/+$/, '');
        if (
          config.corsOrigins.includes('*') ||
          config.corsOrigins.includes(normalizedOrigin)
        ) {
          callback(null, true);
          return;
        }

        callback(
          new AppError(403, 'CORS_FORBIDDEN', `Origin "${origin}" is not allowed by CORS policy`)
        );
      },
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      credentials: false,
      maxAge: 86_400,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  const taskRepository = new TaskRepository(getDb);

  app.use('/api/health', createHealthRouter({ getDb, ensureInitialized }));
  app.use('/api/tasks', createTaskRouter(taskRepository));
  app.use('/api/stats', createStatsRouter(taskRepository));

  app.use(notFoundHandler);
  app.use(createErrorHandler(config.nodeEnv === 'production'));

  return app;
}
