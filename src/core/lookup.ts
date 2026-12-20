import type { Database, SavedTab, SessionSnapshot, TabCollection, Workspace } from '@/types/models';
import { notFound } from './errors';

export function requireWorkspace(db: Database, id: string): Workspace {
  const found = db.workspaces.find((w) => w.id === id);
  if (!found) throw notFound('workspace');
  return found;
}

export function requireTab(db: Database, id: string): SavedTab {
  const found = db.tabs.find((t) => t.id === id);
  if (!found) throw notFound('tab');
  return found;
}

export function requireSnapshot(db: Database, id: string): SessionSnapshot {
  const found = db.snapshots.find((s) => s.id === id);
  if (!found) throw notFound('snapshot');
  return found;
}

export function requireCollection(db: Database, id: string): TabCollection {
  const found = db.collections.find((c) => c.id === id);
  if (!found) throw notFound('collection');
  return found;
}
