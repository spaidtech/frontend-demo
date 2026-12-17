import {
  Activity,
  CheckCircle2,
  Clock,
  Layers,
  LayoutDashboard,
  ListTodo,
  RefreshCw,
  X,
} from 'lucide-react';
import { getApiBaseUrl, getRuntimeConfigSource } from '../config/runtimeConfig';
import type { SystemHealth, TaskStats, TaskStatus } from '../types/task';

export type NavSection = 'overview' | 'all' | TaskStatus;

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  stats: TaskStats | null;
  health: SystemHealth | null;
  healthLoading: boolean;
  onRefreshHealth: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  stats,
  health,
  healthLoading,
  onRefreshHealth,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
    { id: 'all', label: 'All Tasks', icon: ListTodo, count: stats?.total },
    { id: 'pending', label: 'Pending', icon: Clock, count: stats?.pending },
    { id: 'in_progress', label: 'In Progress', icon: Activity, count: stats?.inProgress },
    { id: 'completed', label: 'Completed', icon: CheckCircle2, count: stats?.completed },
  ];

  const apiBaseUrl = getApiBaseUrl();
  const configSource = getRuntimeConfigSource();

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside className={`sidebar ${mobileOpen ? 'sidebar--open' : ''}`} aria-label="Main navigation">
        <div className="sidebar__header">
          <div className="brand">
            <div className="brand__logo">
              <Layers size={20} />
            </div>
            <div>
              <div className="brand__name">TaskFlow</div>
              <div className="brand__tag">DockPilot Edition</div>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn sidebar__close"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar__nav">
          <div className="sidebar__section-label">Workspace</div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${isActive ? 'nav-item--active' : ''}`}
                onClick={() => {
                  onSelectSection(item.id);
                  onCloseMobile();
                }}
              >
                <span className="nav-item__left">
                  <Icon size={18} />
                  <span>{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="nav-item__badge">{item.count}</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar__footer">
          <div className="health-panel">
            <div className="health-panel__header">
              <span className="health-panel__title">Service Diagnostics</span>
              <button
                type="button"
                className="icon-btn"
                onClick={onRefreshHealth}
                disabled={healthLoading}
                title="Refresh service health"
                aria-label="Refresh service health"
              >
                <RefreshCw size={14} className={healthLoading ? 'spin' : ''} />
              </button>
            </div>

            <div className="health-row">
              <span>Backend API</span>
              <span
                className={`status-pill ${
                  health?.apiHealthy ? 'status-pill--ok' : 'status-pill--err'
                }`}
              >
                <span className="status-dot" />
                {health ? (health.apiHealthy ? 'Online' : 'Offline') : 'Checking'}
              </span>
            </div>

            <div className="health-row">
              <span>PostgreSQL</span>
              <span
                className={`status-pill ${
                  health?.databaseReady ? 'status-pill--ok' : 'status-pill--err'
                }`}
              >
                <span className="status-dot" />
                {health
                  ? health.databaseReady
                    ? `Ready${health.latencyMs !== null ? ` (${health.latencyMs}ms)` : ''}`
                    : 'Not Ready'
                  : 'Checking'}
              </span>
            </div>

            <div className="health-panel__meta">
              <div className="health-panel__meta-label">API Endpoint ({configSource})</div>
              <code className="health-panel__url" title={apiBaseUrl}>
                {apiBaseUrl}
              </code>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
