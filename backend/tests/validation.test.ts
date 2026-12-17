import { describe, expect, it } from 'vitest';
import { ValidationError } from '../src/middleware/errorHandler';
import {
  validateCreateTask,
  validateTaskFilters,
  validateTaskId,
  validateUpdateTask,
} from '../src/validation/taskValidation';

describe('taskValidation', () => {
  it('validates and normalizes create task payloads', () => {
    const result = validateCreateTask({
      title: '  Deploy backend service  ',
      description: '  Verify health checks  ',
    });

    expect(result).toEqual({
      title: 'Deploy backend service',
      description: 'Verify health checks',
      status: 'pending',
      priority: 'medium',
    });
  });

  it('rejects empty or missing title on create', () => {
    expect(() => validateCreateTask({ title: '   ' })).toThrow(ValidationError);
    expect(() => validateCreateTask({})).toThrow(ValidationError);
    expect(() => validateCreateTask(null)).toThrow(ValidationError);
  });

  it('rejects invalid status and priority values', () => {
    expect(() =>
      validateCreateTask({ title: 'Test', status: 'archived' })
    ).toThrow(ValidationError);
    expect(() =>
      validateCreateTask({ title: 'Test', priority: 'urgent' })
    ).toThrow(ValidationError);
  });

  it('requires at least one valid field for updates', () => {
    expect(() => validateUpdateTask({})).toThrow(ValidationError);
    expect(validateUpdateTask({ status: 'completed' })).toEqual({
      status: 'completed',
    });
  });

  it('validates task UUID format', () => {
    const valid = '11111111-2222-4333-8444-555555555555';
    expect(validateTaskId(valid)).toBe(valid);
    expect(() => validateTaskId('not-a-uuid')).toThrow(ValidationError);
  });

  it('parses filter query parameters and rejects invalid sort', () => {
    expect(
      validateTaskFilters({
        status: 'in_progress',
        priority: 'high',
        search: '  nginx  ',
        sort: 'priority',
      })
    ).toEqual({
      status: 'in_progress',
      priority: 'high',
      search: 'nginx',
      sort: 'priority',
    });

    expect(validateTaskFilters({ status: 'all', priority: 'all' })).toEqual({
      sort: 'newest',
    });

    expect(() => validateTaskFilters({ sort: 'random' })).toThrow(ValidationError);
  });
});
