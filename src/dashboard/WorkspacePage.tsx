import { useState } from 'react';
import { getAllWorkspaceTabs, removeTab, reorderTab, togglePin, type SkippedTab } from '@/core/tab-manager';
import { listSnapshots } from '@/core/session-manager';
import { unarchiveWorkspace } from '@/core/workspace-manager';
import type { SavedTab } from '@/types/models';
import { useApp } from '@/ui/app-context';
import { Button, ConfirmDialog, EmptyState, Menu, PageHeader, TextPromptDialog, WorkspaceMark } from '@/ui/components';
import { formatDate, plural, relativeTime } from '@/ui/format';
import { href } from '@/ui/route';
import { renameTab } from '@/core/tab-manager';
import { AddTabDialog, MoveTabDialog, RestoreDialog, SaveResultDialog, SnapshotDialog } from './dialogs';
import { TabRow } from './TabRow';
import { useWorkspaceActions } from './useWorkspaceActions';
import { navigate } from '@/ui/route';

type Overlay =
  | { kind: 'add' }
  | { kind: 'restore' }
  | { kind: 'snapshot' }
  | { kind: 'move'; tab: SavedTab }
  | { kind: 'rename'; tab: SavedTab }
  | { kind: 'remove'; tab: SavedTab }
  | { kind: 'saved'; saved: number; skipped: SkippedTab[] }
  | null;

export function WorkspacePage({ id }: { id: string }) {
  const { db, garden, attempt, mutate, liveTabs, toast } = useApp();
  const actions = useWorkspaceActions({ afterDelete: () => navigate(href.garden()), afterArchive: () => navigate(href.garden()) });
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [saving, setSaving] = useState(false);
  const workspace = db.workspaces.find((w) => w.id === id);

  if (!workspace) {
    return (
      <EmptyState title="This workspace no longer exists" action={<a href={href.garden()}>Back to My Garden</a>}>
        It may have been deleted. Your other workspaces are still in your garden.
      </EmptyState>
    );
  }

  const all = getAllWorkspaceTabs(db, id);
  const pinned = all.filter((t) => t.is_pinned);
  const rest = all.filter((t) => !t.is_pinned);
  const snapshots = listSnapshots(db, id);
  const openUrls = new Set((liveTabs ?? []).map((t) => t.url));

  const save = async () => {
    setSaving(true);
    const result = await attempt(() => garden.saveCurrentTabs(id));
    setSaving(false);
    if (result.ok) setOverlay({ kind: 'saved', saved: result.value.saved.length, skipped: result.value.skipped });
  };

  const open = async (tab: SavedTab) => {
    const result = await attempt(() => garden.openSavedTab(tab.id));
    if (result.ok && result.value === 'focused') toast('info', 'That tab is already open. Switched to it.');
  };

  const move = (list: SavedTab[], tab: SavedTab, step: -1 | 1) => {
    const neighbor = list[list.indexOf(tab) + step];
    if (neighbor && neighbor.collection_id === tab.collection_id) void mutate((d) => reorderTab(d, tab.id, neighbor.position));
  };

  const rows = (list: SavedTab[]) => (
    <ul className="tab-list">
      {list.map((tab, index) => (
        <TabRow
          key={tab.id}
          tab={tab}
          isOpen={openUrls.has(tab.url)}
          onOpen={() => void open(tab)}
          onTogglePin={() => void mutate((d) => togglePin(d, tab.id))}
          menu={[
            { label: 'Rename', icon: 'edit', onSelect: () => setOverlay({ kind: 'rename', tab }) },
            { label: 'Move to another workspace', icon: 'arrow', onSelect: () => setOverlay({ kind: 'move', tab }) },
            { label: 'Move up', icon: 'up', hidden: index === 0, onSelect: () => move(list, tab, -1) },
            { label: 'Move down', icon: 'down', hidden: index === list.length - 1, onSelect: () => move(list, tab, 1) },
            { label: 'Remove from workspace', icon: 'trash', danger: true, onSelect: () => setOverlay({ kind: 'remove', tab }) },
          ]}
        />
      ))}
    </ul>
  );

  return (
    <>
      <PageHeader
        title={
          <span className="title-with-mark">
            <WorkspaceMark workspace={workspace} size={36} />
            {workspace.name}
          </span>
        }
        subtitle={workspace.description || undefined}
        actions={
          <>
            {!workspace.is_archived && (
              <Button variant="primary" loading={saving} onClick={() => void save()}>
                Save current tabs
              </Button>
            )}
            <Button icon="restore" disabled={all.length === 0 || workspace.is_archived} onClick={() => setOverlay({ kind: 'restore' })}>
              Restore workspace
            </Button>
            <Menu label={`More actions for ${workspace.name}`} items={actions.menuFor(workspace)} />
          </>
        }
      />
      <p className="muted small meta-line">
        {plural(all.length, 'saved tab')}. Created {formatDate(workspace.created_at)}. Last used {relativeTime(workspace.last_used_at)}.
      </p>

      {workspace.is_archived && (
        <div className="notice notice-warning row-between">
          <span>This workspace is archived. Return it to your garden to save or restore tabs.</span>
          <Button onClick={() => void mutate((d) => unarchiveWorkspace(d, id), `${workspace.name} is back in your garden.`)}>Return to garden</Button>
        </div>
      )}

      {pinned.length > 0 && (
        <section aria-labelledby="pinned-heading">
          <h2 id="pinned-heading" className="section-title">
            Pinned tabs
          </h2>
          {rows(pinned)}
        </section>
      )}

      <section aria-labelledby="tabs-heading">
        <div className="section-bar">
          <h2 id="tabs-heading" className="section-title">
            Saved tabs
          </h2>
          {!workspace.is_archived && (
            <Button icon="plus" onClick={() => setOverlay({ kind: 'add' })}>
              Add tab
            </Button>
          )}
        </div>
        {all.length === 0 ? (
          <EmptyState
            title="Nothing here yet"
            action={
              !workspace.is_archived && (
                <Button variant="primary" loading={saving} onClick={() => void save()}>
                  Save current tabs
                </Button>
              )
            }
          >
            Save the tabs open in this window, or add a single page by its address.
          </EmptyState>
        ) : rest.length > 0 ? (
          rows(rest)
        ) : (
          <p className="muted">All saved tabs are pinned.</p>
        )}
      </section>

      <section aria-labelledby="snaps-heading">
        <div className="section-bar">
          <h2 id="snaps-heading" className="section-title">
            Snapshots
          </h2>
          <div className="row">
            <Button icon="camera" onClick={() => setOverlay({ kind: 'snapshot' })}>
              Save snapshot
            </Button>
            {snapshots.length > 0 && <a href={href.sessions(id)}>View {plural(snapshots.length, 'snapshot')}</a>}
          </div>
        </div>
        {snapshots.length === 0 && <p className="muted">No snapshots for this workspace yet.</p>}
      </section>

      {overlay?.kind === 'add' && <AddTabDialog workspaceId={id} onClose={() => setOverlay(null)} />}
      {overlay?.kind === 'restore' && <RestoreDialog kind="workspace" id={id} title={workspace.name} onClose={() => setOverlay(null)} />}
      {overlay?.kind === 'snapshot' && <SnapshotDialog defaultWorkspaceId={id} onClose={() => setOverlay(null)} />}
      {overlay?.kind === 'move' && <MoveTabDialog tab={overlay.tab} onClose={() => setOverlay(null)} />}
      {overlay?.kind === 'saved' && <SaveResultDialog saved={overlay.saved} skipped={overlay.skipped} workspaceName={workspace.name} onClose={() => setOverlay(null)} />}
      {overlay?.kind === 'rename' && (
        <TextPromptDialog
          title="Rename tab"
          label="Title"
          initial={overlay.tab.title}
          confirmLabel="Save title"
          onClose={() => setOverlay(null)}
          onSubmit={async (title) => (await mutate((d) => renameTab(d, overlay.tab.id, title), 'Tab renamed.')).ok}
        />
      )}
      {overlay?.kind === 'remove' && (
        <ConfirmDialog
          title="Remove this tab?"
          confirmLabel="Remove tab"
          danger
          onClose={() => setOverlay(null)}
          onConfirm={async () => (await mutate((d) => removeTab(d, overlay.tab.id), 'Tab removed from the workspace.')).ok}
        >
          <p className="clip">{overlay.tab.title}</p>
          <p className="muted">This removes the saved copy only. If the page is open in your browser, it stays open.</p>
        </ConfirmDialog>
      )}
      {actions.dialog}
    </>
  );
}
