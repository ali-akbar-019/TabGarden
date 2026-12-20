import type { BrowserAdapter } from '@/browser/browser-adapter';
import type { StorageManager } from '@/storage/storage-manager';
import { requireSnapshot, requireTab, requireWorkspace } from './lookup';
import {
  createSnapshot,
  executeRestore,
  planRestore,
  snapshotSource,
  type CreateSnapshotResult,
  type RestorePlan,
  type RestoreProgress,
  type RestoreResult,
  type RestoreTarget,
} from './session-manager';
import { markTabOpened, saveTabs, getAllWorkspaceTabs, type SaveTabsResult } from './tab-manager';
import { touchWorkspace } from './workspace-manager';

export interface PlanRequest {
  target?: RestoreTarget;
  skipAlreadyOpen?: boolean;
}

/**
 * Connects storage and the browser for operations that need both. Everything
 * that only edits saved data is a pure function in the other core modules,
 * called inside storage.transaction().
 */
export class Garden {
  constructor(
    private readonly storage: StorageManager,
    private readonly browser: BrowserAdapter,
  ) {}

  async saveCurrentTabs(workspaceId: string, options: { allowDuplicates?: boolean } = {}): Promise<SaveTabsResult> {
    const live = await this.browser.getCurrentWindowTabs();
    return this.storage.transaction((db) => saveTabs(db, workspaceId, live, options));
  }

  async snapshotCurrentWindow(workspaceId: string | null, name?: string): Promise<CreateSnapshotResult> {
    const live = await this.browser.getCurrentWindowTabs();
    return this.storage.transaction((db) => createSnapshot(db, { workspaceId, name, tabs: live }));
  }

  async planWorkspaceRestore(workspaceId: string, request: PlanRequest = {}): Promise<RestorePlan> {
    const db = await this.storage.read();
    requireWorkspace(db, workspaceId);
    const tabs = getAllWorkspaceTabs(db, workspaceId);
    return this.plan({ tabs, activeIndex: tabs.length ? 0 : null }, db.settings, request);
  }

  async planSnapshotRestore(snapshotId: string, request: PlanRequest = {}): Promise<RestorePlan> {
    const db = await this.storage.read();
    return this.plan(snapshotSource(requireSnapshot(db, snapshotId)), db.settings, request);
  }

  private async plan(
    source: Parameters<typeof planRestore>[0],
    settings: Parameters<typeof planRestore>[1],
    request: PlanRequest,
  ): Promise<RestorePlan> {
    const open = await this.browser.getCurrentWindowTabs();
    return planRestore(source, settings, {
      target: request.target ?? 'current-window',
      skipAlreadyOpen: request.skipAlreadyOpen,
      openUrls: new Set(open.map((t) => t.url)),
    });
  }

  /** Runs a plan the user has already seen and confirmed. */
  async restoreWorkspace(
    workspaceId: string,
    plan: RestorePlan,
    onProgress?: (progress: RestoreProgress) => void,
  ): Promise<RestoreResult> {
    const result = await executeRestore(this.browser, plan, onProgress);
    if (result.opened > 0 || plan.alreadyOpen.length > 0) {
      await this.storage.transaction((db) => touchWorkspace(db, workspaceId));
    }
    return result;
  }

  async restoreSnapshot(
    snapshotId: string,
    plan: RestorePlan,
    onProgress?: (progress: RestoreProgress) => void,
  ): Promise<RestoreResult> {
    const db = await this.storage.read();
    const snapshot = requireSnapshot(db, snapshotId);
    const result = await executeRestore(this.browser, plan, onProgress);
    if (snapshot.workspace_id && result.opened > 0) {
      const workspaceId = snapshot.workspace_id;
      await this.storage.transaction((d) => {
        if (d.workspaces.some((w) => w.id === workspaceId)) touchWorkspace(d, workspaceId);
      });
    }
    return result;
  }

  /** Opens one saved tab, or switches to it when it is already open. */
  async openSavedTab(tabId: string): Promise<'opened' | 'focused'> {
    const db = await this.storage.read();
    const tab = requireTab(db, tabId);
    const existing = await this.browser.findOpenTab(tab.url);
    let outcome: 'opened' | 'focused';
    if (existing?.id != null) {
      await this.browser.focusTab(existing.id);
      outcome = 'focused';
    } else {
      await this.browser.openTab(tab.url, { active: true });
      outcome = 'opened';
    }
    await this.storage.transaction((d) => {
      if (d.tabs.some((t) => t.id === tabId)) markTabOpened(d, tabId);
    });
    return outcome;
  }
}
