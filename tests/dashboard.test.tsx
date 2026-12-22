// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeBrowserAdapter } from '@/browser/fake-adapter';
import { DashboardApp } from '@/dashboard/DashboardApp';
import { MemoryStorageArea } from '@/storage/storage-area';
import { StorageManager } from '@/storage/storage-manager';

function setup(tabs = [
  { url: 'https://a.example/', title: 'Alpha notes' },
  { url: 'chrome://extensions', title: 'Extensions' },
  { url: 'https://b.example/', title: 'Beta docs', active: true },
]) {
  const storage = new StorageManager(new MemoryStorageArea());
  const browser = new FakeBrowserAdapter(tabs);
  const user = userEvent.setup();
  render(<DashboardApp storage={storage} browser={browser} />);
  return { storage, browser, user };
}

async function createWorkspace(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('button', { name: 'Create workspace' }));
  const dialog = await screen.findByRole('dialog', { name: 'Create a workspace' });
  await user.type(within(dialog).getByLabelText('Name'), name);
  await user.click(within(dialog).getByRole('button', { name: 'Create workspace' }));
  await screen.findByRole('heading', { level: 1, name });
}

beforeEach(() => {
  window.location.hash = '';
});
afterEach(cleanup);

describe('first launch', () => {
  it('offers suggested workspaces and creates only the chosen ones', async () => {
    const { user, storage } = setup();
    expect(await screen.findByRole('heading', { name: 'Start with a few workspaces' })).toBeTruthy();
    expect((await storage.read()).workspaces).toHaveLength(0);

    await user.click(screen.getByRole('checkbox', { name: /Personal/ }));
    await user.click(screen.getByRole('checkbox', { name: /Research/ }));
    await user.click(screen.getByRole('button', { name: 'Create 2 workspaces' }));

    const nav = await screen.findByRole('navigation', { name: 'Workspaces' });
    await within(nav).findByText('University');
    expect(within(nav).getByText('Development')).toBeTruthy();
    expect(within(nav).queryByText('Personal')).toBeNull();
    expect((await storage.read()).workspaces).toHaveLength(2);
  });
});

describe('workspace flow', () => {
  it('creates a workspace, saves tabs, reports skipped pages, and leaves the browser untouched', async () => {
    const { user, browser, storage } = setup();
    await createWorkspace(user, 'Research');
    expect(screen.getByText('Nothing here yet')).toBeTruthy();

    await user.click(screen.getAllByRole('button', { name: 'Save current tabs' })[0]!);
    const result = await screen.findByRole('dialog', { name: 'Tabs saved' });
    expect(within(result).getByText(/2 tabs saved to Research/)).toBeTruthy();
    expect(within(result).getByText('Browser page that cannot be reopened normally')).toBeTruthy();
    await user.click(within(result).getByRole('button', { name: 'Done' }));

    expect(await screen.findByText('Alpha notes')).toBeTruthy();
    expect(screen.getByText('Beta docs')).toBeTruthy();
    expect((await storage.read()).tabs).toHaveLength(2);
    expect(browser.urlsInWindow(1)).toHaveLength(3);
    expect(screen.getAllByText('Open now')).toHaveLength(2);
  });

  it('pins a tab into its own section and removes a saved tab after confirmation', async () => {
    const { user, browser, storage } = setup();
    await createWorkspace(user, 'Research');
    await user.click(screen.getAllByRole('button', { name: 'Save current tabs' })[0]!);
    await user.click(within(await screen.findByRole('dialog', { name: 'Tabs saved' })).getByRole('button', { name: 'Done' }));

    const alpha = (await screen.findByText('Alpha notes')).closest('li')!;
    await user.click(within(alpha).getByRole('button', { name: 'Pin tab' }));
    const pinned = await screen.findByRole('heading', { name: 'Pinned tabs' });
    expect(within(pinned.closest('section')!).getByText('Alpha notes')).toBeTruthy();

    const beta = screen.getByText('Beta docs').closest('li')!;
    await user.click(within(beta).getByRole('button', { name: /More actions for Beta docs/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remove from workspace' }));
    const confirm = await screen.findByRole('dialog', { name: 'Remove this tab?' });
    expect(within(confirm).getByText(/stays open/)).toBeTruthy();
    await user.click(within(confirm).getByRole('button', { name: 'Remove tab' }));

    await screen.findByText('Tab removed from the workspace.');
    expect((await storage.read()).tabs.map((t) => t.url)).toEqual(['https://a.example/']);
    expect(browser.urlsInWindow(1)).toContain('https://b.example/');
  });

  it('restores a workspace in a new window without closing current tabs', async () => {
    const { user, browser } = setup();
    await createWorkspace(user, 'Research');
    await user.click(screen.getAllByRole('button', { name: 'Save current tabs' })[0]!);
    await user.click(within(await screen.findByRole('dialog', { name: 'Tabs saved' })).getByRole('button', { name: 'Done' }));
    await screen.findByText('Alpha notes');

    await user.click(screen.getByRole('button', { name: 'Restore workspace' }));
    const dialog = await screen.findByRole('dialog', { name: 'Restore Research' });
    await user.click(within(dialog).getByRole('radio', { name: 'A new window' }));
    const open = await within(dialog).findByRole('button', { name: 'Open 2 tabs' });
    await user.click(open);
    expect(await within(dialog).findByText('2 tabs restored.')).toBeTruthy();
    expect(browser.windows()).toHaveLength(2);
    expect(browser.urlsInWindow(1)).toHaveLength(3);
  });

  it('skips tabs that are already open when restoring in this window', async () => {
    const { user, browser } = setup();
    await createWorkspace(user, 'Research');
    await user.click(screen.getAllByRole('button', { name: 'Save current tabs' })[0]!);
    await user.click(within(await screen.findByRole('dialog', { name: 'Tabs saved' })).getByRole('button', { name: 'Done' }));
    await screen.findByText('Alpha notes');

    await user.click(screen.getByRole('button', { name: 'Restore workspace' }));
    const dialog = await screen.findByRole('dialog', { name: 'Restore Research' });
    expect(await within(dialog).findByText('There is nothing new to open.')).toBeTruthy();
    expect((within(dialog).getByRole('button', { name: 'Open tabs' }) as HTMLButtonElement).disabled).toBe(true);
    expect(browser.urlsInWindow(1)).toHaveLength(3);
  });

  it('explains what deleting a workspace removes before deleting', async () => {
    const { user, storage } = setup();
    await createWorkspace(user, 'Research');
    await user.click(screen.getAllByRole('button', { name: 'Save current tabs' })[0]!);
    await user.click(within(await screen.findByRole('dialog', { name: 'Tabs saved' })).getByRole('button', { name: 'Done' }));
    await screen.findByText('Alpha notes');

    await user.click(screen.getByRole('button', { name: 'More actions for Research' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete Research?' });
    expect(within(dialog).getByText(/2 saved tabs/)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Delete workspace' }));
    await screen.findByRole('heading', { level: 1, name: 'My Garden' });
    expect((await storage.read()).workspaces).toHaveLength(0);
  });
});

describe('sessions, search, archive and settings', () => {
  it('shows an empty sessions page, saves a snapshot and lists it', async () => {
    const { user } = setup();
    window.location.hash = '#/sessions';
    expect(await screen.findByText('No saved sessions')).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Save snapshot' })[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Save a snapshot' });
    await user.type(within(dialog).getByLabelText('Name (optional)'), 'Before lunch');
    await user.click(within(dialog).getByRole('button', { name: 'Save snapshot' }));
    expect(await screen.findByText('Before lunch')).toBeTruthy();
    expect(screen.getByText(/2 tabs/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Restore session' })).toBeTruthy();
  });

  it('finds saved tabs and shows a clear empty result', async () => {
    const { user } = setup();
    await createWorkspace(user, 'Research');
    await user.click(screen.getAllByRole('button', { name: 'Save current tabs' })[0]!);
    await user.click(within(await screen.findByRole('dialog', { name: 'Tabs saved' })).getByRole('button', { name: 'Done' }));
    await screen.findByText('Alpha notes');

    await user.click(screen.getByRole('link', { name: 'Search' }));
    const box = await screen.findByRole('searchbox');
    await user.type(box, 'beta');
    expect(await screen.findByText('1 result')).toBeTruthy();
    await user.clear(box);
    await user.type(box, 'zzz');
    expect(await screen.findByText('No results')).toBeTruthy();
  });

  it('archives a workspace, lists it in the archive, and returns it', async () => {
    const { user } = setup();
    await createWorkspace(user, 'Old project');
    await user.click(screen.getByRole('button', { name: 'More actions for Old project' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Archive' }));
    await screen.findByRole('heading', { level: 1, name: 'My Garden' });

    await user.click(screen.getByRole('link', { name: 'Archive' }));
    expect(await screen.findByText('Old project')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Return to garden' }));
    expect(await screen.findByText('Nothing here yet')).toBeTruthy();
  });

  it('rejects an invalid import file with a clear message and saves settings', async () => {
    const { user, storage } = setup();
    window.location.hash = '#/settings';
    const input = await screen.findByTestId('import-file');
    await user.upload(input, new File(['{not json'], 'bad.json', { type: 'application/json' }));
    expect(await screen.findByText('That file is not valid JSON.')).toBeTruthy();

    const select = screen.getByLabelText('Default restore behavior');
    await user.selectOptions(select, 'new-window');
    await user.click(screen.getByRole('button', { name: 'Save settings' }));
    await screen.findByText('Settings saved.');
    expect((await storage.read()).settings.restore_behavior).toBe('new-window');
  });
});
