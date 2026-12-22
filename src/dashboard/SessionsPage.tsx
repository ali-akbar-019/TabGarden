import { useState } from 'react';
import { deleteSnapshot, listSnapshots, renameSnapshot } from '@/core/session-manager';
import type { SessionSnapshot } from '@/types/models';
import { useApp } from '@/ui/app-context';
import { Button, ConfirmDialog, EmptyState, PageHeader, TextPromptDialog } from '@/ui/components';
import { formatDateTime, plural } from '@/ui/format';
import { getDomain } from '@/lib/url';
import { href, navigate } from '@/ui/route';
import { RestoreDialog, SnapshotDialog } from './dialogs';

type Overlay =
  | { kind: 'snapshot' }
  | { kind: 'restore'; snapshot: SessionSnapshot }
  | { kind: 'rename'; snapshot: SessionSnapshot }
  | { kind: 'delete'; snapshot: SessionSnapshot }
  | null;

export function SessionsPage({ workspaceId }: { workspaceId: string | null }) {
  const { db, mutate } = useApp();
  const [overlay, setOverlay] = useState<Overlay>(null);
  const snapshots = listSnapshots(db, workspaceId ?? undefined);
  const nameOf = (s: SessionSnapshot) => db.workspaces.find((w) => w.id === s.workspace_id);

  return (
    <>
      <PageHeader
        title="Sessions"
        subtitle="Snapshots of whole browser windows. Restore one to bring every page back, in order."
        actions={
          <Button variant="primary" icon="camera" onClick={() => setOverlay({ kind: 'snapshot' })}>
            Save snapshot
          </Button>
        }
      />

      <div className="row">
        <label className="inline-label">
          Show
          <select
            className="input input-auto"
            value={workspaceId ?? ''}
            onChange={(e) => navigate(href.sessions(e.target.value || undefined))}
          >
            <option value="">All workspaces</option>
            {db.workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {snapshots.length === 0 ? (
        <EmptyState
          title="No saved sessions"
          action={
            <Button variant="primary" icon="camera" onClick={() => setOverlay({ kind: 'snapshot' })}>
              Save snapshot
            </Button>
          }
        >
          {workspaceId ? 'This workspace has no snapshots yet.' : 'Save a snapshot of this window and it will show up here.'}
        </EmptyState>
      ) : (
        <ul className="row-list">
          {snapshots.map((s) => {
            const workspace = nameOf(s);
            return (
              <li key={s.id} className="row-item row-item-column">
                <div className="row-between">
                  <div>
                    <strong>{s.name}</strong>
                    <p className="muted small">
                      {workspace ? <a href={href.workspace(workspace.id)}>{workspace.name}</a> : 'No workspace'}, {plural(s.tabs.length, 'tab')},{' '}
                      {formatDateTime(s.created_at)}
                    </p>
                  </div>
                  <div className="row">
                    <Button icon="restore" variant="primary" onClick={() => setOverlay({ kind: 'restore', snapshot: s })}>
                      Restore session
                    </Button>
                    <Button onClick={() => setOverlay({ kind: 'rename', snapshot: s })}>Rename</Button>
                    <Button variant="ghost" icon="trash" onClick={() => setOverlay({ kind: 'delete', snapshot: s })} aria-label={`Delete ${s.name}`}>
                      Delete
                    </Button>
                  </div>
                </div>
                <details>
                  <summary>Show tabs</summary>
                  <ol className="snap-tabs">
                    {s.tabs.map((t, i) => (
                      <li key={`${t.url}-${i}`}>
                        <span className="clip">{t.title}</span>
                        <span className="mono muted small">{getDomain(t.url)}</span>
                        {i === s.active_tab_index && <span className="badge">Active</span>}
                      </li>
                    ))}
                  </ol>
                </details>
              </li>
            );
          })}
        </ul>
      )}

      {overlay?.kind === 'snapshot' && <SnapshotDialog defaultWorkspaceId={workspaceId} onClose={() => setOverlay(null)} />}
      {overlay?.kind === 'restore' && <RestoreDialog kind="snapshot" id={overlay.snapshot.id} title={overlay.snapshot.name} onClose={() => setOverlay(null)} />}
      {overlay?.kind === 'rename' && (
        <TextPromptDialog
          title="Rename snapshot"
          label="Name"
          initial={overlay.snapshot.name}
          confirmLabel="Save name"
          onClose={() => setOverlay(null)}
          onSubmit={async (name) => (await mutate((d) => renameSnapshot(d, overlay.snapshot.id, name), 'Snapshot renamed.')).ok}
        />
      )}
      {overlay?.kind === 'delete' && (
        <ConfirmDialog
          title={`Delete ${overlay.snapshot.name}?`}
          confirmLabel="Delete snapshot"
          danger
          onClose={() => setOverlay(null)}
          onConfirm={async () => (await mutate((d) => deleteSnapshot(d, overlay.snapshot.id), 'Snapshot deleted.')).ok}
        >
          <p>This removes the snapshot of {plural(overlay.snapshot.tabs.length, 'tab')} from TabGarden. Tabs open in your browser are not affected.</p>
        </ConfirmDialog>
      )}
    </>
  );
}
