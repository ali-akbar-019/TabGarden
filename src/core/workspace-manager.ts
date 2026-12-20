import { newId, nowIso } from '@/lib/id';
import {
  DEFAULT_WORKSPACE_SUGGESTIONS,
  WORKSPACE_COLORS,
  WORKSPACE_ICONS,
  type Database,
  type Workspace,
  type WorkspaceColor,
  type WorkspaceIcon,
} from '@/types/models';
import { validation } from './errors';
import { requireWorkspace } from './lookup';

export const NAME_MAX = 60;
export const DESCRIPTION_MAX = 280;

export interface WorkspaceInput {
  name: string;
  description?: string;
  color?: WorkspaceColor;
  icon?: WorkspaceIcon;
}

export function cleanName(raw: string, label = 'workspace'): string {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (!name) throw validation(`Give your ${label} a name.`);
  if (name.length > NAME_MAX) throw validation(`Keep the ${label} name under ${NAME_MAX} characters.`);
  return name;
}

function cleanDescription(raw: string): string {
  const text = raw.trim();
  if (text.length > DESCRIPTION_MAX) throw validation(`Keep the description under ${DESCRIPTION_MAX} characters.`);
  return text;
}

function checkColor(color: WorkspaceColor): WorkspaceColor {
  if (!WORKSPACE_COLORS.includes(color)) throw validation('Choose one of the available colors.');
  return color;
}

function checkIcon(icon: WorkspaceIcon): WorkspaceIcon {
  if (!WORKSPACE_ICONS.includes(icon)) throw validation('Choose one of the available icons.');
  return icon;
}

export function createWorkspace(db: Database, input: WorkspaceInput): Workspace {
  const now = nowIso();
  const workspace: Workspace = {
    id: newId(),
    name: cleanName(input.name),
    description: cleanDescription(input.description ?? ''),
    color: checkColor(input.color ?? WORKSPACE_COLORS[db.workspaces.length % WORKSPACE_COLORS.length]!),
    icon: checkIcon(input.icon ?? 'folder'),
    created_at: now,
    updated_at: now,
    last_used_at: now,
    is_archived: false,
    archived_at: null,
  };
  db.workspaces.push(workspace);
  return workspace;
}

/** Creates the suggested workspaces the user picked by name. */
export function createFromSuggestions(db: Database, names: string[]): Workspace[] {
  const picked = DEFAULT_WORKSPACE_SUGGESTIONS.filter((s) => names.includes(s.name));
  return picked.map((s) => createWorkspace(db, s));
}

export function updateWorkspace(db: Database, id: string, patch: Partial<WorkspaceInput>): Workspace {
  const workspace = requireWorkspace(db, id);
  if (patch.name !== undefined) workspace.name = cleanName(patch.name);
  if (patch.description !== undefined) workspace.description = cleanDescription(patch.description);
  if (patch.color !== undefined) workspace.color = checkColor(patch.color);
  if (patch.icon !== undefined) workspace.icon = checkIcon(patch.icon);
  workspace.updated_at = nowIso();
  return workspace;
}

export function touchWorkspace(db: Database, id: string): void {
  requireWorkspace(db, id).last_used_at = nowIso();
}

export function archiveWorkspace(db: Database, id: string): Workspace {
  const workspace = requireWorkspace(db, id);
  const now = nowIso();
  workspace.is_archived = true;
  workspace.archived_at = now;
  workspace.updated_at = now;
  return workspace;
}

export function unarchiveWorkspace(db: Database, id: string): Workspace {
  const workspace = requireWorkspace(db, id);
  workspace.is_archived = false;
  workspace.archived_at = null;
  workspace.updated_at = nowIso();
  return workspace;
}

export interface DeletionSummary {
  tabs: number;
  collections: number;
  snapshots: number;
}

/** What deleting a workspace would remove. Shown in the confirmation dialog. */
export function describeWorkspaceDeletion(db: Database, id: string): DeletionSummary {
  requireWorkspace(db, id);
  return {
    tabs: db.tabs.filter((t) => t.workspace_id === id).length,
    collections: db.collections.filter((c) => c.workspace_id === id).length,
    snapshots: db.snapshots.filter((s) => s.workspace_id === id).length,
  };
}

/** Callers must confirm with the user first. Only TabGarden data is removed. */
export function deleteWorkspace(db: Database, id: string): DeletionSummary {
  const summary = describeWorkspaceDeletion(db, id);
  db.workspaces = db.workspaces.filter((w) => w.id !== id);
  db.tabs = db.tabs.filter((t) => t.workspace_id !== id);
  db.collections = db.collections.filter((c) => c.workspace_id !== id);
  db.snapshots = db.snapshots.filter((s) => s.workspace_id !== id);
  return summary;
}

export type WorkspaceSort = 'name' | 'created' | 'last_used';

export interface ListOptions {
  archived?: boolean;
  sortBy?: WorkspaceSort;
  direction?: 'asc' | 'desc';
}

export function listWorkspaces(db: Database, options: ListOptions = {}): Workspace[] {
  const { archived = false, sortBy = 'last_used' } = options;
  const direction = options.direction ?? (sortBy === 'name' ? 'asc' : 'desc');
  const sign = direction === 'asc' ? 1 : -1;
  const compare = (a: Workspace, b: Workspace): number => {
    if (sortBy === 'name') return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    if (sortBy === 'created') return a.created_at.localeCompare(b.created_at);
    return a.last_used_at.localeCompare(b.last_used_at);
  };
  return db.workspaces
    .filter((w) => w.is_archived === archived)
    .sort((a, b) => sign * compare(a, b));
}

export function recentWorkspaces(db: Database, limit = 4): Workspace[] {
  return listWorkspaces(db, { sortBy: 'last_used' }).slice(0, limit);
}

export function tabCount(db: Database, workspaceId: string): number {
  return db.tabs.filter((t) => t.workspace_id === workspaceId).length;
}
