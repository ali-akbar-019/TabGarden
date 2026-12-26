import type { LiveTab } from '@/browser/browser-adapter';
import { newId, nowIso } from '@/lib/id';
import { classifyUrl, type UrlKind } from '@/lib/url';
import type { Database, SavedTab, TabCollection } from '@/types/models';
import { validation } from './errors';
import { requireCollection, requireTab, requireWorkspace } from './lookup';
import { cleanName } from './workspace-manager';

export type SkipReason = Exclude<UrlKind, 'restorable'> | 'duplicate';

export interface SkippedTab {
  url: string;
  title: string;
  reason: SkipReason;
}

export interface SaveTabsResult {
  saved: SavedTab[];
  skipped: SkippedTab[];
}

export function skipReasonLabel(reason: SkipReason): string {
  switch (reason) {
    case 'internal':
      return 'Browser page that cannot be reopened normally';
    case 'unsupported':
      return 'Unsupported address type';
    case 'invalid':
      return 'Not a valid address';
    case 'duplicate':
      return 'Already saved here';
  }
}

/**
 * Positions are ordered per group: all tabs sharing a workspace and a
 * collection (or the workspace root when collection_id is null).
 */
function group(db: Database, workspaceId: string, collectionId: string | null): SavedTab[] {
  return db.tabs
    .filter((t) => t.workspace_id === workspaceId && t.collection_id === collectionId)
    .sort((a, b) => a.position - b.position);
}

function renumber(list: SavedTab[]): void {
  list.forEach((tab, i) => {
    tab.position = i;
  });
}

export function getTabs(db: Database, workspaceId: string, collectionId: string | null = null): SavedTab[] {
  return group(db, workspaceId, collectionId);
}

/** Collections of a workspace in their saved order. */
export function getCollections(db: Database, workspaceId: string): TabCollection[] {
  return db.collections.filter((c) => c.workspace_id === workspaceId).sort((a, b) => a.position - b.position);
}

/**
 * Every saved tab of a workspace in reading order: the workspace root first,
 * then each collection in order. Restore uses this order.
 */
export function getAllWorkspaceTabs(db: Database, workspaceId: string): SavedTab[] {
  const rank = new Map<string | null, number>([[null, -1]]);
  getCollections(db, workspaceId).forEach((c, i) => rank.set(c.id, i));
  return db.tabs
    .filter((t) => t.workspace_id === workspaceId)
    .sort((a, b) => (rank.get(a.collection_id) ?? 999) - (rank.get(b.collection_id) ?? 999) || a.position - b.position);
}

export function getPinnedTabs(db: Database, workspaceId: string): SavedTab[] {
  return getAllWorkspaceTabs(db, workspaceId).filter((t) => t.is_pinned);
}

function makeTab(workspaceId: string, position: number, tab: { url: string; title: string; favicon_url: string | null }): SavedTab {
  return {
    id: newId(),
    workspace_id: workspaceId,
    collection_id: null,
    url: tab.url,
    title: tab.title.trim() || tab.url,
    favicon_url: tab.favicon_url,
    position,
    is_pinned: false,
    created_at: nowIso(),
    last_opened_at: null,
  };
}

/**
 * Saves open tabs into a workspace in their window order. Pages that cannot be
 * restored, and tabs already saved here, are reported back instead of being
 * dropped silently. The browser tabs themselves are never touched.
 */
export function saveTabs(
  db: Database,
  workspaceId: string,
  liveTabs: LiveTab[],
  options: { allowDuplicates?: boolean } = {},
): SaveTabsResult {
  const workspace = requireWorkspace(db, workspaceId);
  const seen = new Set(db.tabs.filter((t) => t.workspace_id === workspaceId).map((t) => t.url));
  const root = group(db, workspaceId, null);
  const result: SaveTabsResult = { saved: [], skipped: [] };

  for (const live of [...liveTabs].sort((a, b) => a.index - b.index)) {
    const kind = classifyUrl(live.url);
    if (kind !== 'restorable') {
      result.skipped.push({ url: live.url, title: live.title, reason: kind });
      continue;
    }
    if (!options.allowDuplicates && seen.has(live.url)) {
      result.skipped.push({ url: live.url, title: live.title, reason: 'duplicate' });
      continue;
    }
    seen.add(live.url);
    const tab = makeTab(workspaceId, root.length + result.saved.length, live);
    result.saved.push(tab);
  }
  db.tabs.push(...result.saved);
  workspace.updated_at = nowIso();
  return result;
}

export function addTab(
  db: Database,
  workspaceId: string,
  input: { url: string; title?: string; favicon_url?: string | null },
): SavedTab {
  const workspace = requireWorkspace(db, workspaceId);
  const url = input.url.trim();
  const kind = classifyUrl(url);
  if (kind === 'invalid') throw validation('That does not look like a web address.');
  if (kind !== 'restorable') throw validation('Only web pages (http or https) can be saved.');
  if (db.tabs.some((t) => t.workspace_id === workspaceId && t.url === url)) {
    throw validation(`That page is already saved in ${workspace.name}.`);
  }
  const tab = makeTab(workspaceId, group(db, workspaceId, null).length, {
    url,
    title: input.title ?? '',
    favicon_url: input.favicon_url ?? null,
  });
  db.tabs.push(tab);
  workspace.updated_at = nowIso();
  return tab;
}

export function renameTab(db: Database, tabId: string, title: string): SavedTab {
  const tab = requireTab(db, tabId);
  const clean = title.trim();
  if (!clean) throw validation('A tab needs a title.');
  tab.title = clean;
  return tab;
}

/** Removes the saved copy only. Nothing in the browser is closed. */
export function removeTab(db: Database, tabId: string): void {
  const tab = requireTab(db, tabId);
  db.tabs = db.tabs.filter((t) => t.id !== tabId);
  renumber(group(db, tab.workspace_id, tab.collection_id));
}

export function togglePin(db: Database, tabId: string, pinned?: boolean): SavedTab {
  const tab = requireTab(db, tabId);
  tab.is_pinned = pinned ?? !tab.is_pinned;
  return tab;
}

export function markTabOpened(db: Database, tabId: string): void {
  requireTab(db, tabId).last_opened_at = nowIso();
}

export function reorderTab(db: Database, tabId: string, toIndex: number): void {
  const tab = requireTab(db, tabId);
  const list = group(db, tab.workspace_id, tab.collection_id);
  const from = list.findIndex((t) => t.id === tabId);
  list.splice(from, 1);
  list.splice(Math.max(0, Math.min(toIndex, list.length)), 0, tab);
  renumber(list);
}

export function moveTabToWorkspace(db: Database, tabId: string, targetWorkspaceId: string): SavedTab {
  const tab = requireTab(db, tabId);
  const target = requireWorkspace(db, targetWorkspaceId);
  if (tab.workspace_id === targetWorkspaceId) return tab;
  if (db.tabs.some((t) => t.workspace_id === targetWorkspaceId && t.url === tab.url)) {
    throw validation(`That page is already saved in ${target.name}.`);
  }
  const sourceWorkspace = tab.workspace_id;
  const sourceCollection = tab.collection_id;
  const position = group(db, targetWorkspaceId, null).length;
  tab.workspace_id = targetWorkspaceId;
  tab.collection_id = null;
  tab.position = position;
  renumber(group(db, sourceWorkspace, sourceCollection));
  target.updated_at = nowIso();
  return tab;
}

// ---- collections ----

export function createCollection(db: Database, workspaceId: string, name: string): TabCollection {
  requireWorkspace(db, workspaceId);
  const collection: TabCollection = {
    id: newId(),
    workspace_id: workspaceId,
    name: cleanName(name, 'collection'),
    position: db.collections.filter((c) => c.workspace_id === workspaceId).length,
  };
  db.collections.push(collection);
  return collection;
}

export function renameCollection(db: Database, collectionId: string, name: string): TabCollection {
  const collection = requireCollection(db, collectionId);
  collection.name = cleanName(name, 'collection');
  return collection;
}

/** Tabs in the collection move back to the workspace root. They are not deleted. */
export function deleteCollection(db: Database, collectionId: string): number {
  const collection = requireCollection(db, collectionId);
  const members = group(db, collection.workspace_id, collection.id);
  const root = group(db, collection.workspace_id, null);
  members.forEach((tab, i) => {
    tab.collection_id = null;
    tab.position = root.length + i;
  });
  db.collections = db.collections.filter((c) => c.id !== collectionId);
  db.collections
    .filter((c) => c.workspace_id === collection.workspace_id)
    .sort((a, b) => a.position - b.position)
    .forEach((c, i) => {
      c.position = i;
    });
  return members.length;
}

export function moveTabToCollection(db: Database, tabId: string, collectionId: string | null): SavedTab {
  const tab = requireTab(db, tabId);
  if (collectionId !== null) {
    const collection = requireCollection(db, collectionId);
    if (collection.workspace_id !== tab.workspace_id) throw validation('A collection belongs to one workspace.');
  }
  if (tab.collection_id === collectionId) return tab;
  const oldCollection = tab.collection_id;
  const position = group(db, tab.workspace_id, collectionId).length;
  tab.collection_id = collectionId;
  tab.position = position;
  renumber(group(db, tab.workspace_id, oldCollection));
  return tab;
}

/**
 * Puts a tab into a collection (or the workspace root with null) at a place in
 * its order. Without an index it goes to the end. Drag and drop and "move to
 * collection" both use this.
 */
export function placeTab(db: Database, tabId: string, collectionId: string | null, index: number = Infinity): SavedTab {
  const tab = requireTab(db, tabId);
  moveTabToCollection(db, tabId, collectionId);
  reorderTab(db, tabId, index);
  return tab;
}

export function reorderCollection(db: Database, collectionId: string, toIndex: number): void {
  const collection = requireCollection(db, collectionId);
  const list = getCollections(db, collection.workspace_id);
  list.splice(list.indexOf(collection), 1);
  list.splice(Math.max(0, Math.min(toIndex, list.length)), 0, collection);
  list.forEach((c, i) => {
    c.position = i;
  });
}
