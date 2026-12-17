import { Search, X } from 'lucide-react';
import type { TaskFilterState, TaskPriority, TaskSort, TaskStatus } from '../types/task';

interface TaskFiltersProps {
  filters: TaskFilterState;
  onChange: (next: TaskFilterState) => void;
  totalShowing: number;
}

const STATUS_OPTIONS: Array<{ value: TaskStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

export function TaskFilters({ filters, onChange, totalShowing }: TaskFiltersProps) {
  return (
    <div className="toolbar">
      <div className="filter-tabs" role="tablist" aria-label="Filter tasks by status">
        {STATUS_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={filters.status === option.value}
            className={`filter-tab ${filters.status === option.value ? 'filter-tab--active' : ''}`}
            onClick={() => onChange({ ...filters, status: option.value })}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="toolbar__controls">
        <div className="search-box">
          <Search size={16} className="search-box__icon" />
          <input
            type="search"
            className="search-box__input"
            placeholder="Search tasks by title or description..."
            value={filters.search}
            onChange={(e) => onChange({ ...filters, search: e.target.value })}
            aria-label="Search tasks"
          />
          {filters.search && (
            <button
              type="button"
              className="search-box__clear"
              onClick={() => onChange({ ...filters, search: '' })}
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <select
          className="select-input"
          value={filters.priority}
          onChange={(e) =>
            onChange({ ...filters, priority: e.target.value as TaskPriority | 'all' })
          }
          aria-label="Filter by priority"
        >
          <option value="all">All Priorities</option>
          <option value="high">High Priority</option>
          <option value="medium">Medium Priority</option>
          <option value="low">Low Priority</option>
        </select>

        <select
          className="select-input"
          value={filters.sort}
          onChange={(e) => onChange({ ...filters, sort: e.target.value as TaskSort })}
          aria-label="Sort tasks"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="priority">Highest Priority</option>
          <option value="updated">Recently Updated</option>
        </select>

        <span className="results-count" aria-live="polite">
          {totalShowing} {totalShowing === 1 ? 'task' : 'tasks'}
        </span>
      </div>
    </div>
  );
}
