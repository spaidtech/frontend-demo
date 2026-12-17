import { Router } from 'express';
import { asyncHandler } from '../middleware/errorHandler';
import type { TaskRepository } from '../repositories/taskRepository';

export function createStatsRouter(taskRepository: TaskRepository): Router {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (_req, res) => {
      const stats = await taskRepository.getStats();
      res.status(200).json({ stats });
    })
  );

  return router;
}
