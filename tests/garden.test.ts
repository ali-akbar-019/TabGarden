import { beforeEach, describe, expect, it } from 'vitest';
import { FakeBrowserAdapter } from '@/browser/fake-adapter';
import { Garden } from '@/core/garden';
import { createWorkspace } from '@/core/workspace-manager';
import { MemoryStorageArea, type KeyValueArea } from '@/storage/storage-area';
import { StorageError, StorageManager } from '@/storage/storage-manager';

describe('Garden', () => {
  let storage: StorageManager;
  let browser: FakeBrowserAdapter;
  let garden: Garden;
  let workspaceId: string;

  beforeEach(async () => {
    storage = new StorageManager(new MemoryStorageArea());
    browser = new FakeBrowserAdapter([
      { url: 'https://a.example/', title: 'A' },
      { url: 'chrome://extensions', title: 'Extensions' },
      { url: 'https://b.example/', title: 'B', active: true },
    ]);
    garden = new Garden(storage, browser);
    workspaceId = await storage.transaction((db) => createWorkspace(db, { name: 'Research' }).id);
  });

  it('saves current tabs, reports the internal page, and leaves the browser untouched', async () => {
    const result = await garden.saveCurrentTabs(workspaceId);
    expect(result.saved.map((t) => t.url)).toEqual(['https://a.example/', 'https://b.example/']);
    expect(result.skipped.map((s) => s.reason)).toEqual(['internal']);
    expect(browser.urlsInWindow(1)).toHaveLength(3);
    expect((await storage.read()).tabs).toHaveLength(2);
  });

  it('snapshots the window with the active tab', async () => {
    const { snapshot } = await garden.snapshotCurrentWindow(workspaceId, 'Before lunch');
    expect(snapshot.tabs.map((t) => t.url)).toEqual(['https://a.example/', 'https://b.example/']);
    expect(snapshot.active_tab_index).toBe(1);
    expect((await storage.read()).snapshots).toHaveLength(1);
  });

  it('plans, restores a workspace in a new window and updates last used', async () => {
    await garden.saveCurrentTabs(workspaceId);
    const before = (await storage.read()).workspaces[0]!.last_used_at;
    await new Promise((r) => setTimeout(r, 5));
    const plan = await garden.planWorkspaceRestore(workspaceId, { target: 'new-window' });
    expect(plan.toOpen).toHaveLength(2);
    const result = await garden.restoreWorkspace(workspaceId, plan);
    expect(result.opened).toBe(2);
    expect(browser.windows()).toHaveLength(2);
    expect((await storage.read()).workspaces[0]!.last_used_at > before).toBe(true);
  });

  it('does not duplicate tabs that are already open in the current window', async () => {
    await garden.saveCurrentTabs(workspaceId);
    const plan = await garden.planWorkspaceRestore(workspaceId);
    expect(plan.toOpen).toHaveLength(0);
    expect(plan.alreadyOpen).toHaveLength(2);
  });

  it('opens a saved tab, or switches to it when already open', async () => {
    await garden.saveCurrentTabs(workspaceId);
    const db = await storage.read();
    const saved = db.tabs.find((t) => t.url === 'https://a.example/')!;
    expect(await garden.openSavedTab(saved.id)).toBe('focused');
    expect(browser.activeUrl(1)).toBe('https://a.example/');
    expect((await storage.read()).tabs.find((t) => t.id === saved.id)!.last_opened_at).not.toBeNull();

    await storage.transaction((d) => {
      d.tabs.find((t) => t.id === saved.id)!.url = 'https://new.example/';
    });
    expect(await garden.openSavedTab(saved.id)).toBe('opened');
    expect(browser.urlsInWindow(1)).toContain('https://new.example/');
  });

  it('does not report a save when storage fails', async () => {
    const memory = new MemoryStorageArea();
    const failing: KeyValueArea = {
      get: (k) => memory.get(k),
      set: () => Promise.reject(new Error('disk full')),
      remove: (k) => memory.remove(k),
    };
    const broken = new StorageManager(failing);
    const g = new Garden(broken, browser);
    const id = (await storage.read()).workspaces[0]!.id;
    await expect(g.saveCurrentTabs(id)).rejects.toThrow();
    await expect(broken.transaction((d) => void createWorkspace(d, { name: 'X' }))).rejects.toBeInstanceOf(StorageError);
  });
});
