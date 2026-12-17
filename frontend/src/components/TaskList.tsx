import {
  Check,
  Edit3,
  FolderOpen,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { Task } from '../types/task';
import {
  formatDateTime,
  formatShortId,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from '../utils/formatDate';

interface TaskListProps {
  tasks: Task[];
  loading: boolean;
  hasActiveFilters: boolean;
  busyTaskId: string | null;
  onToggleComplete: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onCreateNew: () => void;
  onClearFilters: () => void;
}

export function TaskList({
  tasks,
  loading,
  hasActiveFilters,
  busyTaskId,
  onToggleComplete,
  onEdit,
  onDelete,
  onCreateNew,
  onClearFilters,
}: TaskListProps) {
  if (loading && tasks.length === 0) {
    return (
      <div className="task-list" aria-busy="true" aria-label="Loading tasks">
        {[1, 2, 3, 4].map((item) => (
          <div key={item} className="task-card task-card--skeleton">
            <div className="skeleton skeleton--title" />
            <div className="skeleton skeleton--text" />
            <div className="skeleton skeleton--meta" />
          </div>
        ))}
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state__icon">
          <FolderOpen size={30} />
        </div>
        <h3 className="empty-state__title">
          {hasActiveFilters ? 'No matching tasks found' : 'No tasks in this workspace yet'}
        </h3>
        <p className="empty-state__desc">
          {hasActiveFilters
            ? 'Try clearing your search term or switching status and priority filters.'
            : 'Create your first task to test end-to-end PostgreSQL persistence through DockPilot.'}
        </p>
        <div className="empty-state__actions">
          {hasActiveFilters ? (
            <button type="button" className="btn btn--secondary" onClick={onClearFilters}>
              <RotateCcw size={16} />
              Reset Filters
            </button>
          ) : (
            <button type="button" className="btn btn--primary" onClick={onCreateNew}>
              <Plus size={16} />
              Create First Task
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="task-list">
      {tasks.map((task) => {
        const isCompleted = task.status === 'completed';
        const isBusy = busyTaskId === task.id;

        return (
          <article
            key={task.id}
            className={`task-card ${isCompleted ? 'task-card--completed' : ''}`}
          >
            <div className="task-card__main">
              <button
                type="button"
                className={`check-toggle ${isCompleted ? 'check-toggle--done' : ''}`}
                onClick={() => onToggleComplete(task)}
                disabled={isBusy}
                title={isCompleted ? 'Reopen task' : 'Mark task as completed'}
                aria-label={
                  isCompleted
                    ? `Reopen "${task.title}"`
                    : `Mark "${task.title}" as completed`
                }
              >
                {isCompleted && <Check size={14} strokeWidth={3} />}
              </button>

              <div className="task-card__content">
                <div className="task-card__header">
                  <h3 className="task-card__title">{task.title}</h3>
                  <div className="task-card__badges">
                    <span className={`badge badge--status-${task.status}`}>
                      {STATUS_LABELS[task.status]}
                    </span>
                    <span className={`badge badge--priority-${task.priority}`}>
                      {PRIORITY_LABELS[task.priority]}
                    </span>
                  </div>
                </div>

                {task.description ? (
                  <p className="task-card__desc">{task.description}</p>
                ) : (
                  <p className="task-card__desc task-card__desc--empty">No description provided.</p>
                )}

                <div className="task-card__meta">
                  <code className="task-id" title={`Task ID: ${task.id}`}>
                    ID: {formatShortId(task.id)}
                  </code>
                  <span>Created: {formatDateTime(task.createdAt)}</span>
                  <span>Updated: {formatDateTime(task.updatedAt)}</span>
                </div>
              </div>
            </div>

            <div className="task-card__actions">
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => onToggleComplete(task)}
                disabled={isBusy}
              >
                {isCompleted ? 'Reopen' : 'Complete'}
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => onEdit(task)}
                disabled={isBusy}
                title="Edit task"
                aria-label={`Edit "${task.title}"`}
              >
                <Edit3 size={16} />
              </button>
              <button
                type="button"
                className="icon-btn icon-btn--danger"
                onClick={() => onDelete(task)}
                disabled={isBusy}
                title="Delete task"
                aria-label={`Delete "${task.title}"`}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
