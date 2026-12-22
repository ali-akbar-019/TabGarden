import { getDomain } from '@/lib/url';
import type { SavedTab } from '@/types/models';
import { Favicon, IconButton, Menu, type MenuItem } from '@/ui/components';

export function TabRow({
  tab,
  isOpen,
  onOpen,
  onTogglePin,
  menu,
  workspaceName,
}: {
  tab: SavedTab;
  isOpen: boolean;
  onOpen: () => void;
  onTogglePin: () => void;
  menu: MenuItem[];
  /** Shown in search results to say where the tab is saved. */
  workspaceName?: string;
}) {
  return (
    <li className="tab-row">
      <Favicon url={tab.favicon_url} />
      <button type="button" className="tab-main" onClick={onOpen} title={tab.url}>
        <span className="tab-title">{tab.title}</span>
        <span className="tab-meta">
          <span className="mono">{getDomain(tab.url)}</span>
          {workspaceName && <span className="muted small"> in {workspaceName}</span>}
        </span>
      </button>
      {isOpen && <span className="badge">Open now</span>}
      <IconButton icon="pin" label={tab.is_pinned ? 'Unpin tab' : 'Pin tab'} pressed={tab.is_pinned} onClick={onTogglePin} />
      <IconButton icon="external" label={isOpen ? 'Switch to this tab' : 'Open tab'} onClick={onOpen} />
      <Menu label={`More actions for ${tab.title}`} items={menu} />
    </li>
  );
}

