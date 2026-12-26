import type { DragEvent } from 'react';
import { getDomain } from '@/lib/url';
import type { SavedTab } from '@/types/models';
import { Favicon, IconButton, Menu, type MenuItem } from '@/ui/components';
import { Icon } from '@/ui/icons';

export interface TabDrag {
  dragging: boolean;
  over: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (event: DragEvent) => void;
}

export function TabRow({
  tab,
  isOpen,
  onOpen,
  onTogglePin,
  menu,
  workspaceName,
  collectionName,
  drag,
}: {
  tab: SavedTab;
  isOpen: boolean;
  onOpen: () => void;
  onTogglePin: () => void;
  menu: MenuItem[];
  /** Shown in search results to say where the tab is saved. */
  workspaceName?: string;
  /** Shown when the row is listed outside its collection, such as under Pinned tabs. */
  collectionName?: string;
  /** Mouse drag and drop. The menu always offers the same moves for keyboard users. */
  drag?: TabDrag;
}) {
  const classes = ['tab-row', drag?.dragging ? 'is-dragging' : '', drag?.over ? 'is-over' : ''].filter(Boolean).join(' ');
  return (
    <li
      className={classes}
      draggable={drag ? true : undefined}
      onDragStart={
        drag
          ? (event) => {
              event.dataTransfer.setData('text/plain', tab.id);
              event.dataTransfer.effectAllowed = 'move';
              drag.onDragStart();
            }
          : undefined
      }
      onDragEnd={drag?.onDragEnd}
      onDragOver={drag?.onDragOver}
      onDragLeave={drag?.onDragLeave}
      onDrop={drag?.onDrop}
    >
      {drag && (
        <span className="grip" aria-hidden="true" title="Drag to reorder">
          <Icon name="grip" size={14} />
        </span>
      )}
      <Favicon url={tab.favicon_url} />
      <button type="button" className="tab-main" onClick={onOpen} title={tab.url}>
        <span className="tab-title">{tab.title}</span>
        <span className="tab-meta">
          <span className="mono">{getDomain(tab.url)}</span>
          {workspaceName && <span className="muted small"> in {workspaceName}</span>}
          {collectionName && <span className="muted small"> in collection {collectionName}</span>}
        </span>
      </button>
      {isOpen && <span className="badge">Open now</span>}
      <IconButton icon="pin" label={tab.is_pinned ? 'Unpin tab' : 'Pin tab'} pressed={tab.is_pinned} onClick={onTogglePin} />
      <IconButton icon="external" label={isOpen ? 'Switch to this tab' : 'Open tab'} onClick={onOpen} />
      <Menu label={`More actions for ${tab.title}`} items={menu} />
    </li>
  );
}
