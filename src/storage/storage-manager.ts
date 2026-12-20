import {
  DEFAULT_SETTINGS,
  SCHEMA_VERSION,
  emptyDatabase,
  type Database,
  type Settings,
} from '@/types/models';
import type { KeyValueArea } from './storage-area';

export const STORAGE_KEYS = {
  meta: 'tg:meta',
  workspaces: 'tg:workspaces',
  tabs: 'tg:tabs',
  snapshots: 'tg:snapshots',
  collections: 'tg:collections',
  settings: 'tg:settings',
} as const;

const ALL_KEYS = Object.values(STORAGE_KEYS);

export type StorageErrorCode = 'read_failed' | 'write_failed';

export class StorageError extends Error {
  constructor(
    public readonly code: StorageErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'StorageError';
  }
}

type DataKey = Exclude<keyof typeof STORAGE_KEYS, 'meta'>;
const DATA_KEYS: DataKey[] = ['workspaces', 'tabs', 'snapshots', 'collections', 'settings'];

/**
 * Persists the TabGarden database in a key-value area.
 * Every change goes through transaction(), which runs one at a time,
 * and throws StorageError if the write fails so callers never report
 * a save that did not happen.
 */
export class StorageManager {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly area: KeyValueArea) {}

  async read(): Promise<Database> {
    let raw: Record<string, unknown>;
    try {
      raw = await this.area.get([...ALL_KEYS]);
    } catch (cause) {
      throw new StorageError('read_failed', 'TabGarden could not read its saved data.', { cause });
    }
    return hydrate(raw);
  }

  transaction<T>(fn: (db: Database) => T | Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      const current = await this.read();
      const draft = structuredClone(current);
      const result = await fn(draft);
      await this.write(current, draft);
      return result;
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  /** Deletes every piece of TabGarden data from this area. */
  async clearAll(): Promise<void> {
    const run = async () => {
      try {
        await this.area.remove([...ALL_KEYS]);
      } catch (cause) {
        throw new StorageError('write_failed', 'TabGarden could not delete its saved data.', { cause });
      }
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  private async write(before: Database, after: Database): Promise<void> {
    const changed: Record<string, unknown> = {};
    for (const key of DATA_KEYS) {
      if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
        changed[STORAGE_KEYS[key]] = after[key];
      }
    }
    if (Object.keys(changed).length === 0) return;
    changed[STORAGE_KEYS.meta] = { schema_version: SCHEMA_VERSION };
    try {
      await this.area.set(changed);
    } catch (cause) {
      throw new StorageError(
        'write_failed',
        'TabGarden could not save your changes. Nothing was saved.',
        { cause },
      );
    }
  }
}

function hydrate(raw: Record<string, unknown>): Database {
  const db = emptyDatabase();
  const arrays = ['workspaces', 'tabs', 'snapshots', 'collections'] as const;
  for (const key of arrays) {
    const value = raw[STORAGE_KEYS[key]];
    if (Array.isArray(value)) (db[key] as unknown[]) = value;
  }
  const settings = raw[STORAGE_KEYS.settings];
  if (settings && typeof settings === 'object') {
    db.settings = { ...DEFAULT_SETTINGS, ...(settings as Partial<Settings>) };
  }
  return db;
}
