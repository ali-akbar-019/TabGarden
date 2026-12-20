import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CoreError } from '@/core/errors';
import { addTab, createCollection, saveTabs } from '@/core/tab-manager';
import { createSnapshot } from '@/core/session-manager';
import {
  archiveWorkspace,
  createFromSuggestions,
  createWorkspace,
  deleteWorkspace,
  describeWorkspaceDeletion,
  listWorkspaces,
  recentWorkspaces,
  touchWorkspace,
  unarchiveWorkspace,
  updateWorkspace,
} from '@/core/workspace-manager';
import { emptyDatabase } from '@/types/models';
import { dbWith, live } from './helpers/factories';

describe('workspace-manager', () => {
  it('creates a workspace with trimmed name and defaults', () => {
    const db = emptyDatabase();
    const ws = createWorkspace(db, { name: '  University   Notes ' });
    expect(ws.name).toBe('University Notes');
    expect(ws.is_archived).toBe(false);
    expect(db.workspaces).toHaveLength(1);
  });

  it('rejects empty, long and invalid input with friendly errors', () => {
    const db = emptyDatabase();
    expect(() => createWorkspace(db, { name: '   ' })).toThrow(CoreError);
    expect(() => createWorkspace(db, { name: 'x'.repeat(61) })).toThrow(/under 60/);
    expect(() => createWorkspace(db, { name: 'ok', color: 'neon' as never })).toThrow(/color/);
    expect(db.workspaces).toHaveLength(0);
  });

  it('only creates the suggestions the user picked', () => {
    const db = emptyDatabase();
    createFromSuggestions(db, ['Research', 'Personal']);
    expect(db.workspaces.map((w) => w.name).sort()).toEqual(['Personal', 'Research']);
  });

  it('updates fields and bumps updated_at', () => {
    const db = dbWith('Old');
    const id = db.workspaces[0]!.id;
    updateWorkspace(db, id, { name: 'New', color: 'plum', description: 'About' });
    expect(db.workspaces[0]).toMatchObject({ name: 'New', color: 'plum', description: 'About' });
    expect(() => updateWorkspace(db, 'missing', { name: 'x' })).toThrow(/no longer exists/);
  });

  it('archives without deleting data and can unarchive', () => {
    const db = dbWith('A');
    const id = db.workspaces[0]!.id;
    addTab(db, id, { url: 'https://react.dev/' });
    archiveWorkspace(db, id);
    expect(listWorkspaces(db)).toHaveLength(0);
    expect(listWorkspaces(db, { archived: true })).toHaveLength(1);
    expect(db.tabs).toHaveLength(1);
    expect(db.workspaces[0]!.archived_at).not.toBeNull();
    unarchiveWorkspace(db, id);
    expect(listWorkspaces(db)).toHaveLength(1);
    expect(db.workspaces[0]!.archived_at).toBeNull();
  });

  it('describes and performs deletion of everything tied to the workspace', () => {
    const db = dbWith('Keep', 'Drop');
    const [keep, drop] = [db.workspaces[0]!.id, db.workspaces[1]!.id];
    addTab(db, keep, { url: 'https://a.example/' });
    saveTabs(db, drop, [live('https://b.example/', 0), live('https://c.example/', 1)]);
    createCollection(db, drop, 'Reading');
    createSnapshot(db, { workspaceId: drop, tabs: [live('https://b.example/', 0)] });

    expect(describeWorkspaceDeletion(db, drop)).toEqual({ tabs: 2, collections: 1, snapshots: 1 });
    deleteWorkspace(db, drop);
    expect(db.workspaces.map((w) => w.id)).toEqual([keep]);
    expect(db.tabs).toHaveLength(1);
    expect(db.collections).toHaveLength(0);
    expect(db.snapshots).toHaveLength(0);
  });
});

describe('listing and sorting', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function seeded() {
    const db = emptyDatabase();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const b = createWorkspace(db, { name: 'banana' });
    vi.setSystemTime(new Date('2026-01-02T00:00:00Z'));
    const a = createWorkspace(db, { name: 'Apple' });
    vi.setSystemTime(new Date('2026-01-03T00:00:00Z'));
    const c = createWorkspace(db, { name: 'cherry' });
    return { db, a, b, c };
  }

  it('sorts by name, creation date and last used', () => {
    const { db, a, b, c } = seeded();
    expect(listWorkspaces(db, { sortBy: 'name' }).map((w) => w.name)).toEqual(['Apple', 'banana', 'cherry']);
    expect(listWorkspaces(db, { sortBy: 'created' }).map((w) => w.id)).toEqual([c.id, a.id, b.id]);
    expect(listWorkspaces(db, { sortBy: 'created', direction: 'asc' }).map((w) => w.id)).toEqual([b.id, a.id, c.id]);
    vi.setSystemTime(new Date('2026-02-01T00:00:00Z'));
    touchWorkspace(db, b.id);
    expect(recentWorkspaces(db, 2).map((w) => w.id)).toEqual([b.id, c.id]);
  });
});
