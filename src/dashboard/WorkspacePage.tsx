import { useState, type DragEvent } from 'react';
import { listSnapshots } from '@/core/session-manager';
import {
  createCollection,
  deleteCollection,
  getAllWorkspaceTabs,
  getCollections,
  placeTab,
  removeTab,
  renameCollection,
  renameTab,
  reorderCollection,
  reorderTab,
  togglePin,
  type SkippedTab,
} from '@/core/tab-manager';
import { unarchiveWorkspace } from '@/core/workspace-manager';
import type { SavedTab, TabCollection } from '@/types/models';
import { useApp } from '@/ui/app-context';
import { Button, ConfirmDialog, EmptyState, Menu, PageHeader, TextPromptDialog, WorkspaceMark } from '@/ui/components';
import { formatDate, plural, relativeTime } from '@/ui/format';
import { href, navigate } from '@/ui/route';
import emptyArt from '@/assets/empty-workspace.svg';
import { AddTabDialog, MoveTabDialog, MoveToCollectionDialog, RestoreDialog, SaveResultDialog, SnapshotDialog } from './dialogs';
import { TabRow } from './TabRow';
import { useWorkspaceActions } from './useWorkspaceActions';

type Overlay =
  | { kind: 'add' }
  | { kind: 'restore' }
  | { kind: 'snapshot' }
  | { kind: 'move'; tab: SavedTab }
  | { kind: 'collect'; tab: SavedTab }
  | { kind: 'rename'; tab: SavedTab }
  | { kind: 'remove'; tab: SavedTab }
  | { kind: 'saved'; saved: number; skipped: SkippedTab[] }
  | { kind: 'newCollection' }
  | { kind: 'renameCollection'; collection: TabCollection }
  | { kind: 'deleteCollection'; collection: TabCollection }
  | null;

export function WorkspacePage({ id }: { id: string }) {
  const { db, garden, attempt, mutate, liveTabs, toast } = useApp();
  const actions = useWorkspaceActions({ afterDelete: () => navigate(href.garden()), afterArchive: () => navigate(href.garden()) });
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [saving, setSaving] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const workspace = db.workspaces.find((w) => w.id === id);

  if (!workspace) {
    return (
      <EmptyState title="This workspace no longer exists" action={<a href={href.garden()}>Back to My Garden</a>}>
        It may have been deleted. Your other workspaces are still in your garden.
      </EmptyState>
    );
  }

  const collections = getCollections(db, id);
  const all = getAllWorkspaceTabs(db, id);
  const pinned = all.filter((t) => t.is_pinned);
  const unpinned = all.filter((t) => !t.is_pinned);
  const rootTabs = unpinned.filter((t) => t.collection_id === null);
  const snapshots = listSnapshots(db, id);
  const openUrls = new Set((liveTabs ?? []).map((t) => t.url));
  const collectionName = (cid: string | null) => collections.find((c) => c.id === cid)?.name;
  const editable = !workspace.is_archived;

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

  // ---- drag and drop (the tab menu offers the same moves for keyboard users) ----

  const dragged = dragId ? db.tabs.find((t) => t.id === dragId) : undefined;
  const allowDrop = (key: string) => (event: DragEvent) => {
    if (!dragged) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    setOverKey(key);
  };
  const leave = (key: string) => () => setOverKey((current) => (current === key ? null : current));
  const finish = () => {
    setDragId(null);
    setOverKey(null);
  };
  const dropOnTab = (target: SavedTab) => (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const tab = dragged;
    finish();
    if (tab && tab.id !== target.id) void mutate((d) => placeTab(d, tab.id, target.collection_id, target.position));
  };
  const dropOnZone = (collectionId: string | null) => (event: DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const tab = dragged;
    finish();
    if (tab) void mutate((d) => placeTab(d, tab.id, collectionId));
  };

  const rows = (list: SavedTab[], showCollection = false) => (
    <ul className="tab-list">
      {list.map((tab, index) => (
        <TabRow
          key={tab.id}
          tab={tab}
          isOpen={openUrls.has(tab.url)}
          collectionName={showCollection ? collectionName(tab.collection_id) : undefined}
          onOpen={() => void open(tab)}
          onTogglePin={() => void mutate((d) => togglePin(d, tab.id))}
          drag={
            editable
              ? {
                  dragging: dragId === tab.id,
                  over: overKey === tab.id && dragId !== tab.id,
                  onDragStart: () => setDragId(tab.id),
                  onDragEnd: finish,
                  onDragOver: allowDrop(tab.id),
                  onDragLeave: leave(tab.id),
                  onDrop: dropOnTab(tab),
                }
              : undefined
          }
          menu={[
            { label: 'Rename', icon: 'edit', onSelect: () => setOverlay({ kind: 'rename', tab }) },
            {
              label: 'Move to collection',
              icon: 'folder',
              hidden: collections.length === 0 && tab.collection_id === null,
              onSelect: () => setOverlay({ kind: 'collect', tab }),
            },
            { label: 'Move to another workspace', icon: 'arrow', onSelect: () => setOverlay({ kind: 'move', tab }) },
            { label: 'Move up', icon: 'up', hidden: index === 0, onSelect: () => move(list, tab, -1) },
            { label: 'Move down', icon: 'down', hidden: index === list.length - 1, onSelect: () => move(list, tab, 1) },
            { label: 'Remove from workspace', icon: 'trash', danger: true, onSelect: () => setOverlay({ kind: 'remove', tab }) },
          ]}
        />
      ))}
    </ul>
  );

  const zone = (cid: string | null, children: React.ReactNode) => {
    const key = `zone:${cid ?? 'root'}`;
    return (
      <div
        className={`drop-zone ${overKey === key ? 'is-over' : ''}`.trim()}
        onDragOver={editable ? allowDrop(key) : undefined}
        onDragLeave={editable ? leave(key) : undefined}
        onDrop={editable ? dropOnZone(cid) : undefined}
      >
        {children}
      </div>
    );
  };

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
            {editable && (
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
        {plural(all.length, 'saved tab')}
        {collections.length > 0 && `, ${plural(collections.length, 'collection')}`}. Created {formatDate(workspace.created_at)}. Last used{' '}
        {relativeTime(workspace.last_used_at)}.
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
          {rows(pinned, true)}
        </section>
      )}

      <section aria-labelledby="tabs-heading">
        <div className="section-bar">
          <h2 id="tabs-heading" className="section-title">
            Saved tabs
          </h2>
          {editable && (
            <div className="row">
              <Button icon="folder" onClick={() => setOverlay({ kind: 'newCollection' })}>
                New collection
              </Button>
              <Button icon="plus" onClick={() => setOverlay({ kind: 'add' })}>
                Add tab
              </Button>
            </div>
          )}
        </div>
        {all.length === 0 ? (
          <EmptyState
            title="Nothing here yet"
            art={emptyArt}
            action={
              editable && (
                <Button variant="primary" loading={saving} onClick={() => void save()}>
                  Save current tabs
                </Button>
              )
            }
          >
            Save the tabs open in this window, or add a single page by its address.
          </EmptyState>
        ) : (
          zone(
            null,
            rootTabs.length > 0 ? (
              rows(rootTabs)
            ) : (
              <p className="muted drop-hint">
                {pinned.length === all.length
                  ? 'All saved tabs are pinned.'
                  : 'No tabs outside collections. Drag a tab here to take it out of a collection.'}
              </p>
            ),
          )
        )}
      </section>

      {collections.map((collection, index) => {
        const members = unpinned.filter((t) => t.collection_id === collection.id);
        const total = all.filter((t) => t.collection_id === collection.id).length;
        return (
          <section key={collection.id} aria-labelledby={`col-${collection.id}`}>
            <div className="section-bar">
              <h2 id={`col-${collection.id}`} className="section-title">
                {collection.name} <span className="muted small">{plural(total, 'tab')}</span>
              </h2>
              {editable && (
                <Menu
                  label={`More actions for collection ${collection.name}`}
                  items={[
                    { label: 'Rename', icon: 'edit', onSelect: () => setOverlay({ kind: 'renameCollection', collection }) },
                    { label: 'Move up', icon: 'up', hidden: index === 0, onSelect: () => void mutate((d) => reorderCollection(d, collection.id, index - 1)) },
                    {
                      label: 'Move down',
                      icon: 'down',
                      hidden: index === collections.length - 1,
                      onSelect: () => void mutate((d) => reorderCollection(d, collection.id, index + 1)),
                    },
                    { label: 'Delete collection', icon: 'trash', danger: true, onSelect: () => setOverlay({ kind: 'deleteCollection', collection }) },
                  ]}
                />
              )}
            </div>
            {zone(
              collection.id,
              members.length > 0 ? (
                rows(members)
              ) : (
                <p className="muted drop-hint">
                  {total > 0 ? 'Its tabs are pinned above.' : 'Drag tabs here, or choose Move to collection from a tab menu.'}
                </p>
              ),
            )}
          </section>
        );
      })}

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
      {overlay?.kind === 'collect' && <MoveToCollectionDialog tab={overlay.tab} onClose={() => setOverlay(null)} />}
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
      {overlay?.kind === 'newCollection' && (
        <TextPromptDialog
          title="New collection"
          label="Name"
          initial=""
          confirmLabel="Create collection"
          onClose={() => setOverlay(null)}
          onSubmit={async (name) => (await mutate((d) => createCollection(d, id, name), 'Collection created.')).ok}
        />
      )}
      {overlay?.kind === 'renameCollection' && (
        <TextPromptDialog
          title="Rename collection"
          label="Name"
          initial={overlay.collection.name}
          confirmLabel="Save name"
          onClose={() => setOverlay(null)}
          onSubmit={async (name) => (await mutate((d) => renameCollection(d, overlay.collection.id, name), 'Collection renamed.')).ok}
        />
      )}
      {overlay?.kind === 'deleteCollection' && (
        <ConfirmDialog
          title={`Delete ${overlay.collection.name}?`}
          confirmLabel="Delete collection"
          danger
          onClose={() => setOverlay(null)}
          onConfirm={async () => (await mutate((d) => deleteCollection(d, overlay.collection.id), 'Collection deleted. Its tabs are back in the workspace.')).ok}
        >
          <p>The collection is removed, but its tabs are not. They move back to the main list of {workspace.name}.</p>
        </ConfirmDialog>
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
