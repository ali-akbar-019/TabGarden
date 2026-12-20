import type { BrowserAdapter, LiveTab } from '@/browser/browser-adapter';
import { newId, nowIso } from '@/lib/id';
import { classifyUrl } from '@/lib/url';
import type { Database, SessionSnapshot, Settings, SnapshotTab } from '@/types/models';
import { validation } from './errors';
import { requireSnapshot, requireWorkspace } from './lookup';
import type { SkippedTab } from './tab-manager';

const SNAPSHOT_NAME_MAX = 80;

function snapshotName(raw: string | undefined): string {
  const name = (raw ?? '').trim();
  if (name.length > SNAPSHOT_NAME_MAX) throw validation(`Keep the snapshot name under ${SNAPSHOT_NAME_MAX} characters.`);
  if (name) return name;
  return `Snapshot ${new Date().toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}`;
}

export interface CreateSnapshotInput {
  workspaceId: string | null;
  name?: string;
  tabs: LiveTab[];
}

export interface CreateSnapshotResult {
  snapshot: SessionSnapshot;
  skipped: SkippedTab[];
  /** Older snapshots removed because the user set a retention limit. */
  pruned: number;
}

/**
 * Saves the window as it is: URLs, order and the active tab. Pages that cannot
 * be reopened are reported, not silently dropped.
 */
export function createSnapshot(db: Database, input: CreateSnapshotInput): CreateSnapshotResult {
  if (input.workspaceId !== null) requireWorkspace(db, input.workspaceId);
  const ordered = [...input.tabs].sort((a, b) => a.index - b.index);
  const kept: SnapshotTab[] = [];
  const skipped: SkippedTab[] = [];
  let activeIndex = 0;
  let activeSeen = false;

  for (const live of ordered) {
    const kind = classifyUrl(live.url);
    if (kind !== 'restorable') {
      skipped.push({ url: live.url, title: live.title, reason: kind });
      continue;
    }
    if (live.active && !activeSeen) {
      activeIndex = kept.length;
      activeSeen = true;
    }
    kept.push({ url: live.url, title: live.title, favicon_url: live.favicon_url, is_pinned: live.pinned });
  }
  if (kept.length === 0) throw validation('There are no pages to save in this window.');

  const snapshot: SessionSnapshot = {
    id: newId(),
    workspace_id: input.workspaceId,
    name: snapshotName(input.name),
    created_at: nowIso(),
    active_tab_index: Math.min(activeIndex, kept.length - 1),
    tabs: kept,
  };
  db.snapshots.push(snapshot);
  const pruned = pruneSnapshots(db, snapshot.workspace_id, db.settings.snapshot_retention, snapshot.id);
  return { snapshot, skipped, pruned };
}

/**
 * Applies the user's own retention limit. A limit of 0 keeps everything.
 * The snapshot just created is never removed.
 */
export function pruneSnapshots(db: Database, workspaceId: string | null, limit: number, keepId?: string): number {
  if (limit <= 0) return 0;
  const mine = newestFirst(db.snapshots.filter((s) => s.workspace_id === workspaceId));
  const doomed = mine.slice(limit).filter((s) => s.id !== keepId);
  if (doomed.length === 0) return 0;
  const ids = new Set(doomed.map((s) => s.id));
  db.snapshots = db.snapshots.filter((s) => !ids.has(s.id));
  return doomed.length;
}

export function renameSnapshot(db: Database, id: string, name: string): SessionSnapshot {
  const snapshot = requireSnapshot(db, id);
  const clean = name.trim();
  if (!clean) throw validation('Give the snapshot a name.');
  if (clean.length > SNAPSHOT_NAME_MAX) throw validation(`Keep the snapshot name under ${SNAPSHOT_NAME_MAX} characters.`);
  snapshot.name = clean;
  return snapshot;
}

/** Callers must confirm with the user first. */
export function deleteSnapshot(db: Database, id: string): void {
  requireSnapshot(db, id);
  db.snapshots = db.snapshots.filter((s) => s.id !== id);
}

export function listSnapshots(db: Database, workspaceId?: string | null): SessionSnapshot[] {
  return newestFirst(db.snapshots.filter((s) => workspaceId === undefined || s.workspace_id === workspaceId));
}

/** Newest first. Snapshots made in the same millisecond keep insertion order, later is newer. */
function newestFirst(list: SessionSnapshot[]): SessionSnapshot[] {
  return list
    .map((snapshot, order) => ({ snapshot, order }))
    .sort((a, b) => b.snapshot.created_at.localeCompare(a.snapshot.created_at) || b.order - a.order)
    .map((entry) => entry.snapshot);
}

// ---- restore ----

export type RestoreTarget = 'current-window' | 'new-window';

export interface RestoreSource {
  tabs: { url: string; title: string }[];
  /** Index into tabs of the tab to leave active, or null for none. */
  activeIndex: number | null;
}

export interface PlannedTab {
  url: string;
  title: string;
}

export interface RestorePlan {
  target: RestoreTarget;
  /** Tabs that will be opened, in order. */
  toOpen: PlannedTab[];
  /** Saved tabs left alone because they are already open in this window. */
  alreadyOpen: PlannedTab[];
  skipped: SkippedTab[];
  activeUrl: string | null;
  /** True when the count reaches the user's large session threshold. */
  needsConfirmation: boolean;
}

export interface PlanOptions {
  target: RestoreTarget;
  openUrls: ReadonlySet<string>;
  /** Defaults to true: do not duplicate tabs that are already open. */
  skipAlreadyOpen?: boolean;
}

export function planRestore(source: RestoreSource, settings: Settings, options: PlanOptions): RestorePlan {
  const skipOpen = (options.skipAlreadyOpen ?? true) && options.target === 'current-window';
  const toOpen: PlannedTab[] = [];
  const alreadyOpen: PlannedTab[] = [];
  const skipped: SkippedTab[] = [];
  const queued = new Set<string>();

  for (const tab of source.tabs) {
    const kind = classifyUrl(tab.url);
    if (kind !== 'restorable') {
      skipped.push({ url: tab.url, title: tab.title, reason: kind });
    } else if (skipOpen && options.openUrls.has(tab.url)) {
      alreadyOpen.push({ url: tab.url, title: tab.title });
    } else if (!queued.has(tab.url)) {
      queued.add(tab.url);
      toOpen.push({ url: tab.url, title: tab.title });
    }
  }

  const activeTab = source.activeIndex === null ? undefined : source.tabs[source.activeIndex];
  const threshold = settings.large_session_threshold;
  return {
    target: options.target,
    toOpen,
    alreadyOpen,
    skipped,
    activeUrl: activeTab && classifyUrl(activeTab.url) === 'restorable' ? activeTab.url : null,
    needsConfirmation: threshold > 0 && toOpen.length >= threshold,
  };
}

export function snapshotSource(snapshot: SessionSnapshot): RestoreSource {
  return { tabs: snapshot.tabs, activeIndex: snapshot.tabs.length ? snapshot.active_tab_index : null };
}

export interface RestoreProgress {
  done: number;
  total: number;
  url: string;
}

export interface RestoreFailure {
  url: string;
  message: string;
}

export interface RestoreResult {
  opened: number;
  failed: RestoreFailure[];
  /** True when only part of the plan could be opened. */
  partial: boolean;
}

/**
 * Opens the planned tabs one at a time, in order. Existing tabs are never
 * closed. A failed tab is reported and the rest still open.
 */
export async function executeRestore(
  browser: BrowserAdapter,
  plan: RestorePlan,
  onProgress?: (progress: RestoreProgress) => void,
): Promise<RestoreResult> {
  const failed: RestoreFailure[] = [];
  const tabIds = new Map<string, number>();
  let windowId: number | null = null;
  let opened = 0;
  const total = plan.toOpen.length;

  for (const [i, tab] of plan.toOpen.entries()) {
    try {
      let id: number | null;
      if (plan.target === 'new-window' && windowId === null) {
        const win = await browser.openWindow(tab.url);
        windowId = win.windowId;
        id = win.tabId;
      } else {
        id = await browser.openTab(tab.url, { active: false, windowId });
      }
      if (id !== null) tabIds.set(tab.url, id);
      opened += 1;
    } catch (error) {
      failed.push({ url: tab.url, message: error instanceof Error ? error.message : 'The tab could not be opened.' });
    }
    onProgress?.({ done: i + 1, total, url: tab.url });
  }

  await focusActive(browser, plan, tabIds);
  return { opened, failed, partial: failed.length > 0 && opened > 0 };
}

async function focusActive(browser: BrowserAdapter, plan: RestorePlan, tabIds: Map<string, number>): Promise<void> {
  if (!plan.activeUrl) return;
  try {
    const openedId = tabIds.get(plan.activeUrl);
    if (openedId !== undefined) return await browser.focusTab(openedId);
    const existing = await browser.findOpenTab(plan.activeUrl);
    if (existing?.id != null) await browser.focusTab(existing.id);
  } catch {
    // Focusing is a nicety. The tabs are already restored.
  }
}
