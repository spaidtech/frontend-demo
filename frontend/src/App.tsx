import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Menu, Plus, RefreshCw } from 'lucide-react';
import {
  checkSystemHealth,
  createTask,
  deleteTask,
  fetchStats,
  fetchTasks,
  updateTask,
} from './api/client';
import { DashboardOverview } from './components/DashboardOverview';
import { DeleteConfirmModal } from './components/DeleteConfirmModal';
import { Sidebar, type NavSection } from './components/Sidebar';
import { StatsCards } from './components/StatsCards';
import { TaskFilters } from './components/TaskFilters';
import { TaskList } from './components/TaskList';
import { TaskModal } from './components/TaskModal';
import type {
  SystemHealth,
  Task,
  TaskFilterState,
  TaskPayload,
  TaskStats,
} from './types/task';

const DEFAULT_FILTERS: TaskFilterState = {
  status: 'all',
  priority: 'all',
  search: '',
  sort: 'newest',
};

const SECTION_TITLES: Record<NavSection, { title: string; subtitle: string }> = {
  overview: {
    title: 'Dashboard Overview',
    subtitle: 'Monitor task throughput, service readiness, and recent PostgreSQL updates.',
  },
  all: {
    title: 'All Tasks',
    subtitle: 'Search, filter, update, and manage every task across your workspace.',
  },
  pending: {
    title: 'Pending Tasks',
    subtitle: 'Tasks queued and waiting to be started.',
  },
  in_progress: {
    title: 'In Progress',
    subtitle: 'Tasks currently being executed.',
  },
  completed: {
    title: 'Completed Tasks',
    subtitle: 'Tasks verified and marked complete.',
  },
};

export function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [filters, setFilters] = useState<TaskFilterState>(DEFAULT_FILTERS);
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [tasks, setTasks] = useState<Task[]>([]);
  const [stats, setStats] = useState<TaskStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [healthLoading, setHealthLoading] = useState(false);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);

  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    task: Task | null;
  }>({ open: false, mode: 'create', task: null });
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(filters.search);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [filters.search]);

  const loadWorkspaceData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const effectiveFilters: TaskFilterState = {
        ...filters,
        search: debouncedSearch,
      };
      const [taskList, taskStats] = await Promise.all([
        fetchTasks(effectiveFilters),
        fetchStats(),
      ]);
      setTasks(taskList);
      setStats(taskStats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load workspace data');
    } finally {
      setLoading(false);
    }
  }, [filters.status, filters.priority, filters.sort, debouncedSearch]);

  const refreshHealth = useCallback(async () => {
    setHealthLoading(true);
    try {
      const result = await checkSystemHealth();
      setHealth(result);
    } finally {
      setHealthLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaceData();
  }, [loadWorkspaceData]);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  const handleSelectSection = (section: NavSection) => {
    setActiveSection(section);
    if (section === 'overview' || section === 'all') {
      setFilters((prev) => ({ ...prev, status: 'all' }));
    } else {
      setFilters((prev) => ({ ...prev, status: section }));
    }
  };

  const handleFiltersChange = (next: TaskFilterState) => {
    setFilters(next);
    if (activeSection !== 'overview') {
      setActiveSection(next.status === 'all' ? 'all' : next.status);
    }
  };

  const openCreateModal = () => {
    setModalError(null);
    setModalState({ open: true, mode: 'create', task: null });
  };

  const openEditModal = (task: Task) => {
    setModalError(null);
    setModalState({ open: true, mode: 'edit', task });
  };

  const closeModal = () => {
    if (modalSubmitting) return;
    setModalState((prev) => ({ ...prev, open: false }));
    setModalError(null);
  };

  const handleModalSubmit = async (payload: TaskPayload) => {
    setModalSubmitting(true);
    setModalError(null);
    try {
      if (modalState.mode === 'create') {
        await createTask(payload);
      } else if (modalState.task) {
        await updateTask(modalState.task.id, payload);
      }
      setModalState((prev) => ({ ...prev, open: false }));
      await loadWorkspaceData();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save task');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleToggleComplete = async (task: Task) => {
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    setBusyTaskId(task.id);
    setError(null);
    try {
      await updateTask(task.id, { status: nextStatus });
      await loadWorkspaceData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update task status');
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!taskToDelete) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteTask(taskToDelete.id);
      setTaskToDelete(null);
      await loadWorkspaceData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete task');
      setTaskToDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilters =
    filters.status !== 'all' ||
    filters.priority !== 'all' ||
    filters.search.trim().length > 0;

  const heading = SECTION_TITLES[activeSection];

  return (
    <div className="app-shell">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        stats={stats}
        health={health}
        healthLoading={healthLoading}
        onRefreshHealth={() => void refreshHealth()}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <main className="main-content">
        <header className="topbar">
          <div className="topbar__left">
            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div>
              <h1 className="page-title">{heading.title}</h1>
              <p className="page-subtitle">{heading.subtitle}</p>
            </div>
          </div>

          <div className="topbar__actions">
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => {
                void loadWorkspaceData();
                void refreshHealth();
              }}
              disabled={loading}
            >
              <RefreshCw size={16} className={loading ? 'spin' : ''} />
              Refresh
            </button>
            <button type="button" className="btn btn--primary" onClick={openCreateModal}>
              <Plus size={16} />
              New Task
            </button>
          </div>
        </header>

        {error && (
          <div className="alert alert--error alert--banner" role="alert">
            <div className="alert__content">
              <AlertCircle size={18} />
              <span>{error}</span>
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => void loadWorkspaceData()}
            >
              Retry
            </button>
          </div>
        )}

        <StatsCards stats={stats} loading={loading} />

        {activeSection === 'overview' && (
          <DashboardOverview
            stats={stats}
            tasks={tasks}
            onViewAllTasks={() => handleSelectSection('all')}
            onEditTask={openEditModal}
          />
        )}

        <section className="tasks-section" aria-label="Task management">
          <div className="section-header">
            <h2 className="section-title">
              {activeSection === 'overview' ? 'Workspace Tasks' : heading.title}
            </h2>
          </div>

          <TaskFilters
            filters={filters}
            onChange={handleFiltersChange}
            totalShowing={tasks.length}
          />

          <TaskList
            tasks={tasks}
            loading={loading}
            hasActiveFilters={hasActiveFilters}
            busyTaskId={busyTaskId}
            onToggleComplete={(task) => void handleToggleComplete(task)}
            onEdit={openEditModal}
            onDelete={(task) => setTaskToDelete(task)}
            onCreateNew={openCreateModal}
            onClearFilters={() => {
              setFilters(DEFAULT_FILTERS);
              if (activeSection !== 'overview') {
                setActiveSection('all');
              }
            }}
          />
        </section>
      </main>

      <TaskModal
        open={modalState.open}
        mode={modalState.mode}
        initialTask={modalState.task}
        submitting={modalSubmitting}
        serverError={modalError}
        onClose={closeModal}
        onSubmit={handleModalSubmit}
      />

      <DeleteConfirmModal
        task={taskToDelete}
        deleting={deleting}
        onCancel={() => !deleting && setTaskToDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default App;
