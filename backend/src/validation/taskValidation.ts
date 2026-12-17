import { ValidationError } from '../middleware/errorHandler';
import {
  TASK_PRIORITIES,
  TASK_SORTS,
  TASK_STATUSES,
  type CreateTaskInput,
  type TaskFilterOptions,
  type TaskPriority,
  type TaskSort,
  type TaskStatus,
  type UpdateTaskInput,
} from '../types/task';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TITLE_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 2000;
const MAX_SEARCH_LENGTH = 100;

interface FieldIssue {
  field: string;
  message: string;
}

function assertRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ValidationError('Request body must be a JSON object');
  }
  return value as Record<string, unknown>;
}

function validateTitle(rawTitle: unknown, issues: FieldIssue[]): string | undefined {
  if (typeof rawTitle !== 'string') {
    issues.push({ field: 'title', message: 'Title must be a string' });
    return undefined;
  }
  const trimmed = rawTitle.trim();
  if (trimmed.length === 0) {
    issues.push({ field: 'title', message: 'Title cannot be empty' });
    return undefined;
  }
  if (trimmed.length > MAX_TITLE_LENGTH) {
    issues.push({
      field: 'title',
      message: `Title must be at most ${MAX_TITLE_LENGTH} characters`,
    });
    return undefined;
  }
  return trimmed;
}

function validateDescription(rawDescription: unknown, issues: FieldIssue[]): string | undefined {
  if (typeof rawDescription !== 'string') {
    issues.push({ field: 'description', message: 'Description must be a string' });
    return undefined;
  }
  const trimmed = rawDescription.trim();
  if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
    issues.push({
      field: 'description',
      message: `Description must be at most ${MAX_DESCRIPTION_LENGTH} characters`,
    });
    return undefined;
  }
  return trimmed;
}

function validateEnum<T extends string>(
  rawValue: unknown,
  allowed: readonly T[],
  field: string,
  issues: FieldIssue[]
): T | undefined {
  if (typeof rawValue !== 'string' || !allowed.includes(rawValue as T)) {
    issues.push({
      field,
      message: `${field} must be one of: ${allowed.join(', ')}`,
    });
    return undefined;
  }
  return rawValue as T;
}

export function validateTaskId(id: string): string {
  const trimmed = id.trim();
  if (!UUID_REGEX.test(trimmed)) {
    throw new ValidationError('Invalid task ID format; expected a valid UUID', [
      { field: 'id', message: 'Must be a valid UUID' },
    ]);
  }
  return trimmed;
}

export function validateCreateTask(body: unknown): CreateTaskInput {
  const payload = assertRecord(body);
  const issues: FieldIssue[] = [];

  if (payload.title === undefined) {
    issues.push({ field: 'title', message: 'Title is required' });
  }
  const title = payload.title !== undefined ? validateTitle(payload.title, issues) : undefined;

  const description =
    payload.description !== undefined
      ? validateDescription(payload.description, issues)
      : '';

  const status: TaskStatus =
    payload.status !== undefined
      ? (validateEnum(payload.status, TASK_STATUSES, 'status', issues) ?? 'pending')
      : 'pending';

  const priority: TaskPriority =
    payload.priority !== undefined
      ? (validateEnum(payload.priority, TASK_PRIORITIES, 'priority', issues) ?? 'medium')
      : 'medium';

  if (issues.length > 0 || title === undefined || description === undefined) {
    throw new ValidationError('Invalid task payload', issues);
  }

  return { title, description, status, priority };
}

export function validateUpdateTask(body: unknown): UpdateTaskInput {
  const payload = assertRecord(body);
  const issues: FieldIssue[] = [];
  const update: UpdateTaskInput = {};

  if (payload.title !== undefined) {
    const title = validateTitle(payload.title, issues);
    if (title !== undefined) {
      update.title = title;
    }
  }

  if (payload.description !== undefined) {
    const description = validateDescription(payload.description, issues);
    if (description !== undefined) {
      update.description = description;
    }
  }

  if (payload.status !== undefined) {
    const status = validateEnum(payload.status, TASK_STATUSES, 'status', issues);
    if (status !== undefined) {
      update.status = status;
    }
  }

  if (payload.priority !== undefined) {
    const priority = validateEnum(payload.priority, TASK_PRIORITIES, 'priority', issues);
    if (priority !== undefined) {
      update.priority = priority;
    }
  }

  if (
    payload.title === undefined &&
    payload.description === undefined &&
    payload.status === undefined &&
    payload.priority === undefined
  ) {
    issues.push({
      field: 'body',
      message: 'At least one of title, description, status, or priority must be provided',
    });
  }

  if (issues.length > 0) {
    throw new ValidationError('Invalid task update payload', issues);
  }

  return update;
}

export function validateTaskFilters(query: Record<string, unknown>): TaskFilterOptions {
  const issues: FieldIssue[] = [];
  const filters: TaskFilterOptions = { sort: 'newest' };

  if (typeof query.status === 'string' && query.status.trim() !== '' && query.status !== 'all') {
    const status = validateEnum(query.status.trim(), TASK_STATUSES, 'status', issues);
    if (status) {
      filters.status = status;
    }
  }

  if (
    typeof query.priority === 'string' &&
    query.priority.trim() !== '' &&
    query.priority !== 'all'
  ) {
    const priority = validateEnum(query.priority.trim(), TASK_PRIORITIES, 'priority', issues);
    if (priority) {
      filters.priority = priority;
    }
  }

  if (typeof query.search === 'string') {
    const search = query.search.trim();
    if (search.length > MAX_SEARCH_LENGTH) {
      issues.push({
        field: 'search',
        message: `Search query must be at most ${MAX_SEARCH_LENGTH} characters`,
      });
    } else if (search.length > 0) {
      filters.search = search;
    }
  }

  if (typeof query.sort === 'string' && query.sort.trim() !== '') {
    const sort = validateEnum(query.sort.trim(), TASK_SORTS, 'sort', issues);
    if (sort) {
      filters.sort = sort as TaskSort;
    }
  }

  if (issues.length > 0) {
    throw new ValidationError('Invalid query parameters', issues);
  }

  return filters;
}
