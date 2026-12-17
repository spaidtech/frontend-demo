import { getApiBaseUrl } from '../config/runtimeConfig';
import type {
  SystemHealth,
  Task,
  TaskFilterState,
  TaskPayload,
  TaskStats,
} from '../types/task';

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path}`;

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      err instanceof Error
        ? `Unable to reach API at ${baseUrl}: ${err.message}`
        : `Unable to reach API at ${baseUrl}`
    );
  }

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  const body = isJson ? ((await response.json().catch(() => null)) as Record<string, unknown> | null) : null;

  if (!response.ok) {
    const errorObj = (body?.error as Record<string, unknown> | undefined) ?? undefined;
    const message =
      (typeof errorObj?.message === 'string' && errorObj.message) ||
      `Request failed with HTTP ${response.status}`;
    const code = (typeof errorObj?.code === 'string' && errorObj.code) || 'API_ERROR';
    throw new ApiError(response.status, code, message);
  }

  return body as T;
}

export async function fetchTasks(filters: TaskFilterState): Promise<Task[]> {
  const params = new URLSearchParams();
  if (filters.status !== 'all') {
    params.set('status', filters.status);
  }
  if (filters.priority !== 'all') {
    params.set('priority', filters.priority);
  }
  if (filters.search.trim()) {
    params.set('search', filters.search.trim());
  }
  if (filters.sort !== 'newest') {
    params.set('sort', filters.sort);
  }

  const query = params.toString();
  const data = await requestJson<{ tasks: Task[] }>(`/api/tasks${query ? `?${query}` : ''}`);
  return data.tasks;
}

export async function fetchStats(): Promise<TaskStats> {
  const data = await requestJson<{ stats: TaskStats }>('/api/stats');
  return data.stats;
}

export async function createTask(payload: TaskPayload): Promise<Task> {
  const data = await requestJson<{ task: Task }>('/api/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.task;
}

export async function updateTask(
  id: string,
  payload: Partial<TaskPayload>
): Promise<Task> {
  const data = await requestJson<{ task: Task }>(`/api/tasks/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return data.task;
}

export async function deleteTask(id: string): Promise<void> {
  await requestJson<{ deleted: boolean }>(`/api/tasks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function checkSystemHealth(): Promise<SystemHealth> {
  const baseUrl = getApiBaseUrl();
  const checkedAt = new Date().toISOString();

  let apiHealthy = false;
  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    apiHealthy = healthRes.ok;
  } catch {
    return {
      apiHealthy: false,
      databaseReady: false,
      latencyMs: null,
      checkedAt,
      error: `API unreachable (${baseUrl})`,
    };
  }

  try {
    const readyRes = await fetch(`${baseUrl}/api/health/ready`);
    const data = (await readyRes.json().catch(() => null)) as {
      latencyMs?: number;
      error?: string;
    } | null;

    return {
      apiHealthy,
      databaseReady: readyRes.ok,
      latencyMs: typeof data?.latencyMs === 'number' ? data.latencyMs : null,
      checkedAt,
      error: readyRes.ok ? undefined : data?.error || 'Database not ready',
    };
  } catch {
    return {
      apiHealthy,
      databaseReady: false,
      latencyMs: null,
      checkedAt,
      error: 'Readiness check failed',
    };
  }
}
