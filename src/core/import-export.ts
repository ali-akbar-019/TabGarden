import { newId, nowIso } from '@/lib/id';
import { classifyUrl } from '@/lib/url';
import {
  WORKSPACE_COLORS,
  WORKSPACE_ICONS,
  type Database,
  type SavedTab,
  type SessionSnapshot,
  type SnapshotTab,
  type TabCollection,
  type Workspace,
  type WorkspaceColor,
  type WorkspaceIcon,
} from '@/types/models';
import { deleteWorkspace } from './workspace-manager';

export const EXPORT_FORMAT = 'tabgarden-export';
export const EXPORT_VERSION = 1;
const MAX_WORKSPACES = 500;
const MAX_TABS_PER_WORKSPACE = 5000;

export interface ExportedWorkspace extends Workspace {
  collections: TabCollection[];
  tabs: SavedTab[];
  snapshots: SessionSnapshot[];
}

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exported_at: string;
  workspaces: ExportedWorkspace[];
}

export function exportWorkspaces(db: Database, workspaceIds?: string[]): ExportFile {
  const chosen = db.workspaces.filter((w) => !workspaceIds || workspaceIds.includes(w.id));
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exported_at: nowIso(),
    workspaces: chosen.map((workspace) => ({
      ...workspace,
      collections: db.collections.filter((c) => c.workspace_id === workspace.id),
      tabs: db.tabs.filter((t) => t.workspace_id === workspace.id).sort((a, b) => a.position - b.position),
      snapshots: db.snapshots.filter((s) => s.workspace_id === workspace.id),
    })),
  };
}

export function serializeExport(file: ExportFile): string {
  return JSON.stringify(file, null, 2);
}

export function exportFileName(date = new Date()): string {
  return `tabgarden-export-${date.toISOString().slice(0, 10)}.json`;
}

// ---- validation ----

export type ImportValidation =
  | { ok: true; data: ExportFile; warnings: string[] }
  | { ok: false; errors: string[] };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const date = (v: unknown): string => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : nowIso());

export function parseImportText(text: string): ImportValidation {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['That file is not valid JSON.'] };
  }
  return validateImport(parsed);
}

export function validateImport(input: unknown): ImportValidation {
  if (!isObj(input) || input.format !== EXPORT_FORMAT) {
    return { ok: false, errors: ['This is not a TabGarden export file.'] };
  }
  if (typeof input.version !== 'number' || input.version < 1) {
    return { ok: false, errors: ['The export file has no valid version.'] };
  }
  if (input.version > EXPORT_VERSION) {
    return { ok: false, errors: ['This file was made by a newer version of TabGarden. Update TabGarden and try again.'] };
  }
  if (!Array.isArray(input.workspaces)) {
    return { ok: false, errors: ['The export file has no workspaces list.'] };
  }
  if (input.workspaces.length > MAX_WORKSPACES) {
    return { ok: false, errors: [`The file has more than ${MAX_WORKSPACES} workspaces, which is too many to import at once.`] };
  }

  const warnings: string[] = [];
  const workspaces: ExportedWorkspace[] = [];

  input.workspaces.forEach((raw, index) => {
    const label = `Workspace ${index + 1}`;
    if (!isObj(raw) || !str(raw.name).trim()) {
      warnings.push(`${label} was skipped because it has no name.`);
      return;
    }
    const name = str(raw.name).trim().slice(0, 60);
    const id = str(raw.id) || newId();
    const color = WORKSPACE_COLORS.includes(raw.color as WorkspaceColor) ? (raw.color as WorkspaceColor) : 'sage';
    const icon = WORKSPACE_ICONS.includes(raw.icon as WorkspaceIcon) ? (raw.icon as WorkspaceIcon) : 'folder';
    if (color !== raw.color) warnings.push(`${name}: unknown color, using sage.`);
    if (icon !== raw.icon) warnings.push(`${name}: unknown icon, using folder.`);

    const collections: TabCollection[] = [];
    if (Array.isArray(raw.collections)) {
      raw.collections.forEach((c, i) => {
        if (isObj(c) && str(c.name).trim()) {
          collections.push({ id: str(c.id) || newId(), workspace_id: id, name: str(c.name).trim().slice(0, 60), position: i });
        }
      });
    }
    const collectionIds = new Set(collections.map((c) => c.id));

    const tabs: SavedTab[] = [];
    const rawTabs = Array.isArray(raw.tabs) ? raw.tabs.slice(0, MAX_TABS_PER_WORKSPACE) : [];
    if (Array.isArray(raw.tabs) && raw.tabs.length > MAX_TABS_PER_WORKSPACE) {
      warnings.push(`${name}: only the first ${MAX_TABS_PER_WORKSPACE} tabs were read.`);
    }
    for (const t of rawTabs) {
      if (!isObj(t)) continue;
      const url = str(t.url).trim();
      const kind = classifyUrl(url);
      if (kind !== 'restorable') {
        warnings.push(`${name}: skipped ${url || 'an empty address'} (${kind === 'invalid' ? 'not a valid address' : 'cannot be restored'}).`);
        continue;
      }
      tabs.push({
        id: str(t.id) || newId(),
        workspace_id: id,
        collection_id: typeof t.collection_id === 'string' && collectionIds.has(t.collection_id) ? t.collection_id : null,
        url,
        title: str(t.title).trim() || url,
        favicon_url: typeof t.favicon_url === 'string' && t.favicon_url ? t.favicon_url : null,
        position: typeof t.position === 'number' ? t.position : tabs.length,
        is_pinned: t.is_pinned === true,
        created_at: date(t.created_at),
        last_opened_at: typeof t.last_opened_at === 'string' ? date(t.last_opened_at) : null,
      });
    }
    renumberByGroup(tabs);

    const snapshots: SessionSnapshot[] = [];
    if (Array.isArray(raw.snapshots)) {
      for (const s of raw.snapshots) {
        if (!isObj(s) || !Array.isArray(s.tabs)) continue;
        const snapTabs: SnapshotTab[] = [];
        for (const t of s.tabs) {
          if (isObj(t) && classifyUrl(str(t.url)) === 'restorable') {
            snapTabs.push({
              url: str(t.url),
              title: str(t.title) || str(t.url),
              favicon_url: typeof t.favicon_url === 'string' && t.favicon_url ? t.favicon_url : null,
              is_pinned: t.is_pinned === true,
            });
          }
        }
        if (snapTabs.length === 0) {
          warnings.push(`${name}: skipped a snapshot with no restorable tabs.`);
          continue;
        }
        const active = typeof s.active_tab_index === 'number' ? s.active_tab_index : 0;
        snapshots.push({
          id: str(s.id) || newId(),
          workspace_id: id,
          name: str(s.name).trim() || 'Imported snapshot',
          created_at: date(s.created_at),
          active_tab_index: Math.max(0, Math.min(active, snapTabs.length - 1)),
          tabs: snapTabs,
        });
      }
    }

    const archived = raw.is_archived === true;
    workspaces.push({
      id,
      name,
      description: str(raw.description).trim().slice(0, 280),
      color,
      icon,
      created_at: date(raw.created_at),
      updated_at: date(raw.updated_at),
      last_used_at: date(raw.last_used_at),
      is_archived: archived,
      archived_at: archived ? date(raw.archived_at) : null,
      collections,
      tabs,
      snapshots,
    });
  });

  if (workspaces.length === 0) {
    return { ok: false, errors: ['There is nothing to import in this file.', ...warnings] };
  }
  return {
    ok: true,
    warnings,
    data: { format: EXPORT_FORMAT, version: EXPORT_VERSION, exported_at: date(input.exported_at), workspaces },
  };
}

function renumberByGroup(tabs: SavedTab[]): void {
  const groups = new Map<string, SavedTab[]>();
  for (const tab of tabs) {
    const key = tab.collection_id ?? '';
    groups.set(key, [...(groups.get(key) ?? []), tab]);
  }
  for (const list of groups.values()) {
    list.sort((a, b) => a.position - b.position).forEach((tab, i) => (tab.position = i));
  }
}

// ---- applying ----

export type ConflictKind = 'none' | 'same-id' | 'same-name';

export interface ImportPlanItem {
  importId: string;
  name: string;
  tabCount: number;
  conflict: ConflictKind;
  existingId: string | null;
}

export type Resolution = 'skip' | 'replace' | 'duplicate';

/** Shows which imported workspaces collide with existing ones, so the user can decide. */
export function planImport(db: Database, data: ExportFile): ImportPlanItem[] {
  return data.workspaces.map((w) => {
    const sameId = db.workspaces.find((e) => e.id === w.id);
    const sameName = db.workspaces.find((e) => e.name.toLowerCase() === w.name.toLowerCase());
    const existing = sameId ?? sameName ?? null;
    return {
      importId: w.id,
      name: w.name,
      tabCount: w.tabs.length,
      conflict: sameId ? 'same-id' : sameName ? 'same-name' : 'none',
      existingId: existing?.id ?? null,
    };
  });
}

export interface ImportSummary {
  created: number;
  replaced: number;
  skipped: number;
}

/**
 * Existing workspaces are never overwritten unless the caller passes
 * 'replace' for that workspace after the user confirmed. Without a choice,
 * a conflicting workspace is imported as a separate copy.
 */
export function applyImport(
  db: Database,
  data: ExportFile,
  resolutions: Record<string, Resolution> = {},
): ImportSummary {
  const summary: ImportSummary = { created: 0, replaced: 0, skipped: 0 };
  const plan = new Map(planImport(db, data).map((p) => [p.importId, p]));

  for (const incoming of data.workspaces) {
    const item = plan.get(incoming.id)!;
    const choice: Resolution = item.conflict === 'none' ? 'duplicate' : (resolutions[incoming.id] ?? 'duplicate');
    if (choice === 'skip') {
      summary.skipped += 1;
      continue;
    }
    let name = incoming.name;
    if (choice === 'replace' && item.existingId) {
      deleteWorkspace(db, item.existingId);
      summary.replaced += 1;
    } else {
      if (item.conflict !== 'none') name = `${incoming.name} (imported)`;
      summary.created += 1;
    }

    const workspaceId = newId();
    const collectionIds = new Map<string, string>();
    const { collections, tabs, snapshots, ...base } = incoming;
    db.workspaces.push({ ...base, id: workspaceId, name });
    for (const c of collections) {
      const id = newId();
      collectionIds.set(c.id, id);
      db.collections.push({ ...c, id, workspace_id: workspaceId });
    }
    for (const t of tabs) {
      db.tabs.push({
        ...t,
        id: newId(),
        workspace_id: workspaceId,
        collection_id: t.collection_id ? (collectionIds.get(t.collection_id) ?? null) : null,
      });
    }
    for (const s of snapshots) {
      db.snapshots.push({ ...s, id: newId(), workspace_id: workspaceId });
    }
  }
  return summary;
}
