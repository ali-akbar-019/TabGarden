import { describe, expect, it } from 'vitest';
import {
  addTab,
  createCollection,
  deleteCollection,
  getPinnedTabs,
  getTabs,
  moveTabToCollection,
  moveTabToWorkspace,
  removeTab,
  reorderTab,
  saveTabs,
  togglePin,
} from '@/core/tab-manager';
import { dbWith, live } from './helpers/factories';

const urls = (db: ReturnType<typeof dbWith>, ws: string, col: string | null = null) =>
  getTabs(db, ws, col).map((t) => t.url);

describe('saveTabs', () => {
  it('keeps window order and reports pages it cannot save', () => {
    const db = dbWith('A');
    const id = db.workspaces[0]!.id;
    const result = saveTabs(db, id, [
      live('https://b.example/', 2),
      live('chrome://extensions', 0),
      live('https://a.example/', 1),
      live('nonsense', 3),
    ]);
    expect(result.saved.map((t) => t.url)).toEqual(['https://a.example/', 'https://b.example/']);
    expect(result.skipped.map((s) => s.reason)).toEqual(['internal', 'invalid']);
    expect(urls(db, id)).toEqual(['https://a.example/', 'https://b.example/']);
  });

  it('skips duplicates by default and allows them on request', () => {
    const db = dbWith('A');
    const id = db.workspaces[0]!.id;
    saveTabs(db, id, [live('https://a.example/', 0)]);
    const again = saveTabs(db, id, [live('https://a.example/', 0), live('https://a.example/', 1)]);
    expect(again.saved).toHaveLength(0);
    expect(again.skipped.map((s) => s.reason)).toEqual(['duplicate', 'duplicate']);
    const forced = saveTabs(db, id, [live('https://a.example/', 0)], { allowDuplicates: true });
    expect(forced.saved).toHaveLength(1);
  });

  it('appends after existing tabs', () => {
    const db = dbWith('A');
    const id = db.workspaces[0]!.id;
    saveTabs(db, id, [live('https://a.example/', 0)]);
    saveTabs(db, id, [live('https://b.example/', 0)]);
    expect(getTabs(db, id).map((t) => t.position)).toEqual([0, 1]);
  });
});

describe('addTab', () => {
  it('validates address and duplicates', () => {
    const db = dbWith('A');
    const id = db.workspaces[0]!.id;
    expect(() => addTab(db, id, { url: 'hello' })).toThrow(/web address/);
    expect(() => addTab(db, id, { url: 'chrome://settings' })).toThrow(/http or https/);
    addTab(db, id, { url: 'https://react.dev/', title: 'React' });
    expect(() => addTab(db, id, { url: 'https://react.dev/' })).toThrow(/already saved/);
  });
});

describe('ordering, pinning and removal', () => {
  function three() {
    const db = dbWith('A');
    const id = db.workspaces[0]!.id;
    saveTabs(db, id, ['a', 'b', 'c'].map((n, i) => live(`https://${n}.example/`, i)));
    return { db, id };
  }

  it('reorders and renumbers', () => {
    const { db, id } = three();
    const c = getTabs(db, id)[2]!;
    reorderTab(db, c.id, 0);
    expect(urls(db, id)).toEqual(['https://c.example/', 'https://a.example/', 'https://b.example/']);
    reorderTab(db, c.id, 99);
    expect(urls(db, id)).toEqual(['https://a.example/', 'https://b.example/', 'https://c.example/']);
    expect(getTabs(db, id).map((t) => t.position)).toEqual([0, 1, 2]);
  });

  it('pins and unpins', () => {
    const { db, id } = three();
    const b = getTabs(db, id)[1]!;
    togglePin(db, b.id);
    expect(getPinnedTabs(db, id).map((t) => t.url)).toEqual(['https://b.example/']);
    togglePin(db, b.id);
    expect(getPinnedTabs(db, id)).toHaveLength(0);
  });

  it('removes a saved tab and closes the gap', () => {
    const { db, id } = three();
    removeTab(db, getTabs(db, id)[0]!.id);
    expect(urls(db, id)).toEqual(['https://b.example/', 'https://c.example/']);
    expect(getTabs(db, id).map((t) => t.position)).toEqual([0, 1]);
  });
});

describe('moving tabs', () => {
  it('moves a tab to another workspace at the end and renumbers the source', () => {
    const db = dbWith('A', 'B');
    const [a, b] = [db.workspaces[0]!.id, db.workspaces[1]!.id];
    saveTabs(db, a, [live('https://1.example/', 0), live('https://2.example/', 1)]);
    saveTabs(db, b, [live('https://x.example/', 0)]);
    moveTabToWorkspace(db, getTabs(db, a)[0]!.id, b);
    expect(urls(db, a)).toEqual(['https://2.example/']);
    expect(urls(db, b)).toEqual(['https://x.example/', 'https://1.example/']);
    expect(getTabs(db, a).map((t) => t.position)).toEqual([0]);
  });

  it('refuses to move onto a duplicate', () => {
    const db = dbWith('A', 'B');
    const [a, b] = [db.workspaces[0]!.id, db.workspaces[1]!.id];
    saveTabs(db, a, [live('https://1.example/', 0)]);
    saveTabs(db, b, [live('https://1.example/', 0)]);
    expect(() => moveTabToWorkspace(db, getTabs(db, a)[0]!.id, b)).toThrow(/already saved in B/);
    expect(db.tabs).toHaveLength(2);
  });
});

describe('collections', () => {
  it('groups tabs and returns them to the root when the collection is deleted', () => {
    const db = dbWith('A');
    const id = db.workspaces[0]!.id;
    saveTabs(db, id, ['a', 'b', 'c'].map((n, i) => live(`https://${n}.example/`, i)));
    const col = createCollection(db, id, 'Reading');
    const [a, b] = getTabs(db, id);
    moveTabToCollection(db, a!.id, col.id);
    moveTabToCollection(db, b!.id, col.id);
    expect(urls(db, id)).toEqual(['https://c.example/']);
    expect(urls(db, id, col.id)).toEqual(['https://a.example/', 'https://b.example/']);

    expect(deleteCollection(db, col.id)).toBe(2);
    expect(db.tabs).toHaveLength(3);
    expect(urls(db, id)).toEqual(['https://c.example/', 'https://a.example/', 'https://b.example/']);
  });

  it('rejects a collection from another workspace', () => {
    const db = dbWith('A', 'B');
    const [a, b] = [db.workspaces[0]!.id, db.workspaces[1]!.id];
    saveTabs(db, a, [live('https://1.example/', 0)]);
    const col = createCollection(db, b, 'Other');
    expect(() => moveTabToCollection(db, getTabs(db, a)[0]!.id, col.id)).toThrow(/one workspace/);
  });
});
