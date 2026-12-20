import type { LiveTab } from '@/browser/browser-adapter';
import { emptyDatabase, type Database } from '@/types/models';
import { createWorkspace } from '@/core/workspace-manager';

export function live(url: string, index: number, extra: Partial<LiveTab> = {}): LiveTab {
  return { id: index + 1, url, title: `Title ${index}`, favicon_url: null, index, active: false, pinned: false, ...extra };
}

export function dbWith(...names: string[]): Database {
  const db = emptyDatabase();
  for (const name of names) createWorkspace(db, { name });
  return db;
}
