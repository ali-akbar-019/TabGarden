import { useState } from 'react';
import { search, type SearchFilters } from '@/core/search-engine';
import { tabCount } from '@/core/workspace-manager';
import { togglePin } from '@/core/tab-manager';
import { useApp } from '@/ui/app-context';
import { EmptyState, PageHeader, WorkspaceMark } from '@/ui/components';
import { plural } from '@/ui/format';
import { href, navigate } from '@/ui/route';
import { TabRow } from './TabRow';

export function SearchPage() {
  const { db, garden, attempt, mutate, liveTabs, toast } = useApp();
  const [query, setQuery] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [archived, setArchived] = useState<NonNullable<SearchFilters['archived']>>('exclude');
  const results = search(db, query, { pinnedOnly, archived });
  const searching = query.trim() !== '' || pinnedOnly;
  const openUrls = new Set((liveTabs ?? []).map((t) => t.url));

  return (
    <>
      <PageHeader title="Search" subtitle="Find a workspace or a saved tab by name, title or address." />
      <div className="search-bar">
        <label className="sr-only" htmlFor="search-input">
          Search workspaces and tabs
        </label>
        <input
          id="search-input"
          type="search"
          className="input input-large"
          placeholder="Search workspaces and saved tabs"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
        <div className="row">
          <label className="choice">
            <input type="checkbox" checked={pinnedOnly} onChange={(e) => setPinnedOnly(e.target.checked)} />
            Pinned tabs only
          </label>
          <label className="inline-label">
            Archived workspaces
            <select className="input input-auto" value={archived} onChange={(e) => setArchived(e.target.value as typeof archived)}>
              <option value="exclude">Hide</option>
              <option value="include">Include</option>
              <option value="only">Only show</option>
            </select>
          </label>
        </div>
      </div>

      <p className="muted" role="status" aria-live="polite">
        {searching ? plural(results.counts.total, 'result') : `${plural(results.counts.workspaces, 'workspace')} to search`}
      </p>

      {searching && results.counts.total === 0 && (
        <EmptyState title="No results">Try fewer words, or check the spelling. Archived workspaces are hidden unless you include them.</EmptyState>
      )}

      {results.workspaces.length > 0 && (
        <section aria-labelledby="ws-results">
          <h2 id="ws-results" className="section-title">
            Workspaces ({results.workspaces.length})
          </h2>
          <ul className="row-list">
            {results.workspaces.map(({ workspace }) => (
              <li key={workspace.id} className="row-item">
                <div className="title-with-mark">
                  <WorkspaceMark workspace={workspace} />
                  <div>
                    <a href={href.workspace(workspace.id)}>
                      <strong>{workspace.name}</strong>
                    </a>
                    <p className="muted small">
                      {plural(tabCount(db, workspace.id), 'tab')}
                      {workspace.is_archived && ', archived'}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {results.tabs.length > 0 && (
        <section aria-labelledby="tab-results">
          <h2 id="tab-results" className="section-title">
            Tabs ({results.tabs.length})
          </h2>
          <ul className="tab-list">
            {results.tabs.map(({ tab, workspace }) => (
              <TabRow
                key={tab.id}
                tab={tab}
                workspaceName={workspace.name}
                isOpen={openUrls.has(tab.url)}
                onOpen={async () => {
                  const result = await attempt(() => garden.openSavedTab(tab.id));
                  if (result.ok && result.value === 'focused') toast('info', 'That tab is already open. Switched to it.');
                }}
                onTogglePin={() => void mutate((d) => togglePin(d, tab.id))}
                menu={[{ label: 'Go to workspace', icon: 'arrow', onSelect: () => navigate(href.workspace(workspace.id)) }]}
              />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
