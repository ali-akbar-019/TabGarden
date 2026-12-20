import { describe, expect, it } from 'vitest';
import { MemoryStorageArea, type KeyValueArea } from '@/storage/storage-area';
import { StorageError, StorageManager } from '@/storage/storage-manager';
import { DEFAULT_SETTINGS, type Workspace } from '@/types/models';

function workspace(id: string, name: string): Workspace {
  const now = new Date().toISOString();
  return {
    id,
    name,
    description: '',
    color: 'sage',
    icon: 'leaf',
    created_at: now,
    updated_at: now,
    last_used_at: now,
    is_archived: false,
    archived_at: null,
  };
}

describe('StorageManager', () => {
  it('returns an empty database with default settings on first launch', async () => {
    const manager = new StorageManager(new MemoryStorageArea());
    const db = await manager.read();
    expect(db.workspaces).toEqual([]);
    expect(db.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('persists changes made in a transaction', async () => {
    const area = new MemoryStorageArea();
    await new StorageManager(area).transaction((db) => {
      db.workspaces.push(workspace('w1', 'University'));
    });
    const reopened = await new StorageManager(area).read();
    expect(reopened.workspaces.map((w) => w.name)).toEqual(['University']);
  });

  it('runs concurrent transactions one at a time without losing updates', async () => {
    const manager = new StorageManager(new MemoryStorageArea());
    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        manager.transaction((db) => {
          db.workspaces.push(workspace(`w${i}`, `Workspace ${i}`));
        }),
      ),
    );
    expect((await manager.read()).workspaces).toHaveLength(10);
  });

  it('throws StorageError and saves nothing when the write fails', async () => {
    const memory = new MemoryStorageArea();
    const failing: KeyValueArea = {
      get: (keys) => memory.get(keys),
      set: () => Promise.reject(new Error('quota exceeded')),
      remove: (keys) => memory.remove(keys),
    };
    const manager = new StorageManager(failing);
    await expect(
      manager.transaction((db) => {
        db.workspaces.push(workspace('w1', 'Research'));
      }),
    ).rejects.toBeInstanceOf(StorageError);
    expect((await manager.read()).workspaces).toEqual([]);
  });

  it('does not write when a transaction changes nothing', async () => {
    let writes = 0;
    const memory = new MemoryStorageArea();
    const counting: KeyValueArea = {
      get: (keys) => memory.get(keys),
      set: (items) => {
        writes += 1;
        return memory.set(items);
      },
      remove: (keys) => memory.remove(keys),
    };
    await new StorageManager(counting).transaction(() => undefined);
    expect(writes).toBe(0);
  });

  it('ignores corrupt values instead of crashing', async () => {
    const area = new MemoryStorageArea();
    await area.set({ 'tg:workspaces': 'broken', 'tg:settings': 42 });
    const db = await new StorageManager(area).read();
    expect(db.workspaces).toEqual([]);
    expect(db.settings).toEqual(DEFAULT_SETTINGS);
  });

  it('clearAll removes every stored key', async () => {
    const area = new MemoryStorageArea();
    const manager = new StorageManager(area);
    await manager.transaction((db) => {
      db.workspaces.push(workspace('w1', 'Personal'));
    });
    await manager.clearAll();
    expect((await manager.read()).workspaces).toEqual([]);
  });
});
