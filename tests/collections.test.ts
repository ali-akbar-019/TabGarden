import { describe, expect, it } from 'vitest';
import { FakeBrowserAdapter } from '@/browser/fake-adapter';
import { Garden } from '@/core/garden';
import {
  createCollection,
  getAllWorkspaceTabs,
  getCollections,
  getTabs,
  placeTab,
  reorderCollection,
  saveTabs,
  togglePin,
} from '@/core/tab-manager';
import { createWorkspace } from '@/core/workspace-manager';
import { MemoryStorageArea } from '@/storage/storage-area';
import { StorageManager } from '@/storage/storage-manager';
import { dbWith, live } from './helpers/factories';

function seeded() {
  const db = dbWith('A', 'B');
  const [a, b] = [db.workspaces[0]!.id, db.workspaces[1]!.id];
  saveTabs(db, a, ['1', '2', '3', '4'].map((n, i) => live(`https://${n}.example/`, i)));
  return { db, a, b };
}
const urls = (db: ReturnType<typeof dbWith>, ws: string, col: string | null = null) => getTabs(db, ws, col).map((t) => t.url.slice(8, 9));

describe('placeTab', () => {
  it('moves a tab into a collection at the end by default', () => {
    const { db, a } = seeded();
    const col = createCollection(db, a, 'Reading');
    const [t1, t2] = getTabs(db, a);
    placeTab(db, t1!.id, col.id);
    placeTab(db, t2!.id, col.id);
    expect(urls(db, a, col.id)).toEqual(['1', '2']);
    expect(urls(db, a)).toEqual(['3', '4']);
  });

  it('inserts at a chosen index and renumbers both groups', () => {
    const { db, a } = seeded();
    const col = createCollection(db, a, 'Reading');
    const [t1, t2, t3] = getTabs(db, a);
    placeTab(db, t1!.id, col.id);
    placeTab(db, t2!.id, col.id);
    placeTab(db, t3!.id, col.id, 0);
    expect(urls(db, a, col.id)).toEqual(['3', '1', '2']);
    expect(getTabs(db, a, col.id).map((t) => t.position)).toEqual([0, 1, 2]);
    expect(getTabs(db, a).map((t) => t.position)).toEqual([0]);
  });

  it('reorders inside the same group and sends a tab back to the workspace root', () => {
    const { db, a } = seeded();
    const col = createCollection(db, a, 'Reading');
    const first = getTabs(db, a)[0]!;
    placeTab(db, first.id, null, Infinity);
    expect(urls(db, a)).toEqual(['2', '3', '4', '1']);
    placeTab(db, first.id, col.id);
    placeTab(db, first.id, null, 0);
    expect(urls(db, a)).toEqual(['1', '2', '3', '4']);
    expect(urls(db, a, col.id)).toEqual([]);
  });

  it('refuses a collection from another workspace and changes nothing', () => {
    const { db, a, b } = seeded();
    const other = createCollection(db, b, 'Other');
    expect(() => placeTab(db, getTabs(db, a)[0]!.id, other.id)).toThrow(/one workspace/);
    expect(urls(db, a)).toEqual(['1', '2', '3', '4']);
  });
});

describe('collection order', () => {
  it('reorders collections and keeps positions contiguous', () => {
    const { db, a } = seeded();
    const [x, y, z] = ['X', 'Y', 'Z'].map((n) => createCollection(db, a, n));
    reorderCollection(db, z!.id, 0);
    expect(getCollections(db, a).map((c) => c.name)).toEqual(['Z', 'X', 'Y']);
    reorderCollection(db, x!.id, 99);
    expect(getCollections(db, a).map((c) => c.name)).toEqual(['Z', 'Y', 'X']);
    expect(getCollections(db, a).map((c) => c.position)).toEqual([0, 1, 2]);
    void y;
  });

  it('lists tabs root first, then each collection in collection order', () => {
    const { db, a } = seeded();
    const first = createCollection(db, a, 'First');
    const second = createCollection(db, a, 'Second');
    const [t1, t2, t3] = getTabs(db, a);
    placeTab(db, t1!.id, second.id);
    placeTab(db, t2!.id, first.id);
    placeTab(db, t3!.id, first.id);
    expect(getAllWorkspaceTabs(db, a).map((t) => t.url.slice(8, 9))).toEqual(['4', '2', '3', '1']);
    reorderCollection(db, second.id, 0);
    expect(getAllWorkspaceTabs(db, a).map((t) => t.url.slice(8, 9))).toEqual(['4', '1', '2', '3']);
  });

  it('keeps pinned state when a tab changes collection', () => {
    const { db, a } = seeded();
    const col = createCollection(db, a, 'Reading');
    const tab = getTabs(db, a)[0]!;
    togglePin(db, tab.id);
    placeTab(db, tab.id, col.id);
    expect(tab.is_pinned).toBe(true);
    expect(tab.collection_id).toBe(col.id);
  });
});

describe('restore order with collections', () => {
  it('opens the workspace root first, then collections in order', async () => {
    const storage = new StorageManager(new MemoryStorageArea());
    const browser = new FakeBrowserAdapter(['1', '2', '3'].map((n) => ({ url: `https://${n}.example/` })));
    const garden = new Garden(storage, browser);
    const id = await storage.transaction((db) => createWorkspace(db, { name: 'Research' }).id);
    await garden.saveCurrentTabs(id);
    await storage.transaction((db) => {
      const col = createCollection(db, id, 'Later');
      placeTab(db, getTabs(db, id)[0]!.id, col.id);
    });
    const plan = await garden.planWorkspaceRestore(id, { target: 'new-window' });
    expect(plan.toOpen.map((t) => t.url.slice(8, 9))).toEqual(['2', '3', '1']);
  });
});
