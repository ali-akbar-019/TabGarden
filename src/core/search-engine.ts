import type { Database, SavedTab, Workspace } from '@/types/models';
import { getDomain } from '@/lib/url';

export interface SearchFilters {
  /** Only list pinned saved tabs. */
  pinnedOnly?: boolean;
  archived?: 'exclude' | 'include' | 'only';
}

export interface WorkspaceResult {
  workspace: Workspace;
  score: number;
}

export interface TabResult {
  tab: SavedTab;
  workspace: Workspace;
  score: number;
}

export interface SearchResults {
  query: string;
  workspaces: WorkspaceResult[];
  tabs: TabResult[];
  counts: { workspaces: number; tabs: number; total: number };
}

export function normalize(text: string): string {
  return text.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function tokenize(query: string): string[] {
  return normalize(query).split(/\s+/).filter(Boolean);
}

/** Every token must match somewhere. Returns null for no match. */
function scoreTokens(tokens: string[], fields: { text: string; weight: number }[]): number | null {
  let total = 0;
  for (const token of tokens) {
    let best = 0;
    for (const field of fields) {
      const at = field.text.indexOf(token);
      if (at === -1) continue;
      best = Math.max(best, field.weight + (at === 0 ? 1 : 0));
    }
    if (best === 0) return null;
    total += best;
  }
  return total;
}

export function search(db: Database, query: string, filters: SearchFilters = {}): SearchResults {
  const tokens = tokenize(query);
  const mode = filters.archived ?? 'exclude';
  const visible = db.workspaces.filter((w) =>
    mode === 'include' ? true : mode === 'only' ? w.is_archived : !w.is_archived,
  );
  const byId = new Map(visible.map((w) => [w.id, w]));

  const workspaces: WorkspaceResult[] = [];
  if (!filters.pinnedOnly) {
    for (const workspace of visible) {
      const score =
        tokens.length === 0
          ? 1
          : scoreTokens(tokens, [
              { text: normalize(workspace.name), weight: 4 },
              { text: normalize(workspace.description), weight: 1 },
            ]);
      if (score !== null) workspaces.push({ workspace, score });
    }
  }

  const tabs: TabResult[] = [];
  if (tokens.length > 0 || filters.pinnedOnly) {
    for (const tab of db.tabs) {
      const workspace = byId.get(tab.workspace_id);
      if (!workspace) continue;
      if (filters.pinnedOnly && !tab.is_pinned) continue;
      const score =
        tokens.length === 0
          ? 1
          : scoreTokens(tokens, [
              { text: normalize(tab.title), weight: 3 },
              { text: normalize(getDomain(tab.url)), weight: 2 },
              { text: normalize(tab.url), weight: 1 },
            ]);
      if (score !== null) tabs.push({ tab, workspace, score });
    }
  }

  workspaces.sort((a, b) => b.score - a.score || a.workspace.name.localeCompare(b.workspace.name));
  tabs.sort((a, b) => b.score - a.score || a.tab.title.localeCompare(b.tab.title));
  return {
    query,
    workspaces,
    tabs,
    counts: { workspaces: workspaces.length, tabs: tabs.length, total: workspaces.length + tabs.length },
  };
}
