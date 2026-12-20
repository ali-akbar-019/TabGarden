export type WorkspaceColor = 'sage' | 'blue-gray' | 'terracotta' | 'olive' | 'ochre' | 'plum';

export const WORKSPACE_COLORS: readonly WorkspaceColor[] = [
  'sage',
  'blue-gray',
  'terracotta',
  'olive',
  'ochre',
  'plum',
];

export type WorkspaceIcon =
  | 'graduation-cap'
  | 'code'
  | 'book-open'
  | 'leaf'
  | 'briefcase'
  | 'shopping-bag'
  | 'music'
  | 'home'
  | 'flask'
  | 'globe'
  | 'folder'
  | 'star';

export const WORKSPACE_ICONS: readonly WorkspaceIcon[] = [
  'graduation-cap',
  'code',
  'book-open',
  'leaf',
  'briefcase',
  'shopping-bag',
  'music',
  'home',
  'flask',
  'globe',
  'folder',
  'star',
];

/** ISO 8601 timestamp string. */
export type IsoDate = string;

export interface Workspace {
  id: string;
  name: string;
  description: string;
  color: WorkspaceColor;
  icon: WorkspaceIcon;
  created_at: IsoDate;
  updated_at: IsoDate;
  last_used_at: IsoDate;
  is_archived: boolean;
  archived_at: IsoDate | null;
}

export interface SavedTab {
  id: string;
  workspace_id: string;
  /** Collection this tab belongs to, or null for the workspace root. */
  collection_id: string | null;
  url: string;
  title: string;
  favicon_url: string | null;
  position: number;
  is_pinned: boolean;
  created_at: IsoDate;
  last_opened_at: IsoDate | null;
}

export interface SnapshotTab {
  url: string;
  title: string;
  favicon_url: string | null;
  is_pinned: boolean;
}

export interface SessionSnapshot {
  id: string;
  workspace_id: string | null;
  name: string;
  created_at: IsoDate;
  active_tab_index: number;
  tabs: SnapshotTab[];
}

export interface TabCollection {
  id: string;
  workspace_id: string;
  name: string;
  position: number;
}

export type RestoreBehavior = 'ask' | 'current-window' | 'new-window';
export type ThemePreference = 'light' | 'system';

export interface Settings {
  restore_behavior: RestoreBehavior;
  /** Ask for confirmation before opening this many tabs or more. */
  large_session_threshold: number;
  /** Maximum snapshots kept per workspace. 0 (the default) keeps everything. */
  snapshot_retention: number;
  theme: ThemePreference;
}

export const DEFAULT_SETTINGS: Settings = {
  restore_behavior: 'ask',
  large_session_threshold: 20,
  snapshot_retention: 0,
  theme: 'light',
};

export interface Database {
  workspaces: Workspace[];
  tabs: SavedTab[];
  snapshots: SessionSnapshot[];
  collections: TabCollection[];
  settings: Settings;
}

export const SCHEMA_VERSION = 1;

export function emptyDatabase(): Database {
  return {
    workspaces: [],
    tabs: [],
    snapshots: [],
    collections: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export interface WorkspaceSuggestion {
  name: string;
  description: string;
  color: WorkspaceColor;
  icon: WorkspaceIcon;
}

/** Offered to the user on first launch. Never created without consent. */
export const DEFAULT_WORKSPACE_SUGGESTIONS: readonly WorkspaceSuggestion[] = [
  { name: 'University', description: 'Lectures, assignments, and study resources.', color: 'sage', icon: 'graduation-cap' },
  { name: 'Development', description: 'Documentation, repositories, and coding resources.', color: 'blue-gray', icon: 'code' },
  { name: 'Research', description: 'Articles, papers, and reference material.', color: 'terracotta', icon: 'book-open' },
  { name: 'Personal', description: 'Everyday browsing and personal interests.', color: 'olive', icon: 'leaf' },
];
