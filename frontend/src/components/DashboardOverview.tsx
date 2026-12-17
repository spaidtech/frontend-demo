import { ArrowRight, CheckCircle2, Flame, Layers } from 'lucide-react';
import type { Task, TaskStats } from '../types/task';
import { formatDateTime, PRIORITY_LABELS, STATUS_LABELS } from '../utils/formatDate';

interface DashboardOverviewProps {
  stats: TaskStats | null;
  tasks: Task[];
  onViewAllTasks: () => void;
  onEditTask: (task: Task) => void;
}

export function DashboardOverview({
  stats,
  tasks,
  onViewAllTasks,
  onEditTask,
}: DashboardOverviewProps) {
  const total = stats?.total ?? 0;
  const completionRate = stats?.completionRate ?? 0;

  const priorityRows = [
    { label: 'High Priority', count: stats?.highPriority ?? 0, tone: 'high' },
    { label: 'Medium Priority', count: stats?.mediumPriority ?? 0, tone: 'medium' },
    { label: 'Low Priority', count: stats?.lowPriority ?? 0, tone: 'low' },
  ];

  const recentTasks = tasks.slice(0, 4);

  return (
    <section className="overview-grid" aria-label="Dashboard overview">
      <div className="panel">
        <div className="panel__header">
          <div>
            <h2 className="panel__title">Delivery Progress</h2>
            <p className="panel__subtitle">Real-time completion and priority breakdown</p>
          </div>
          <span className="completion-chip">
            <CheckCircle2 size={15} />
            {completionRate}% Complete
          </span>
        </div>

        <div className="progress-track" role="progressbar" aria-valuenow={completionRate} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: `${completionRate}%` }} />
        </div>

        <div className="priority-breakdown">
          {priorityRows.map((row) => {
            const pct = total > 0 ? Math.round((row.count / total) * 100) : 0;
            return (
              <div key={row.label} className="priority-row">
                <div className="priority-row__labels">
                  <span className="priority-row__name">
                    <Flame size={14} className={`priority-icon--${row.tone}`} />
                    {row.label}
                  </span>
                  <span className="priority-row__count">
                    {row.count} ({pct}%)
                  </span>
                </div>
                <div className="mini-track">
                  <div className={`mini-fill mini-fill--${row.tone}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="panel">
        <div className="panel__header">
          <div>
            <h2 className="panel__title">Recent Activity</h2>
            <p className="panel__subtitle">Latest tasks persisted in PostgreSQL</p>
          </div>
          <button type="button" className="text-btn" onClick={onViewAllTasks}>
            View all
            <ArrowRight size={14} />
          </button>
        </div>

        {recentTasks.length === 0 ? (
          <div className="overview-empty">
            <Layers size={24} />
            <p>No tasks recorded yet. Create one to test persistence.</p>
          </div>
        ) : (
          <div className="recent-list">
            {recentTasks.map((task) => (
              <button
                key={task.id}
                type="button"
                className="recent-item"
                onClick={() => onEditTask(task)}
              >
                <div className="recent-item__main">
                  <span className="recent-item__title">{task.title}</span>
                  <span className="recent-item__time">
                    Updated {formatDateTime(task.updatedAt)}
                  </span>
                </div>
                <div className="recent-item__badges">
                  <span className={`badge badge--status-${task.status}`}>
                    {STATUS_LABELS[task.status]}
                  </span>
                  <span className={`badge badge--priority-${task.priority}`}>
                    {PRIORITY_LABELS[task.priority]}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
