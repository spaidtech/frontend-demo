import type { QueryResultRow } from 'pg';
import type { DbQueryable } from '../db/pool';
import { ServiceUnavailableError } from '../middleware/errorHandler';
import type {
  CreateTaskInput,
  Task,
  TaskFilterOptions,
  TaskPriority,
  TaskSort,
  TaskStats,
  TaskStatus,
  UpdateTaskInput,
} from '../types/task';

interface TaskRow extends QueryResultRow {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  created_at: Date | string;
  updated_at: Date | string;
}

interface StatsRow extends QueryResultRow {
  total: string | number;
  pending: string | number;
  in_progress: string | number;
  completed: string | number;
  high_priority: string | number;
  medium_priority: string | number;
  low_priority: string | number;
}

const SORT_CLAUSES: Record<TaskSort, string> = {
  newest: 'created_at DESC',
  oldest: 'created_at ASC',
  updated: 'updated_at DESC',
  priority: `CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END ASC, created_at DESC`,
};

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapTaskRow(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    priority: row.priority,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

export class TaskRepository {
  constructor(private readonly getDb: () => DbQueryable | null) {}

  private requireDb(): DbQueryable {
    const db = this.getDb();
    if (!db) {
      throw new ServiceUnavailableError('Database is not configured');
    }
    return db;
  }

  async findAll(filters: TaskFilterOptions): Promise<Task[]> {
    const db = this.requireDb();
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (filters.status) {
      params.push(filters.status);
      conditions.push(`status = $${params.length}`);
    }

    if (filters.priority) {
      params.push(filters.priority);
      conditions.push(`priority = $${params.length}`);
    }

    if (filters.search) {
      params.push(`%${filters.search}%`);
      const idx = params.length;
      conditions.push(`(title ILIKE $${idx} OR description ILIKE $${idx})`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderClause = SORT_CLAUSES[filters.sort] ?? SORT_CLAUSES.newest;

    const sql = `
      SELECT id, title, description, status, priority, created_at, updated_at
      FROM tasks
      ${whereClause}
      ORDER BY ${orderClause}
    `;

    const result = await db.query<TaskRow>(sql, params);
    return result.rows.map(mapTaskRow);
  }

  async findById(id: string): Promise<Task | null> {
    const db = this.requireDb();
    const result = await db.query<TaskRow>(
      `SELECT id, title, description, status, priority, created_at, updated_at
       FROM tasks
       WHERE id = $1`,
      [id]
    );

    const row = result.rows[0];
    return row ? mapTaskRow(row) : null;
  }

  async create(input: CreateTaskInput): Promise<Task> {
    const db = this.requireDb();
    const result = await db.query<TaskRow>(
      `INSERT INTO tasks (title, description, status, priority)
       VALUES ($1, $2, $3, $4)
       RETURNING id, title, description, status, priority, created_at, updated_at`,
      [input.title, input.description, input.status, input.priority]
    );

    return mapTaskRow(result.rows[0]);
  }

  async update(id: string, input: UpdateTaskInput): Promise<Task | null> {
    const db = this.requireDb();
    const assignments: string[] = [];
    const params: unknown[] = [];

    if (input.title !== undefined) {
      params.push(input.title);
      assignments.push(`title = $${params.length}`);
    }
    if (input.description !== undefined) {
      params.push(input.description);
      assignments.push(`description = $${params.length}`);
    }
    if (input.status !== undefined) {
      params.push(input.status);
      assignments.push(`status = $${params.length}`);
    }
    if (input.priority !== undefined) {
      params.push(input.priority);
      assignments.push(`priority = $${params.length}`);
    }

    assignments.push('updated_at = NOW()');
    params.push(id);

    const result = await db.query<TaskRow>(
      `UPDATE tasks
       SET ${assignments.join(', ')}
       WHERE id = $${params.length}
       RETURNING id, title, description, status, priority, created_at, updated_at`,
      params
    );

    const row = result.rows[0];
    return row ? mapTaskRow(row) : null;
  }

  async delete(id: string): Promise<boolean> {
    const db = this.requireDb();
    const result = await db.query<{ id: string }>(
      `DELETE FROM tasks
       WHERE id = $1
       RETURNING id`,
      [id]
    );

    return result.rows.length > 0;
  }

  async getStats(): Promise<TaskStats> {
    const db = this.requireDb();
    const result = await db.query<StatsRow>(`
      SELECT
        COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
        COUNT(*) FILTER (WHERE status = 'in_progress')::int AS in_progress,
        COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
        COUNT(*) FILTER (WHERE priority = 'high')::int AS high_priority,
        COUNT(*) FILTER (WHERE priority = 'medium')::int AS medium_priority,
        COUNT(*) FILTER (WHERE priority = 'low')::int AS low_priority
      FROM tasks
    `);

    const row = result.rows[0];
    const total = Number(row?.total ?? 0);
    const pending = Number(row?.pending ?? 0);
    const inProgress = Number(row?.in_progress ?? 0);
    const completed = Number(row?.completed ?? 0);
    const highPriority = Number(row?.high_priority ?? 0);
    const mediumPriority = Number(row?.medium_priority ?? 0);
    const lowPriority = Number(row?.low_priority ?? 0);

    return {
      total,
      pending,
      inProgress,
      completed,
      highPriority,
      mediumPriority,
      lowPriority,
      completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  }
}
