import { CheckCircle2, Clock, Flame, ListTodo, Loader2 } from 'lucide-react';
import type { TaskStats } from '../types/task';

interface StatsCardsProps {
  stats: TaskStats | null;
  loading: boolean;
}

export function StatsCards({ stats, loading }: StatsCardsProps) {
  const cards = [
    {
      label: 'Total Tasks',
      value: stats?.total ?? 0,
      subtext: `${stats?.completionRate ?? 0}% completion rate`,
      icon: ListTodo,
      accent: 'indigo',
    },
    {
      label: 'Pending',
      value: stats?.pending ?? 0,
      subtext: 'Queued for action',
      icon: Clock,
      accent: 'amber',
    },
    {
      label: 'In Progress',
      value: stats?.inProgress ?? 0,
      subtext: 'Actively being worked',
      icon: Loader2,
      accent: 'blue',
    },
    {
      label: 'Completed',
      value: stats?.completed ?? 0,
      subtext: `${stats?.highPriority ?? 0} high priority total`,
      icon: CheckCircle2,
      accent: 'emerald',
    },
  ] as const;

  return (
    <section className="stats-grid" aria-label="Task statistics">
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <article key={card.label} className={`stat-card stat-card--${card.accent}`}>
            <div className="stat-card__top">
              <span className="stat-card__label">{card.label}</span>
              <span className="stat-card__icon">
                {card.label === 'Completed' && (stats?.highPriority ?? 0) > 0 ? (
                  <Icon size={18} />
                ) : (
                  <Icon size={18} />
                )}
              </span>
            </div>
            <div className="stat-card__value">
              {loading && !stats ? <span className="skeleton skeleton--num" /> : card.value}
            </div>
            <div className="stat-card__sub">
              {card.label === 'Completed' && stats ? (
                <span className="inline-meta">
                  <Flame size={13} />
                  {stats.highPriority} high-priority in workspace
                </span>
              ) : (
                card.subtext
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}
