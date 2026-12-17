import { Router } from 'express';
import { asyncHandler, NotFoundError } from '../middleware/errorHandler';
import type { TaskRepository } from '../repositories/taskRepository';
import {
  validateCreateTask,
  validateTaskFilters,
  validateTaskId,
  validateUpdateTask,
} from '../validation/taskValidation';

export function createTaskRouter(taskRepository: TaskRepository): Router {
  const router = Router();

  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const filters = validateTaskFilters(req.query as Record<string, unknown>);
      const tasks = await taskRepository.findAll(filters);
      res.status(200).json({
        tasks,
        total: tasks.length,
      });
    })
  );

  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = validateTaskId(req.params.id);
      const task = await taskRepository.findById(id);
      if (!task) {
        throw new NotFoundError(`Task with ID "${id}" not found`);
      }
      res.status(200).json({ task });
    })
  );

  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const input = validateCreateTask(req.body);
      const task = await taskRepository.create(input);
      res.status(201).json({ task });
    })
  );

  router.put(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = validateTaskId(req.params.id);
      const input = validateUpdateTask(req.body);
      const task = await taskRepository.update(id, input);
      if (!task) {
        throw new NotFoundError(`Task with ID "${id}" not found`);
      }
      res.status(200).json({ task });
    })
  );

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      const id = validateTaskId(req.params.id);
      const deleted = await taskRepository.delete(id);
      if (!deleted) {
        throw new NotFoundError(`Task with ID "${id}" not found`);
      }
      res.status(200).json({
        deleted: true,
        id,
        message: 'Task deleted successfully',
      });
    })
  );

  return router;
}
