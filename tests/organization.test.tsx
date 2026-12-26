// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeBrowserAdapter } from '@/browser/fake-adapter';
import { DashboardApp } from '@/dashboard/DashboardApp';
import { Garden } from '@/core/garden';
import { createCollection, getTabs } from '@/core/tab-manager';
import { createWorkspace } from '@/core/workspace-manager';
import { MemoryStorageArea } from '@/storage/storage-area';
import { StorageManager } from '@/storage/storage-manager';

async function setup(options: { collection?: string; collectFirstTab?: boolean } = {}) {
  const storage = new StorageManager(new MemoryStorageArea());
  const browser = new FakeBrowserAdapter(['alpha', 'beta', 'gamma'].map((n) => ({ url: `https://${n}.example/`, title: n })));
  const id = await storage.transaction((db) => createWorkspace(db, { name: 'Research' }).id);
  await new Garden(storage, browser).saveCurrentTabs(id);
  let collectionId: string | null = null;
  if (options.collection) {
    collectionId = await storage.transaction((db) => {
      const c = createCollection(db, id, options.collection!);
      if (options.collectFirstTab) {
        const tab = getTabs(db, id)[0]!;
        tab.collection_id = c.id;
        tab.position = 0;
      }
      return c.id;
    });
  }
  window.location.hash = `#/workspace/${id}`;
  const user = userEvent.setup();
  render(<DashboardApp storage={storage} browser={browser} />);
  await screen.findByRole('heading', { level: 1, name: 'Research' });
  return { storage, browser, user, id, collectionId };
}

const dt = () => ({ dataTransfer: { setData: vi.fn(), effectAllowed: '', dropEffect: '' } });
const row = (title: string) => screen.getByText(title).closest('li')!;
const order = async (storage: StorageManager, id: string, collectionId: string | null = null) =>
  getTabs(await storage.read(), id, collectionId).map((t) => t.title);

beforeEach(() => {
  window.location.hash = '';
});
afterEach(cleanup);

describe('collections in the dashboard', () => {
  it('creates a collection and moves a tab into it from the tab menu', async () => {
    const { user, storage, id } = await setup();
    await user.click(screen.getByRole('button', { name: 'New collection' }));
    const create = await screen.findByRole('dialog', { name: 'New collection' });
    await user.type(within(create).getByLabelText('Name'), 'Reading list');
    await user.click(within(create).getByRole('button', { name: 'Create collection' }));
    const heading = await screen.findByRole('heading', { name: /Reading list/ });

    await user.click(within(row('beta')).getByRole('button', { name: /More actions for beta/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Move to collection' }));
    const dialog = await screen.findByRole('dialog', { name: 'Move to a collection' });
    await user.selectOptions(within(dialog).getByLabelText('Collection'), 'Reading list');
    await user.click(within(dialog).getByRole('button', { name: 'Move tab' }));

    await screen.findByText('Tab moved.');
    const section = heading.closest('section')!;
    expect(within(section).getByText('beta')).toBeTruthy();
    expect(await order(storage, id)).toEqual(['alpha', 'gamma']);
  });

  it('deletes a collection after confirmation and keeps its tabs', async () => {
    const { user, storage, collectionId } = await setup({ collection: 'Later', collectFirstTab: true });
    await screen.findByRole('heading', { name: /Later/ });
    await user.click(screen.getByRole('button', { name: 'More actions for collection Later' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete collection' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete Later?' });
    expect(within(dialog).getByText(/not\. They move back/)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Delete collection' }));
    await screen.findByText(/Collection deleted/);
    const db = await storage.read();
    expect(db.collections.find((c) => c.id === collectionId)).toBeUndefined();
    expect(db.tabs).toHaveLength(3);
    expect(db.tabs.every((t) => t.collection_id === null)).toBe(true);
  });
});

describe('drag and drop', () => {
  it('reorders tabs by dropping one on another', async () => {
    const { storage, id } = await setup();
    expect(await order(storage, id)).toEqual(['alpha', 'beta', 'gamma']);
    fireEvent.dragStart(row('gamma'), dt());
    fireEvent.dragOver(row('alpha'), dt());
    fireEvent.drop(row('alpha'), dt());
    await screen.findAllByText('alpha');
    await vi.waitFor(async () => expect(await order(storage, id)).toEqual(['gamma', 'alpha', 'beta']));
  });

  it('drops a tab onto a collection to move it in, and back out onto the main list', async () => {
    const { storage, id } = await setup({ collection: 'Later' });
    const heading = await screen.findByRole('heading', { name: /Later/ });
    const zone = heading.closest('section')!.querySelector('.drop-zone')!;

    fireEvent.dragStart(row('beta'), dt());
    fireEvent.dragOver(zone, dt());
    fireEvent.drop(zone, dt());
    await vi.waitFor(async () => expect(await order(storage, id, (await storage.read()).collections[0]!.id)).toEqual(['beta']));
    expect(await order(storage, id)).toEqual(['alpha', 'gamma']);

    const rootZone = screen.getByRole('heading', { name: 'Saved tabs' }).closest('section')!.querySelector('.drop-zone')!;
    fireEvent.dragStart(row('beta'), dt());
    fireEvent.dragOver(rootZone, dt());
    fireEvent.drop(rootZone, dt());
    await vi.waitFor(async () => expect(await order(storage, id)).toEqual(['alpha', 'gamma', 'beta']));
  });

  it('ignores drops that did not start from a tab row', async () => {
    const { storage, id } = await setup();
    fireEvent.drop(row('alpha'), dt());
    expect(await order(storage, id)).toEqual(['alpha', 'beta', 'gamma']);
  });

  it('offers the same reordering from the tab menu without a mouse', async () => {
    const { user, storage, id } = await setup();
    await user.click(within(row('gamma')).getByRole('button', { name: /More actions for gamma/ }));
    await user.click(await screen.findByRole('menuitem', { name: 'Move up' }));
    await vi.waitFor(async () => expect(await order(storage, id)).toEqual(['alpha', 'gamma', 'beta']));
  });
});
