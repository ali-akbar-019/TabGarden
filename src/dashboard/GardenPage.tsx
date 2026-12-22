import { useState } from 'react';
import { createFromSuggestions, listWorkspaces, recentWorkspaces, tabCount, type WorkspaceSort } from '@/core/workspace-manager';
import { listSnapshots } from '@/core/session-manager';
import { DEFAULT_WORKSPACE_SUGGESTIONS } from '@/types/models';
import { useApp } from '@/ui/app-context';
import { Button, EmptyState, PageHeader, WorkspaceMark } from '@/ui/components';
import { formatDateTime, greeting, plural, relativeTime } from '@/ui/format';
import { href, navigate } from '@/ui/route';
import { RestoreDialog, SaveResultDialog, WorkspaceFormDialog } from './dialogs';
import { useWorkspaceActions } from './useWorkspaceActions';
import { WorkspaceCard } from './WorkspaceCard';
import type { SkippedTab } from '@/core/tab-manager';

export function GardenPage() {
  const { db, liveTabs, liveError, garden, attempt, mutate } = useApp();
  const actions = useWorkspaceActions();
  const [creating, setCreating] = useState(false);
  const [sort, setSort] = useState<WorkspaceSort>('last_used');
  const [picked, setPicked] = useState<string[]>(DEFAULT_WORKSPACE_SUGGESTIONS.map((s) => s.name));
  const [quickTarget, setQuickTarget] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveResult, setSaveResult] = useState<{ saved: number; skipped: SkippedTab[]; name: string } | null>(null);
  const [restoring, setRestoring] = useState<{ id: string; title: string } | null>(null);

  const workspaces = listWorkspaces(db, { sortBy: sort });
  const recent = recentWorkspaces(db, 3);
  const current = recent[0];
  const sessions = listSnapshots(db).slice(0, 3);
  const target = quickTarget || workspaces[0]?.id || '';

  const quickSave = async () => {
    setSaving(true);
    const result = await attempt(() => garden.saveCurrentTabs(target));
    setSaving(false);
    if (result.ok) {
      setSaveResult({ saved: result.value.saved.length, skipped: result.value.skipped, name: db.workspaces.find((w) => w.id === target)?.name ?? 'workspace' });
    }
  };

  const menuFor = actions.menuFor;
  const cards = (list: typeof workspaces) => (
    <ul className="card-list">
      {list.map((w) => (
        <WorkspaceCard key={w.id} workspace={w} tabCount={tabCount(db, w.id)} menu={menuFor(w)} />
      ))}
    </ul>
  );

  return (
    <>
      <PageHeader
        title="My Garden"
        subtitle={current ? `${greeting()}. You last used ${current.name} ${relativeTime(current.last_used_at)}.` : `${greeting()}. Let's set up your first workspace.`}
        actions={
          <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
            Create workspace
          </Button>
        }
      />

      {db.workspaces.length === 0 && (
        <section className="panel" aria-labelledby="start-heading">
          <h2 id="start-heading">Start with a few workspaces</h2>
          <p className="muted">Pick the ones that fit, or start from scratch. You can change or delete them any time.</p>
          <ul className="suggest-list">
            {DEFAULT_WORKSPACE_SUGGESTIONS.map((s) => (
              <li key={s.name}>
                <label className="suggest">
                  <input
                    type="checkbox"
                    checked={picked.includes(s.name)}
                    onChange={(e) => setPicked((p) => (e.target.checked ? [...p, s.name] : p.filter((n) => n !== s.name)))}
                  />
                  <WorkspaceMark workspace={s} />
                  <span>
                    <strong>{s.name}</strong>
                    <span className="muted small block">{s.description}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="row">
            <Button
              variant="primary"
              disabled={picked.length === 0}
              onClick={() => void mutate((d) => createFromSuggestions(d, picked), 'Workspaces created.')}
            >
              Create {picked.length > 0 ? plural(picked.length, 'workspace') : 'workspaces'}
            </Button>
            <Button onClick={() => setCreating(true)}>Start from scratch</Button>
          </div>
        </section>
      )}

      <section className="panel" aria-labelledby="window-heading">
        <h2 id="window-heading">This window</h2>
        {liveError ? (
          <p className="notice notice-error" role="alert">
            {liveError}
          </p>
        ) : liveTabs === null ? (
          <p className="muted" role="status">
            Reading your open tabs
          </p>
        ) : (
          <>
            <p className="muted">
              {liveTabs.length === 0
                ? 'No other tabs are open in this window.'
                : `${plural(liveTabs.length, 'tab')} open in this window. These are live tabs, not saved yet.`}
            </p>
            {workspaces.length > 0 ? (
              <div className="row">
                <label className="sr-only" htmlFor="quick-target">
                  Save to workspace
                </label>
                <select id="quick-target" className="input input-auto" value={target} onChange={(e) => setQuickTarget(e.target.value)}>
                  {workspaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
                <Button variant="primary" loading={saving} disabled={liveTabs.length === 0} onClick={() => void quickSave()}>
                  Save current tabs
                </Button>
              </div>
            ) : (
              <p className="muted small">Create a workspace to save these tabs.</p>
            )}
          </>
        )}
      </section>

      {recent.length > 0 && (
        <section aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="section-title">
            Recent workspaces
          </h2>
          {cards(recent)}
        </section>
      )}

      {workspaces.length > 0 && (
        <section aria-labelledby="all-heading">
          <div className="section-bar">
            <h2 id="all-heading" className="section-title">
              All workspaces
            </h2>
            <label className="inline-label">
              Sort by
              <select className="input input-auto" value={sort} onChange={(e) => setSort(e.target.value as WorkspaceSort)}>
                <option value="last_used">Last used</option>
                <option value="name">Name</option>
                <option value="created">Date created</option>
              </select>
            </label>
          </div>
          {cards(workspaces)}
        </section>
      )}

      <section aria-labelledby="sessions-heading">
        <div className="section-bar">
          <h2 id="sessions-heading" className="section-title">
            Your saved sessions
          </h2>
          <a href={href.sessions()}>All sessions</a>
        </div>
        {sessions.length === 0 ? (
          <EmptyState title="Nothing here yet">Save a snapshot from the Sessions page to bring back a whole window later.</EmptyState>
        ) : (
          <ul className="row-list">
            {sessions.map((s) => (
              <li key={s.id} className="row-item">
                <div>
                  <strong>{s.name}</strong>
                  <p className="muted small">
                    {plural(s.tabs.length, 'tab')}, {formatDateTime(s.created_at)}
                  </p>
                </div>
                <Button icon="restore" onClick={() => setRestoring({ id: s.id, title: s.name })}>
                  Restore session
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {creating && <WorkspaceFormDialog onClose={() => setCreating(false)} onSaved={(w) => navigate(href.workspace(w.id))} />}
      {saveResult && <SaveResultDialog saved={saveResult.saved} skipped={saveResult.skipped} workspaceName={saveResult.name} onClose={() => setSaveResult(null)} />}
      {restoring && <RestoreDialog kind="snapshot" id={restoring.id} title={restoring.title} onClose={() => setRestoring(null)} />}
      {actions.dialog}
    </>
  );
}
