import { beforeEach, describe, expect, it } from 'vitest';
import { handleRestoreRequest } from '@/background/restore-handler';
import { isRestoreRequest, type RestoreRequest } from '@/background/messages';
import { FakeBrowserAdapter } from '@/browser/fake-adapter';
import { Garden } from '@/core/garden';
import { createWorkspace } from '@/core/workspace-manager';
import { MemoryStorageArea } from '@/storage/storage-area';
import { StorageManager } from '@/storage/storage-manager';

describe('background restore handler', () => {
  let storage: StorageManager;
  let browser: FakeBrowserAdapter;
  let id: string;

  const request = (over: Partial<RestoreRequest> = {}): RestoreRequest => ({
    type: 'tabgarden/restore',
    kind: 'workspace',
    id,
    target: 'new-window',
    skipAlreadyOpen: true,
    confirmLarge: false,
    windowId: 1,
    ...over,
  });

  beforeEach(async () => {
    storage = new StorageManager(new MemoryStorageArea());
    browser = new FakeBrowserAdapter([
      { url: 'https://a.example/', title: 'A' },
      { url: 'https://b.example/', title: 'B' },
      { url: 'https://c.example/', title: 'C' },
    ]);
    id = await storage.transaction((db) => createWorkspace(db, { name: 'Research' }).id);
    await new Garden(storage, browser).saveCurrentTabs(id);
  });

  it('restores a workspace into a new window', async () => {
    const response = await handleRestoreRequest(storage, () => browser, request());
    expect(response).toMatchObject({ ok: true, result: { opened: 3, failed: [] } });
    expect(browser.windows()).toHaveLength(2);
  });

  it('asks for confirmation on a large session and does nothing until it is given', async () => {
    await storage.transaction((db) => {
      db.settings.large_session_threshold = 3;
    });
    const refused = await handleRestoreRequest(storage, () => browser, request());
    expect(refused).toMatchObject({ ok: false, needsConfirmation: true });
    expect(browser.windows()).toHaveLength(1);
    const accepted = await handleRestoreRequest(storage, () => browser, request({ confirmLarge: true }));
    expect(accepted.ok).toBe(true);
  });

  it('says so when there is nothing new to open', async () => {
    const response = await handleRestoreRequest(storage, () => browser, request({ target: 'current-window' }));
    expect(response).toEqual({ ok: false, message: 'There is nothing new to open.' });
  });

  it('returns a friendly message when the workspace is gone', async () => {
    const response = await handleRestoreRequest(storage, () => browser, request({ id: 'missing' }));
    expect(response).toEqual({ ok: false, message: 'That workspace no longer exists.' });
  });

  it('reports failed tabs from the browser', async () => {
    browser.failUrls.add('https://b.example/');
    const response = await handleRestoreRequest(storage, () => browser, request());
    expect(response.ok && response.result.failed.map((f) => f.url)).toEqual(['https://b.example/']);
  });

  it('validates incoming messages', () => {
    expect(isRestoreRequest(request())).toBe(true);
    expect(isRestoreRequest({ ...request(), target: 'elsewhere' })).toBe(false);
    expect(isRestoreRequest(null)).toBe(false);
    expect(isRestoreRequest({ type: 'other' })).toBe(false);
  });
});
