import { describe, expect, it } from 'vitest';
import { FakeBrowserAdapter } from '@/browser/fake-adapter';
import {
  createSnapshot,
  deleteSnapshot,
  executeRestore,
  listSnapshots,
  planRestore,
  renameSnapshot,
  snapshotSource,
} from '@/core/session-manager';
import { DEFAULT_SETTINGS } from '@/types/models';
import { dbWith, live } from './helpers/factories';

const settings = DEFAULT_SETTINGS;

describe('createSnapshot', () => {
  it('records order, URLs and the active tab', () => {
    const db = dbWith('A');
    const { snapshot } = createSnapshot(db, {
      workspaceId: db.workspaces[0]!.id,
      name: 'Morning',
      tabs: [
        live('https://c.example/', 2),
        live('https://a.example/', 0),
        live('https://b.example/', 1, { active: true }),
      ],
    });
    expect(snapshot.name).toBe('Morning');
    expect(snapshot.tabs.map((t) => t.url)).toEqual(['https://a.example/', 'https://b.example/', 'https://c.example/']);
    expect(snapshot.active_tab_index).toBe(1);
  });

  it('keeps the active index correct when earlier tabs are skipped', () => {
    const db = dbWith('A');
    const { snapshot, skipped } = createSnapshot(db, {
      workspaceId: null,
      tabs: [live('chrome://history', 0), live('https://a.example/', 1), live('https://b.example/', 2, { active: true })],
    });
    expect(snapshot.active_tab_index).toBe(1);
    expect(skipped).toHaveLength(1);
  });

  it('refuses to save an empty window', () => {
    const db = dbWith('A');
    expect(() => createSnapshot(db, { workspaceId: null, tabs: [live('about:blank', 0)] })).toThrow(/no pages/);
    expect(db.snapshots).toHaveLength(0);
  });

  it('keeps every snapshot by default and prunes only when the user sets a limit', () => {
    const db = dbWith('A');
    const id = db.workspaces[0]!.id;
    for (let i = 0; i < 5; i++) createSnapshot(db, { workspaceId: id, tabs: [live(`https://${i}.example/`, 0)] });
    expect(db.snapshots).toHaveLength(5);
    db.settings.snapshot_retention = 3;
    const { pruned, snapshot } = createSnapshot(db, { workspaceId: id, tabs: [live('https://new.example/', 0)] });
    expect(pruned).toBe(3);
    expect(db.snapshots).toHaveLength(3);
    expect(db.snapshots.some((s) => s.id === snapshot.id)).toBe(true);
  });

  it('renames, lists newest first, and deletes', () => {
    const db = dbWith('A');
    const id = db.workspaces[0]!.id;
    const first = createSnapshot(db, { workspaceId: id, tabs: [live('https://a.example/', 0)] }).snapshot;
    db.snapshots[0]!.created_at = '2026-01-01T00:00:00.000Z';
    const second = createSnapshot(db, { workspaceId: id, tabs: [live('https://b.example/', 0)] }).snapshot;
    expect(listSnapshots(db, id).map((s) => s.id)).toEqual([second.id, first.id]);
    expect(renameSnapshot(db, first.id, ' Before exams ').name).toBe('Before exams');
    deleteSnapshot(db, first.id);
    expect(db.snapshots).toHaveLength(1);
  });
});

describe('planRestore', () => {
  const source = {
    tabs: [
      { url: 'https://a.example/', title: 'A' },
      { url: 'https://b.example/', title: 'B' },
      { url: 'chrome://settings', title: 'Settings' },
    ],
    activeIndex: 1,
  };

  it('leaves already open tabs alone by default and reports skipped pages', () => {
    const plan = planRestore(source, settings, { target: 'current-window', openUrls: new Set(['https://a.example/']) });
    expect(plan.toOpen.map((t) => t.url)).toEqual(['https://b.example/']);
    expect(plan.alreadyOpen.map((t) => t.url)).toEqual(['https://a.example/']);
    expect(plan.skipped.map((s) => s.reason)).toEqual(['internal']);
    expect(plan.activeUrl).toBe('https://b.example/');
  });

  it('opens everything when asked, and in a new window', () => {
    const open = new Set(['https://a.example/']);
    expect(planRestore(source, settings, { target: 'current-window', openUrls: open, skipAlreadyOpen: false }).toOpen).toHaveLength(2);
    expect(planRestore(source, settings, { target: 'new-window', openUrls: open }).toOpen).toHaveLength(2);
  });

  it('asks for confirmation at the large session threshold', () => {
    const many = { tabs: Array.from({ length: 25 }, (_, i) => ({ url: `https://${i}.example/`, title: `${i}` })), activeIndex: 0 };
    expect(planRestore(many, settings, { target: 'current-window', openUrls: new Set() }).needsConfirmation).toBe(true);
    expect(planRestore(many, { ...settings, large_session_threshold: 0 }, { target: 'current-window', openUrls: new Set() }).needsConfirmation).toBe(false);
    expect(planRestore(source, settings, { target: 'current-window', openUrls: new Set() }).needsConfirmation).toBe(false);
  });
});

describe('executeRestore', () => {
  const tabs = ['a', 'b', 'c'].map((n) => ({ url: `https://${n}.example/`, title: n }));

  it('opens tabs in order in the current window without closing anything, then activates the saved tab', async () => {
    const browser = new FakeBrowserAdapter([{ url: 'https://existing.example/', active: true }]);
    const plan = planRestore({ tabs, activeIndex: 1 }, settings, { target: 'current-window', openUrls: new Set(['https://existing.example/']) });
    const progress: number[] = [];
    const result = await executeRestore(browser, plan, (p) => progress.push(p.done));
    expect(result).toEqual({ opened: 3, failed: [], partial: false });
    expect(browser.urlsInWindow(1)).toEqual(['https://existing.example/', ...tabs.map((t) => t.url)]);
    expect(browser.activeUrl(1)).toBe('https://b.example/');
    expect(progress).toEqual([1, 2, 3]);
  });

  it('opens a new window and keeps order', async () => {
    const browser = new FakeBrowserAdapter([{ url: 'https://existing.example/', active: true }]);
    const plan = planRestore({ tabs, activeIndex: 2 }, settings, { target: 'new-window', openUrls: new Set() });
    await executeRestore(browser, plan);
    const [, newWindow] = browser.windows();
    expect(browser.urlsInWindow(1)).toEqual(['https://existing.example/']);
    expect(browser.urlsInWindow(newWindow!)).toEqual(tabs.map((t) => t.url));
    expect(browser.activeUrl(newWindow!)).toBe('https://c.example/');
  });

  it('reports failed tabs individually and still opens the rest', async () => {
    const browser = new FakeBrowserAdapter();
    browser.failUrls.add('https://b.example/');
    const plan = planRestore({ tabs, activeIndex: 0 }, settings, { target: 'current-window', openUrls: new Set() });
    const result = await executeRestore(browser, plan);
    expect(result.opened).toBe(2);
    expect(result.partial).toBe(true);
    expect(result.failed.map((f) => f.url)).toEqual(['https://b.example/']);
    expect(browser.urlsInWindow(1)).toEqual(['https://a.example/', 'https://c.example/']);
  });

  it('survives the first tab of a new window failing', async () => {
    const browser = new FakeBrowserAdapter();
    browser.failUrls.add('https://a.example/');
    const plan = planRestore({ tabs, activeIndex: null }, settings, { target: 'new-window', openUrls: new Set() });
    const result = await executeRestore(browser, plan);
    expect(result.opened).toBe(2);
    const win = browser.windows().at(-1)!;
    expect(browser.urlsInWindow(win)).toEqual(['https://b.example/', 'https://c.example/']);
  });

  it('works from a stored snapshot', async () => {
    const db = dbWith('A');
    const { snapshot } = createSnapshot(db, { workspaceId: null, tabs: tabs.map((t, i) => live(t.url, i, { active: i === 2 })) });
    expect(snapshotSource(snapshot).activeIndex).toBe(2);
  });
});
