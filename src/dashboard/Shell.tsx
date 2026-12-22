import { useState } from 'react';
import { listWorkspaces, tabCount } from '@/core/workspace-manager';
import { useApp } from '@/ui/app-context';
import { Button, WorkspaceMark } from '@/ui/components';
import { Icon, type IconName } from '@/ui/icons';
import { href, navigate, useRoute, type Route } from '@/ui/route';
import { ArchivePage } from './ArchivePage';
import { WorkspaceFormDialog } from './dialogs';
import { GardenPage } from './GardenPage';
import { SearchPage } from './SearchPage';
import { SessionsPage } from './SessionsPage';
import { SettingsPage } from './SettingsPage';
import { WorkspacePage } from './WorkspacePage';

const NAV: { name: Route['name']; label: string; icon: IconName; to: () => string }[] = [
  { name: 'garden', label: 'My Garden', icon: 'leaf', to: href.garden },
  { name: 'sessions', label: 'Sessions', icon: 'clock', to: () => href.sessions() },
  { name: 'search', label: 'Search', icon: 'search', to: href.search },
  { name: 'archive', label: 'Archive', icon: 'archive', to: href.archive },
  { name: 'settings', label: 'Settings', icon: 'sliders', to: href.settings },
];

export function Shell() {
  const { db } = useApp();
  const route = useRoute();
  const [creating, setCreating] = useState(false);
  const workspaces = listWorkspaces(db, { sortBy: 'last_used' });

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">
        <div className="brand">
          <Icon name="leaf" size={20} />
          <span>TabGarden</span>
        </div>
        <nav aria-label="Main">
          <ul className="nav-list">
            {NAV.map((item) => (
              <li key={item.name}>
                <a className="nav-link" href={item.to()} aria-current={route.name === item.name ? 'page' : undefined}>
                  <Icon name={item.icon} />
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Workspaces" className="ws-nav">
          <h2 className="side-title">Workspaces</h2>
          {workspaces.length === 0 ? (
            <p className="muted small">None yet.</p>
          ) : (
            <ul className="nav-list">
              {workspaces.map((w) => (
                <li key={w.id}>
                  <a
                    className="nav-link"
                    href={href.workspace(w.id)}
                    aria-current={route.name === 'workspace' && route.id === w.id ? 'page' : undefined}
                  >
                    <WorkspaceMark workspace={w} size={20} />
                    <span className="nav-name">{w.name}</span>
                    <span className="nav-count">{tabCount(db, w.id)}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" icon="plus" onClick={() => setCreating(true)}>
            Create a workspace
          </Button>
        </nav>
      </aside>
      <main id="main" className="main" tabIndex={-1}>
        <div className="main-inner">
          {route.name === 'garden' && <GardenPage />}
          {route.name === 'workspace' && <WorkspacePage key={route.id} id={route.id} />}
          {route.name === 'sessions' && <SessionsPage workspaceId={route.workspaceId} />}
          {route.name === 'search' && <SearchPage />}
          {route.name === 'archive' && <ArchivePage />}
          {route.name === 'settings' && <SettingsPage />}
        </div>
      </main>
      {creating && <WorkspaceFormDialog onClose={() => setCreating(false)} onSaved={(w) => navigate(href.workspace(w.id))} />}
    </div>
  );
}
