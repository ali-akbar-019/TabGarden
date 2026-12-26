// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleRestoreRequest } from '@/background/restore-handler';
import type { RestoreRunner } from '@/background/messages';
import { FakeBrowserAdapter } from '@/browser/fake-adapter';
import { createWorkspace } from '@/core/workspace-manager';
import { PopupApp } from '@/popup/PopupApp';
import { MemoryStorageArea } from '@/storage/storage-area';
import { StorageManager } from '@/storage/storage-manager';

const TABS = [
  { url: 'https://a.example/', title: 'Alpha notes' },
  { url: 'chrome://extensions', title: 'Extensions' },
  { url: 'https://b.example/', title: 'Beta docs', active: true },
];

async function setup(options: { workspaces?: string[]; tabs?: typeof TABS } = {}) {
  const storage = new StorageManager(new MemoryStorageArea());
  const browser = new FakeBrowserAdapter(options.tabs ?? TABS);
  const ids: string[] = [];
  for (const name of options.workspaces ?? []) {
    ids.push(await storage.transaction((db) => createWorkspace(db, { name }).id));
  }
  const runRestore: RestoreRunner = vi.fn((req) => handleRestoreRequest(storage, () => browser, req));
  const onLeave = vi.fn();
  const user = userEvent.setup();
  render(<PopupApp storage={storage} browser={browser} runRestore={runRestore} windowId={1} onLeave={onLeave} />);
  return { storage, browser, user, runRestore, onLeave, ids };
}

afterEach(cleanup);

describe('popup quick save', () => {
  it('creates the first workspace and saves the open tabs in one step', async () => {
    const { user, storage, browser } = await setup();
    expect(await screen.findByText(/3 tabs open/)).toBeTruthy();
    await user.type(screen.getByLabelText('Name your first workspace'), 'Research');
    await user.click(screen.getByRole('button', { name: 'Create workspace and save tabs' }));

    const notice = await screen.findByText(/2 tabs saved to Research/);
    expect(notice.textContent).toMatch(/Left out: 1 browser page\./);
    const db = await storage.read();
    expect(db.workspaces.map((w) => w.name)).toEqual(['Research']);
    expect(db.tabs.map((t) => t.url)).toEqual(['https://a.example/', 'https://b.example/']);
    expect(browser.urlsInWindow(1)).toHaveLength(3);
  });

  it('saves to the chosen workspace and says when everything was already saved', async () => {
    const { user, storage } = await setup({ workspaces: ['Research', 'Personal'] });
    await screen.findByText(/3 tabs open/);
    await user.selectOptions(screen.getByLabelText('Save to'), 'Personal');
    await user.click(screen.getByRole('button', { name: 'Save current tabs' }));
    expect(await screen.findByText(/2 tabs saved to Personal/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Save current tabs' }));
    expect(await screen.findByText('Everything was already saved in Personal.')).toBeTruthy();
    expect((await storage.read()).tabs).toHaveLength(2);
  });

  it('saves a snapshot to the selected workspace', async () => {
    const { user, storage, ids } = await setup({ workspaces: ['Research'] });
    await screen.findByText(/3 tabs open/);
    await user.click(screen.getByRole('button', { name: 'Save snapshot' }));
    expect(await screen.findByText('Snapshot saved with 2 tabs.')).toBeTruthy();
    const [snap] = (await storage.read()).snapshots;
    expect(snap?.workspace_id).toBe(ids[0]);
    expect(snap?.active_tab_index).toBe(1);
  });

  it('disables saving when no tabs are open', async () => {
    await setup({ workspaces: ['Research'], tabs: [] });
    expect(await screen.findByText('No tabs are open in this window.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Save current tabs' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('popup switching', () => {
  async function withSavedTabs() {
    const ctx = await setup({ workspaces: ['Research'] });
    await screen.findByText(/3 tabs open/);
    await ctx.user.click(screen.getByRole('button', { name: 'Save current tabs' }));
    await screen.findByText(/2 tabs saved to Research/);
    return ctx;
  }

  it('lists recent workspaces and restores one in a new window through the runner', async () => {
    const { user, browser, runRestore } = await withSavedTabs();
    await user.click(screen.getByRole('button', { name: 'Restore Research' }));
    await user.click(screen.getByRole('radio', { name: 'A new window' }));
    await user.click(await screen.findByRole('button', { name: 'Open 2 tabs' }));
    expect(await screen.findByText('2 tabs restored.')).toBeTruthy();
    expect(runRestore).toHaveBeenCalledWith(expect.objectContaining({ kind: 'workspace', target: 'new-window', windowId: 1 }));
    expect(browser.windows()).toHaveLength(2);
    expect(browser.urlsInWindow(1)).toHaveLength(3);
  });

  it('can save a snapshot of the current window before switching', async () => {
    const { user, storage } = await withSavedTabs();
    await user.click(screen.getByRole('button', { name: 'Restore Research' }));
    await user.click(screen.getByRole('radio', { name: 'A new window' }));
    await user.click(screen.getByRole('checkbox', { name: 'Save a snapshot of this window first' }));
    await user.click(await screen.findByRole('button', { name: 'Open 2 tabs' }));
    await screen.findByText('2 tabs restored.');
    expect((await storage.read()).snapshots.map((s) => s.name)).toEqual(['Before switching to Research']);
  });

  it('does not open tabs that are already open and explains why', async () => {
    const { user } = await withSavedTabs();
    await user.click(screen.getByRole('button', { name: 'Restore Research' }));
    expect(await screen.findByText(/There is nothing new to open/)).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Open tabs' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('requires confirmation before opening a large session', async () => {
    const { user, storage } = await withSavedTabs();
    await storage.transaction((db) => {
      db.settings.large_session_threshold = 2;
    });
    await user.click(screen.getByRole('button', { name: 'Restore Research' }));
    await user.click(screen.getByRole('radio', { name: 'A new window' }));
    const open = await screen.findByRole('button', { name: 'Open 2 tabs' });
    expect((open as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: 'Yes, open all 2 tabs' }));
    expect((screen.getByRole('button', { name: 'Open 2 tabs' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('shows failed tabs individually after a partial restore', async () => {
    const { user, browser } = await withSavedTabs();
    browser.failUrls.add('https://b.example/');
    await user.click(screen.getByRole('button', { name: 'Restore Research' }));
    await user.click(screen.getByRole('radio', { name: 'A new window' }));
    await user.click(await screen.findByRole('button', { name: 'Open 2 tabs' }));
    expect(await screen.findByText('1 tab restored, 1 failed.')).toBeTruthy();
    expect(screen.getByText('https://b.example/')).toBeTruthy();
  });
});

describe('popup navigation', () => {
  it('opens the full view, a workspace, and search', async () => {
    const { user, browser, ids, onLeave } = await setup({ workspaces: ['Research'] });
    await user.click(await screen.findByRole('button', { name: 'Open full view' }));
    await user.click(screen.getByRole('button', { name: /Research/, description: /Open Research in the full view/ }));
    await user.click(screen.getByRole('button', { name: 'Search' }));
    expect(browser.dashboardVisits).toEqual(['', `#/workspace/${ids[0]}`, '#/search']);
    expect(onLeave).toHaveBeenCalledTimes(3);
  });

  it('shows a clear message when tabs cannot be read', async () => {
    const storage = new StorageManager(new MemoryStorageArea());
    const browser = new FakeBrowserAdapter();
    browser.getCurrentWindowTabs = () => Promise.reject(new Error('denied'));
    render(<PopupApp storage={storage} browser={browser} runRestore={async () => ({ ok: false, message: '' })} windowId={1} />);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/could not read your open tabs|Something went wrong/)).toBeTruthy();
  });
});
